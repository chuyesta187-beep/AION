"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

type Message = { role: "user" | "assistant"; content: string };

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), [messages, loading]);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    const next = [...messages, { role: "user" as const, content: text }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo obtener una respuesta.");
      setMessages([...next, { role: "assistant", content: data.reply }]);
    } catch (error) {
      setMessages([...next, { role: "assistant", content: error instanceof Error ? error.message : "Ocurrió un error." }]);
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
                <p>{message.content}</p>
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