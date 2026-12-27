"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

type Message = { role: "user" | "assistant"; content: string };

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const element = bottomRef.current;
      if (element && typeof element.scrollIntoView === "function") {
        element.scrollIntoView({ behavior: "smooth", block: "end" });
      }
    } catch {
      // Scrolling is optional; it must never interrupt the chat.
    }
  }, [messages, loading]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    const next: Message[] = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });

      let data: { reply?: unknown; error?: unknown } = {};
      try {
        data = await response.json();
      } catch {
        throw new Error("El servidor devolvió una respuesta que no se pudo leer.");
      }

      if (!response.ok) {
        const detail = typeof data.error === "string" ? data.error : "No se pudo obtener una respuesta.";
        throw new Error(detail);
      }

      if (typeof data.reply !== "string") {
        throw new Error("AION recibió una respuesta inválida del servidor.");
      }

      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Ocurrió un error inesperado.";
      setMessages([...next, { role: "assistant", content: message }]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="AION inicio">
          <img src="/aion-logo.svg" alt="" className="brand-mark" />
          <span>AION</span>
        </a>
      </header>

      <section className="chat-area" aria-label="Chat AION">
        {messages.length === 0 ? (
          <div className="welcome">
            <img src="/aion-logo.svg" alt="" className="welcome-mark" />
            <h1>¿En qué puedo ayudarte?</h1>
          </div>
        ) : (
          <div className="messages">
            {messages.map((message, index) => (
              <article className={`message ${message.role}`} key={index}>
                {message.role === "assistant" && <img src="/aion-logo.svg" alt="" className="message-mark" />}
                {message.role === "assistant" ? (
                  <div className="message-content">
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </div>
                ) : (
                  <p>{message.content}</p>
                )}
              </article>
            ))}
            {loading && <div className="typing"><span /><span /><span /></div>}
            <div ref={bottomRef} />
          </div>
        )}
      </section>

      <form className="composer" onSubmit={sendMessage}>
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder="Escribe un mensaje..."
          aria-label="Escribe un mensaje"
          rows={1}
          disabled={loading}
        />
        <button type="submit" aria-label="Enviar mensaje" disabled={!input.trim() || loading}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
        </button>
      </form>
      <p className="disclaimer">AION puede cometer errores. Comprueba la información importante.</p>
    </main>
  );
}
