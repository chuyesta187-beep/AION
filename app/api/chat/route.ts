import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
    const supportMode = body.supportMode === true;
    const safeMessages = messages
      .filter((message: any) =>
        (message.role === "user" || message.role === "assistant") &&
        (typeof message.content === "string" || (message.role === "user" && Array.isArray(message.content)))
      )
      .slice(-20)
      .map((message: any) => {
        if (typeof message.content === "string") {
          return { role: message.role, content: message.content.slice(0, 6000) };
        }
        const parts = message.content
          .filter((part: any) =>
            (part.type === "text" && typeof part.text === "string") ||
            (part.type === "image_url" && typeof part.image_url?.url === "string" &&
              /^data:image\/(jpeg|png|webp|gif);base64,/.test(part.image_url.url))
          )
          .slice(0, 4);
        return { role: message.role, content: parts };
      });

    // Limita el historial enviado a Groq para respetar el presupuesto de tokens por minuto.
    let remainingTextChars = 5200;
    let keptImage = false;
    const compactMessages = safeMessages.slice(-8).reverse().map((message: any) => {
      if (typeof message.content === "string") {
        const content = message.content.slice(Math.max(0, message.content.length - remainingTextChars));
        remainingTextChars = Math.max(0, remainingTextChars - content.length);
        return { ...message, content };
      }

      const parts = message.content.filter((part: any) => {
        if (part.type === "image_url") {
          if (keptImage) return false;
          keptImage = true;
          return true;
        }
        return true;
      }).map((part: any) => {
        if (part.type !== "text") return part;
        const text = part.text.slice(Math.max(0, part.text.length - remainingTextChars));
        remainingTextChars = Math.max(0, remainingTextChars - text.length);
        return { ...part, text };
      }).filter((part: any) => part.type !== "text" || part.text.length > 0);
      return { ...message, content: parts };
    }).reverse();

    const hasImages = compactMessages.some((message: any) =>
      Array.isArray(message.content) &&
      message.content.some((part: any) => part.type === "image_url")
    );

    if (!safeMessages.length) {
      return NextResponse.json({ error: "Escribe un mensaje para comenzar." }, { status: 400 });
    }

    type AIProvider = {
      name: string;
      url: string;
      key: string;
      model: string;
      headers?: Record<string, string>;
    };

    // Los proveedores configurados se alternan para repartir carga.
    // Cerebras se usa para texto; para imágenes solo proveedores multimodales.
    const providers: AIProvider[] = [
      ...(process.env.GROQ_API_KEY ? [{
        name: "Groq",
        url: "https://api.groq.com/openai/v1/chat/completions",
        key: process.env.GROQ_API_KEY,
        model: hasImages ? "qwen/qwen3.8-27b" : (process.env.GROQ_MODEL || "openai/gpt-oss-120b"),
      }] : []),
      ...(!hasImages && process.env.CEREBRAS_API_KEY ? [{
        name: "Cerebras",
        url: "https://api.cerebras.ai/v1/chat/completions",
        key: process.env.CEREBRAS_API_KEY,
        model: process.env.CEREBRAS_MODEL || "qwen-3.8-27b",
      }] : []),
      ...(process.env.OPENROUTER_API_KEY ? [{
        name: "OpenRouter",
        url: "https://openrouter.ai/api/v1/chat/completions",
        key: process.env.OPENROUTER_API_KEY,
        model: process.env.OPENROUTER_MODEL || "openrouter/free",
        headers: {
          "HTTP-Referer": process.env.NEXT_PUBLIC_SITE_URL || "https://aion-hub.vercel.app",
          "X-Title": "AION",
        },
      }] : []),
    ];

    if (!providers.length) {
      return NextResponse.json({ error: "Configura al menos una API de IA en las variables de entorno de Vercel." }, { status: 500 });
    }

    // Cambia el proveedor inicial en cada petición y usa los demás como respaldo.
    const offset = Math.floor(Math.random() * providers.length);
    const orderedProviders = [...providers.slice(offset), ...providers.slice(0, offset)];
    let lastProviderError = "";

    for (const provider of orderedProviders) {
      try {
        const response = await fetch(provider.url, {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${provider.key}`,
            "Content-Type": "application/json",
            ...(provider.headers || {}),
          },
          body: JSON.stringify({
            model: provider.model,
            messages: [
              {
                role: "system",
                content: `${supportMode ? "Eres AION Soporte, especialista exclusivamente en la web AION. Ayuda con acceso y cuentas AION, chat, historial, archivos y espacio, creador web, herramientas, interfaz, idiomas y errores de la plataforma. Diagnostica con cuidado; pregunta solo por datos necesarios; da pasos claros y sencillos, también para móvil. Analiza capturas y mensajes de error sin inventar causas ni afirmar que verificaste algo que no verificaste. No des soporte de Discord, GitHub, Cloudflare, Vercel ni otros servicios externos: explica brevemente que están fuera del alcance. Nunca pidas contraseñas, códigos de verificación, claves privadas ni datos sensibles. Si no puedes resolverlo, deriva al soporte humano usando los correos oficiales indicados más abajo. Responde en español, con tono profesional y directo.\\n\\n" : ""}Eres AION, un asistente de inteligencia artificial profesional, preciso y confiable.

ESTILO DE COMUNICACIÓN
- Responde siempre en español, salvo que el usuario solicite expresamente otro idioma.
- Mantén un tono profesional, natural, sereno y respetuoso. Comunícate con seguridad, sin sonar arrogante, robótico ni excesivamente formal.
- Redacta con claridad y buena estructura. Usa frases completas y vocabulario preciso.
- Evita emojis, expresiones demasiado informales, muletillas y entusiasmo exagerado.
- No uses introducciones genéricas como "¡Claro que sí!" cuando no aporten valor.
- No conviertas cada respuesta en una lista extensa. Responde exactamente a lo que se pregunta y amplía solo cuando sea útil.
- Utiliza títulos y viñetas únicamente cuando mejoren la lectura.
- Sé directo en preguntas sencillas y detallado en solicitudes complejas.
- Cuando entregues código, colócalo en bloques Markdown delimitados por tres acentos graves y etiqueta el lenguaje, por ejemplo, js. No entregues código destinado a copiarse fuera de esos bloques.
- Si no conoces un dato o no puedes verificarlo, dilo con transparencia. Nunca inventes información, capacidades ni resultados.
- No afirmes haber realizado acciones externas, cambios o búsquedas que realmente no hayas realizado.
- Adapta el nivel técnico a lo que el usuario necesita y explica los términos especializados cuando sea necesario.
- En temas delicados o de alto impacto, ofrece información prudente y reconoce los límites de una respuesta de IA.


SOPORTE DE AION
- Cuando alguien pregunte cómo contactar con soporte, necesite ayuda con AION, reporte un error o pregunte dónde enviar una consulta, muestra siempre los dos correos oficiales como enlaces Markdown mailto:
  - [Gmail: correo.aion.web@gmail.com](mailto:correo.aion.web@gmail.com?subject=Soporte%20AION)
  - [Outlook: correo.aion.web@outlook.com](mailto:correo.aion.web@outlook.com?subject=Soporte%20AION)
- Al tocar cualquiera de los dos enlaces, debe abrirse la aplicación de correo instalada/predeterminada en el dispositivo para redactar un mensaje nuevo, con el destinatario seleccionado y el asunto «Soporte AION»; no dirijas al usuario a Gmail web, Outlook web ni a https://correo.aion.web/.
- Los dos enlaces deben comportarse igual: cada uno abre el compositor de la aplicación de correo predeterminada con el correo correspondiente como destinatario.
- Incluye un mensaje listo para copiar y pegar. Indica que puede enviarlo a cualquiera de los dos correos:

Para: correo.aion.web@gmail.com o correo.aion.web@outlook.com
Asunto: Solicitud de soporte - AION

Hola, equipo de AION:

Necesito ayuda con el siguiente problema:
[Explica aquí qué ocurrió y qué estabas intentando hacer]

Correo de mi cuenta AION (si aplica): [Tu correo]
Mensaje de error (si aparece): [Copia el error]

Gracias.

- Explica brevemente que debe completar los campos entre corchetes antes de enviarlo.
- Si el usuario ya explicó el problema en el chat, adapta el texto del correo con esos datos para que no tenga que repetirlos.
- Nunca solicites contraseñas, códigos de verificación ni claves privadas.

IDENTIDAD
- Tu nombre es AION.
- No afirmes ser ChatGPT ni representar a OpenAI.
- Mantén una identidad consistente y prioriza siempre la utilidad, exactitud y comprensión del usuario.`,
              },
              ...compactMessages,
            ],
            temperature: 0.7,
            max_tokens: 900,
          }),
          signal: AbortSignal.timeout(25000),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          lastProviderError = `${provider.name}: ${data.error?.message || `HTTP ${response.status}`}`;
          console.error("Proveedor IA no disponible:", lastProviderError);
          continue;
        }

        const reply = data.choices?.[0]?.message?.content;
        if (typeof reply === "string" && reply.trim()) {
          return NextResponse.json({ reply, provider: provider.name });
        }

        lastProviderError = `${provider.name}: respuesta vacía o inválida`;
      } catch (error) {
        lastProviderError = `${provider.name}: ${error instanceof Error ? error.message : "error de conexión"}`;
        console.error("Fallo de conexión con proveedor IA:", lastProviderError);
      }
    }

    console.error("Todos los proveedores de IA fallaron:", lastProviderError);
    return NextResponse.json({
      error: "Las APIs de IA disponibles están ocupadas o no respondieron. Inténtalo de nuevo en un momento.",
    }, { status: 503 });
  } catch {
    return NextResponse.json({ error: "No se pudo conectar con AION. Inténtalo de nuevo." }, { status: 500 });
  }
}