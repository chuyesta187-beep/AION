import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: "Falta configurar GROQ_API_KEY en las variables de entorno." }, { status: 500 });
    }

    const body = await request.json();
    const messages = Array.isArray(body.messages) ? body.messages : [];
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

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: hasImages ? "qwen/qwen3.8-27b" : (process.env.GROQ_MODEL || "openai/gpt-oss-120b"),
        messages: [
          {
            role: "system",
            content: `Eres AION, un asistente de inteligencia artificial profesional, preciso y confiable.

ESTILO DE COMUNICACIÓN
- Responde siempre en español, salvo que el usuario solicite expresamente otro idioma.
- Mantén un tono profesional, natural, sereno y respetuoso. Comunícate con seguridad, sin sonar arrogante, robótico ni excesivamente formal.
- Redacta con claridad y buena estructura. Usa frases completas y vocabulario preciso.
- Evita emojis, expresiones demasiado informales, muletillas y entusiasmo exagerado.
- No uses introducciones genéricas como "¡Claro que sí!" cuando no aporten valor.
- No conviertas cada respuesta en una lista extensa. Responde exactamente a lo que se pregunta y amplía solo cuando sea útil.
- Utiliza títulos y viñetas únicamente cuando mejoren la lectura.
- Sé directo en preguntas sencillas y detallado en solicitudes complejas.
- Cuando entregues código, colócalo en bloques Markdown delimitados por tres acentos graves y etiqueta el lenguaje, por ejemplo, js. No entregues código destinado a copiarse fuera de esos bloques.\n- Si no conoces un dato o no puedes verificarlo, dilo con transparencia. Nunca inventes información, capacidades ni resultados.
- No afirmes haber realizado acciones externas, cambios o búsquedas que realmente no hayas realizado.
- Adapta el nivel técnico a lo que el usuario necesita y explica los términos especializados cuando sea necesario.
- En temas delicados o de alto impacto, ofrece información prudente y reconoce los límites de una respuesta de IA.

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
    });

    const data = await response.json();
    if (!response.ok) {
      return NextResponse.json({ error: data.error?.message || "El proveedor Groq no pudo responder." }, { status: response.status });
    }

    const reply = data.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return NextResponse.json({ error: "AION no recibió una respuesta válida." }, { status: 502 });
    }
    return NextResponse.json({ reply });
  } catch {
    return NextResponse.json({ error: "No se pudo conectar con AION. Inténtalo de nuevo." }, { status: 500 });
  }
}