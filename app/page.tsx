"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

type Attachment = { id: string; file: File };
type Message = { role: "user" | "assistant"; content: string; attachments?: string[] };

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    const incoming = Array.from(fileList).map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
      file,
    }));
    setAttachments((current) => [...current, ...incoming].slice(0, 10));
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if ((!text && attachments.length === 0) || loading) return;

    const attachmentNames = attachments.map(({ file }) => file.name);
    const messageText = [text, attachmentNames.length ? `Archivos adjuntos: ${attachmentNames.join(", ")}` : ""]
      .filter(Boolean).join("\\n\\n");
    const next: Message[] = [...messages, {
      role: "user",
      content: messageText,
      attachments: attachmentNames,
    }];
    setMessages(next);
    setInput("");
    setAttachments([]);
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })) }),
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
                  <div className="user-message-content">
                    <p>{message.content}</p>
                    {message.attachments?.length ? (
                      <div className="sent-attachments">
                        {message.attachments.map((name, fileIndex) => (
                          <span className="sent-attachment" key={fileIndex}>
                            <span className="file-symbol">↗</span>{name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                )}
              </article>
            ))}
            {loading && <div className="typing"><span /><span /><span /></div>}
            <div ref={bottomRef} />
          </div>
        )}
      </section>

      <form className="composer" onSubmit={sendMessage}>
        <input
          ref={fileInputRef}
          className="file-input"
          type="file"
          multiple
          accept="image/*,.pdf,.txt,.doc,.docx,.csv,.json,.md"
          onChange={(event) => addFiles(event.target.files)}
          aria-label="Adjuntar fotos y archivos"
        />
        <button
          className="attach-button"
          type="button"
          aria-label="Adjuntar fotos y archivos"
          title="Adjuntar fotos y archivos"
          onClick={() => fileInputRef.current?.click()}
          disabled={loading || attachments.length >= 10}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <div className="composer-main">
          {attachments.length > 0 && (
            <div className="attachment-list">
              {attachments.map(({ id, file }) => (
                <div className="attachment-chip" key={id}>
                  <span className="attachment-file-icon">FILE</span>
                  <span className="attachment-name" title={file.name}>{file.name}</span>
                  <button
                    type="button"
                    className="remove-attachment"
                    aria-label={`Quitar ${file.name}`}
                    onClick={() => setAttachments((current) => current.filter((item) => item.id !== id))}
                  >×</button>
                </div>
              ))}
            </div>
          )}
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
        </div>
        <button
          className="send-button"
          type="submit"
          aria-label="Enviar mensaje"
          disabled={(!input.trim() && attachments.length === 0) || loading}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
        </button>
      </form>
      <p className="disclaimer">AION puede cometer errores. Comprueba la información importante.</p>
    </main>
  );
}
