import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return NextResponse.json({ error: "Falta configurar GROQ_API_KEY." }, { status: 500 });
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 5000) : "";
    if (!prompt) return NextResponse.json({ error: "Escribe qué necesitas construir o modificar." }, { status: 400 });

    const files = Array.isArray(body.files) ? body.files.slice(0, 18).filter((file: any) =>
      typeof file?.path === "string" && typeof file?.content === "string"
    ).map((file: any) => ({ path: file.path.slice(0, 180), content: file.content.slice(0, 10000) })) : [];
    const history = Array.isArray(body.history) ? body.history.slice(-6).filter((item: any) =>
      (item?.role === "user" || item?.role === "assistant") && typeof item?.content === "string"
    ).map((item: any) => ({ role: item.role, content: item.content.slice(0, 2000) })) : [];

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
        temperature: 0.25,
        max_tokens: 7000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `Eres AION, un ingeniero de software experto que trabaja dentro del panel Hosting. Responde en español, claro y profesional.
Tu tarea es ayudar a construir, revisar y reparar proyectos de bots o webs. Puedes crear archivos completos y modificar archivos existentes.
Devuelve SIEMPRE un único objeto JSON válido con esta forma exacta: {"reply":"explicación breve en español","files":[{"path":"ruta/archivo.ext","content":"contenido completo del archivo"}]}.
Si el usuario solicita código, crear, reparar o modificar archivos, devuelve el contenido COMPLETO de cada archivo necesario. Incluye solo archivos que deban crearse o reemplazarse. No uses bloques Markdown dentro de content. Si solo hace una pregunta conceptual, files debe ser [].
Conserva lo que ya funciona y evita cambios innecesarios. Usa rutas relativas seguras, sin / inicial, sin .., sin rutas absolutas, sin secretos reales. Nunca escribas tokens, contraseñas o claves inventadas en archivos; usa nombres de variables de entorno y valores vacíos/placeholder. No afirmes que el servidor está ejecutándose ni que los cambios ya están desplegados. Los archivos propuestos quedan para revisión del usuario antes de sincronizarse.`
          },
          ...history,
          {
            role: "user",
            content: JSON.stringify({
              projectType: String(body.projectType || "Proyecto").slice(0, 40),
              technology: String(body.technology || "No especificada").slice(0, 80),
              currentFiles: files,
              request: prompt
            })
          }
        ]
      })
    });
    const data = await response.json();
    if (!response.ok) return NextResponse.json({ error: data.error?.message || "Groq no pudo preparar los cambios." }, { status: response.status });
    const raw = data.choices?.[0]?.message?.content;
    if (typeof raw !== "string") return NextResponse.json({ error: "AION no devolvió una respuesta válida." }, { status: 502 });
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { return NextResponse.json({ error: "La respuesta de AION no tenía un formato de archivos válido. Inténtalo otra vez." }, { status: 502 }); }
    const safeFiles = Array.isArray(parsed.files) ? parsed.files.slice(0, 12).filter((file: any) =>
      typeof file?.path === "string" && typeof file?.content === "string" &&
      file.path.length <= 180 && !file.path.startsWith("/") && !file.path.split("/").includes("..") &&
      !/^[a-zA-Z]:\\\\/.test(file.path)
    ).map((file: any) => ({ path: file.path.replace(/^\.\\//, ""), content: file.content.slice(0, 50000) })) : [];
    return NextResponse.json({ reply: typeof parsed.reply === "string" ? parsed.reply.slice(0, 3000) : "Cambios preparados.", files: safeFiles });
  } catch {
    return NextResponse.json({ error: "No se pudo conectar con el asistente de Hosting." }, { status: 500 });
  }
}
