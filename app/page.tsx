"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

type Attachment = { id: string; file: File; previewUrl?: string };
type MessageAttachment = { name: string; type: string; previewUrl?: string; dataUrl?: string };
type Message = { role: "user" | "assistant"; content: string; attachments?: MessageAttachment[] };

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [mainMenuOpen, setMainMenuOpen] = useState(false);
  const [introVisible, setIntroVisible] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photosInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("aion-intro-seen-v1") === "1") {
        setIntroVisible(false);
        return;
      }
    } catch {
      setIntroVisible(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setIntroVisible(false);
      try {
        window.localStorage.setItem("aion-intro-seen-v1", "1");
      } catch {
        // The intro can still finish if browser storage is unavailable.
      }
    }, 3600);

    return () => window.clearTimeout(timer);
  }, []);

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
      previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    }));
    setAttachments((current) => [...current, ...incoming].slice(0, 10));
    [cameraInputRef, photosInputRef, filesInputRef].forEach((ref) => { if (ref.current) ref.current.value = ""; });
    setAttachMenuOpen(false);
  }

  async function imageToDataUrl(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la imagen.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.78);
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = input.trim();
    if ((!text && attachments.length === 0) || loading) return;

    const imageFiles = attachments.filter(({ file }) => file.type.startsWith("image/"));
    if (imageFiles.length > 3) {
      setMessages((current) => [...current, { role: "assistant", content: "Puedes enviar hasta 3 imágenes por mensaje." }]);
      return;
    }

    const messageText = text;
    let messageAttachments: MessageAttachment[];
    try {
      messageAttachments = await Promise.all(attachments.map(async ({ file, previewUrl }) => ({
        name: file.name,
        type: file.type,
        previewUrl,
        dataUrl: file.type.startsWith("image/") ? await imageToDataUrl(file) : undefined,
      })));
    } catch {
      setMessages((current) => [...current, { role: "assistant", content: "No pude preparar una de las imágenes. Intenta seleccionarla de nuevo." }]);
      return;
    }
    const next: Message[] = [...messages, {
      role: "user",
      content: messageText,
      attachments: messageAttachments,
    }];
    setMessages(next);
    setInput("");
    setAttachments([]);
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map(({ role, content, attachments: files }) => ({
            role,
            content: role === "user" && files?.some((file) => file.dataUrl)
              ? [
                  { type: "text", text: content || "Analiza la imagen adjunta." },
                  ...files.filter((file) => file.dataUrl).map((file) => ({
                    type: "image_url",
                    image_url: { url: file.dataUrl },
                  })),
                ]
              : content,
          })),
        }),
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
      {introVisible && (
        <div className="intro-screen" role="presentation">
          <div className="holiday-corner holiday-top-left" aria-hidden="true"><span>✳</span><i /><b>✦</b></div>
          <div className="holiday-corner holiday-top-right" aria-hidden="true"><span>❄</span><i /><b>✧</b></div>
          <div className="holiday-corner holiday-bottom-left" aria-hidden="true"><span>✧</span><i /><b>❄</b></div>
          <div className="holiday-corner holiday-bottom-right" aria-hidden="true"><span>✦</span><i /><b>✳</b></div>
          <div className="intro-content">
            <img src="/aion-logo.svg" alt="" className="intro-logo" />
            <div className="intro-word" aria-label="AION">
              {"AION".split("").map((letter, index) => (
                <span key={letter} style={{ animationDelay: `${1.45 + index * 0.42}s` }}>{letter}</span>
              ))}
            </div>
          </div>
        </div>
      )}
      <header className="topbar">
        <button className="main-menu-button" type="button" aria-label="Abrir menú" aria-expanded={mainMenuOpen} onClick={() => setMainMenuOpen((open) => !open)}>
          <span className="hamburger-lines" aria-hidden="true"><i /><i /><i /></span>
        </button>
        {mainMenuOpen && (
          <>
            <button className="menu-backdrop" type="button" aria-label="Cerrar menú" onClick={() => setMainMenuOpen(false)} />
            <nav className="main-menu" aria-label="Menú principal">
              <a className="brand menu-brand" href="/" aria-label="AION inicio" onClick={() => setMainMenuOpen(false)}>
                <img src="/aion-logo.svg" alt="" className="brand-mark" />
                <span>AION</span>
              </a>
            </nav>
          </>
        )}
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
                    {message.attachments?.length ? (
                      <div className="sent-attachments">
                        {message.attachments.map((attachment, fileIndex) => (
                          attachment.type.startsWith("image/") && attachment.previewUrl ? (
                            <img className="sent-image" src={attachment.previewUrl} alt={attachment.name} key={fileIndex} />
                          ) : (
                            <span className="sent-attachment" key={fileIndex}>
                              <span className="file-symbol">FILE</span><span>{attachment.name}</span>
                            </span>
                          )
                        ))}
                      </div>
                    ) : null}
                    {message.content && <p>{message.content}</p>}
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
        <input ref={cameraInputRef} className="file-input" type="file" accept="image/*" capture="environment" onChange={(event) => addFiles(event.target.files)} aria-label="Tomar una foto" />
        <input ref={photosInputRef} className="file-input" type="file" accept="image/*" multiple onChange={(event) => addFiles(event.target.files)} aria-label="Elegir fotos" />
        <input ref={filesInputRef} className="file-input" type="file" multiple accept="*/*" onChange={(event) => addFiles(event.target.files)} aria-label="Elegir archivos" />
        <div className="attach-menu-wrap">
          <button className="attach-button" type="button" aria-label="Añadir archivos" aria-expanded={attachMenuOpen} title="Añadir archivos" onClick={() => setAttachMenuOpen((open) => !open)} disabled={loading || attachments.length >= 10}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
          {attachMenuOpen && (
            <div className="attach-menu" role="menu">
              <button type="button" role="menuitem" onClick={() => cameraInputRef.current?.click()}>
                <span className="attach-menu-icon"><svg viewBox="0 0 24 24"><path d="M4 7h3l1.5-2h7L17 7h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg></span><span>Cámara</span>
              </button>
              <button type="button" role="menuitem" onClick={() => photosInputRef.current?.click()}>
                <span className="attach-menu-icon"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/></svg></span><span>Fotos</span>
              </button>
              <button type="button" role="menuitem" onClick={() => filesInputRef.current?.click()}>
                <span className="attach-menu-icon"><svg viewBox="0 0 24 24"><path d="M7 7v10a5 5 0 0 0 10 0V6a3 3 0 0 0-6 0v10a1 1 0 0 0 2 0V8"/></svg></span><span>Archivos</span>
              </button>
            </div>
          )}
        </div>
        <div className="composer-main">
          {attachments.length > 0 && (
            <div className="attachment-list">
              {attachments.map(({ id, file }) => (
                <div className="attachment-chip" key={id}>
                  {file.type.startsWith("image/") && attachments.find((item) => item.id === id)?.previewUrl ? (
                    <img className="attachment-thumb" src={attachments.find((item) => item.id === id)?.previewUrl} alt={file.name} />
                  ) : <span className="attachment-file-icon">FILE</span>}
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
