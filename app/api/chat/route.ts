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
        typeof message.content === "string"
      )
      .slice(-20)
      .map((message: any) => ({ role: message.role, content: message.content.slice(0, 6000) }));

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
        model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
        messages: [
          { role: "system", content: "Eres AION, un asistente de inteligencia artificial útil, claro y amable. Responde en el idioma del usuario, preferiblemente español. No afirmes ser ChatGPT ni representar a OpenAI." },
          ...safeMessages,
        ],
        temperature: 0.7,
        max_tokens: 1024,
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