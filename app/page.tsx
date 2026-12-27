"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { createClient } from "@/lib/supabase/client";

type Attachment = { id: string; file: File; previewUrl?: string };
type MessageAttachment = { name: string; type: string; previewUrl?: string; dataUrl?: string };
type Message = { role: "user" | "assistant"; content: string; attachments?: MessageAttachment[] };


function AionEmoji({ kind }: { kind: "new" | "search" | "core" | "orbit" | "image" | "library" | "project" | "history" }) {
  const common = { viewBox: "0 0 48 48", className: "aion-emoji", "aria-hidden": true as const };
  const face = (children: React.ReactNode) => (
    <svg {...common}>
      {children}
    </svg>
  );
  switch (kind) {
    case "new": return face(<>
      <path d="M24 5C12 5 5 13 5 24s7 19 19 19 19-8 19-19S36 5 24 5Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M14 21q2-4 5 0M29 21q2-4 5 0" fill="none" stroke="#090909" strokeWidth="2.8" strokeLinecap="round"/>
      <path d="M17 29q7 9 14 0" fill="none" stroke="#090909" strokeWidth="3" strokeLinecap="round"/>
      <path d="m36 8 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5Z" fill="white"/>
    </>);
    case "search": return face(<>
      <path d="M24 5C13 5 6 13 6 24s7 19 18 19c4 0 8-1 11-4l6 5 3-4-7-6c3-8-1-29-13-29Z" fill="white" stroke="white" strokeWidth="2"/>
      <ellipse cx="17" cy="21" rx="2.5" ry="4" fill="#090909"/><ellipse cx="29" cy="21" rx="2.5" ry="4" fill="#090909"/>
      <path d="M19 31q5 4 10-1" fill="none" stroke="#090909" strokeWidth="2.8" strokeLinecap="round"/>
      <circle cx="34" cy="13" r="4" fill="#090909"/><circle cx="35" cy="12" r="1.2" fill="white"/>
    </>);
    case "core": return face(<>
      <path d="M24 4c-3 5-11 5-15 12-5 9 0 23 15 27 15-4 20-18 15-27-4-7-12-7-15-12Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M14 23q3-5 7 0M27 23q4-5 7 0" fill="none" stroke="#090909" strokeWidth="3" strokeLinecap="round"/>
      <ellipse cx="24" cy="31" rx="5" ry="3.5" fill="#090909"/>
      <circle cx="18" cy="28" r="2" fill="#090909"/><circle cx="30" cy="28" r="2" fill="#090909"/>
      <path d="M8 13 5 9M40 13l3-4" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
    </>);
    case "orbit": return face(<>
      <path d="M24 7c-9 0-16 7-16 17s7 17 16 17 16-7 16-17S33 7 24 7Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M14 22q3-5 7 0M27 22q4-5 7 0" fill="none" stroke="#090909" strokeWidth="2.8" strokeLinecap="round"/>
      <path d="M18 31q6 6 12 0" fill="none" stroke="#090909" strokeWidth="3" strokeLinecap="round"/>
      <path d="M24 7V3m-4 2q4-5 8 0" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="24" cy="3" r="2" fill="white"/>
    </>);
    case "image": return face(<>
      <path d="M24 5c-11 0-18 8-18 19 0 10 7 18 18 18s18-8 18-18C42 13 35 5 24 5Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M14 21q3-6 7 0M27 21q4-6 7 0" fill="none" stroke="#090909" strokeWidth="2.8" strokeLinecap="round"/>
      <path d="M17 29q7 11 14 0" fill="none" stroke="#090909" strokeWidth="3" strokeLinecap="round"/>
      <path d="m9 10 2-4 2 4 4 2-4 2-2 4-2-4-4-2Z" fill="white"/>
    </>);
    case "library": return face(<>
      <path d="M24 6C13 6 6 13 6 24s7 18 18 18 18-7 18-18S35 6 24 6Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M12 20q4-5 8 0M28 20q4-5 8 0" fill="none" stroke="#090909" strokeWidth="2.5" strokeLinecap="round"/>
      <circle cx="17" cy="24" r="5" fill="none" stroke="#090909" strokeWidth="1.8"/><circle cx="31" cy="24" r="5" fill="none" stroke="#090909" strokeWidth="1.8"/>
      <path d="M22 24h4M19 33q5 3 10 0" fill="none" stroke="#090909" strokeWidth="2.5" strokeLinecap="round"/>
    </>);
    case "project": return face(<>
      <path d="M24 5c-7 0-13 4-16 11l-3 3 4 4c-1 12 5 19 15 19s16-7 15-19l4-4-3-3C37 9 31 5 24 5Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M14 22q3-4 7 0M27 22q4-4 7 0" fill="none" stroke="#090909" strokeWidth="2.8" strokeLinecap="round"/>
      <path d="M18 31h12l-6 5Z" fill="#090909"/>
      <path d="m7 18-4-4m38 4 4-4" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
    </>);
    case "history": return face(<>
      <path d="M24 5C13 5 6 13 6 24s7 19 18 19 18-8 18-19S35 5 24 5Z" fill="white" stroke="white" strokeWidth="2"/>
      <path d="M13 22q3-4 7 0M28 22q3-4 7 0" fill="none" stroke="#090909" strokeWidth="2.7" strokeLinecap="round"/>
      <path d="M17 31q7 5 14 0" fill="none" stroke="#090909" strokeWidth="2.7" strokeLinecap="round"/>
      <path d="M24 2v4m-3-2h6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
      <path d="M9 9 6 6m33 3 3-3" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
    </>);
  }
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [mainMenuOpen, setMainMenuOpen] = useState(false);
  const [introVisible, setIntroVisible] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const supabase = createClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photosInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!supabase) {
      setAuthInitialized(true);
      return;
    }
    let alive = true;
    const applySession = (session: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]) => {
      if (!alive) return;
      // La sesión puede existir aunque el proveedor no devuelva un correo.
      const accountLabel = session?.user?.email ?? (session?.user ? "Cuenta AION" : null);
      setUserEmail(accountLabel);
      if (session?.user) setIntroVisible(false);
      setAuthInitialized(true);
    };
    supabase.auth.getSession().then(({ data }) => {
      applySession(data.session);
    }).catch(() => {
      if (alive) setAuthInitialized(true);
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      applySession(session);
    });
    return () => { alive = false; authListener.subscription.unsubscribe(); };
  }, []);

  async function signInWithGoogle() {
    setAuthLoading(true);
    setAuthError("");
    if (!supabase) {
      setAuthError("Falta configurar Supabase en el proyecto. Añade la URL y la clave pública en Vercel.");
      setAuthLoading(false);
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) { setAuthError("No se pudo iniciar sesión con Google. Inténtalo de nuevo."); setAuthLoading(false); }
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setMainMenuOpen(false);
    setMessages([]);
  }

  useEffect(() => {
    // La cinemática solo se muestra a visitantes que todavía no han iniciado sesión.
    if (!authInitialized || userEmail) return;
    const timer = window.setTimeout(() => setIntroVisible(false), 6350);
    return () => window.clearTimeout(timer);
  }, [authInitialized, userEmail]);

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
      {authInitialized && !userEmail && introVisible && (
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
      {authInitialized && !userEmail && !introVisible && (
        <section className="login-screen" aria-label="Iniciar sesión en AION">
          <div className="login-card">
            <img src="/aion-logo.svg" alt="" className="login-logo" />
            <div className="login-brand">AION</div>
            <h1>Bienvenido a AION</h1>
            <p>Inicia sesión para comenzar a conversar.</p>
            <button className="google-login-button" type="button" onClick={signInWithGoogle} disabled={authLoading} aria-label="Iniciar con Google">
              <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.05 46.98 31.93 46.98 24.55Z"/>
                <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
              </svg>
              <span>{authLoading ? "Conectando..." : "Iniciar con Google"}</span>
            </button>
            {authError && <span className="login-coming-soon" role="alert">{authError}</span>}{!authError && <span className="login-coming-soon">Tu cuenta quedará guardada de forma segura.</span>}
          </div>
        </section>
      )}
      <header className="topbar">
        <button className="main-menu-button" type="button" aria-label="Abrir menú" aria-expanded={mainMenuOpen} onClick={() => setMainMenuOpen((open) => !open)}>
          <span className="hamburger-lines" aria-hidden="true"><i /><i /><i /></span>
        </button>
        {mainMenuOpen && (
          <>
            <button className="menu-backdrop" type="button" aria-label="Cerrar menú" onClick={() => setMainMenuOpen(false)} />
            <nav className="main-menu" aria-label="Menú principal">
              <div className="sidebar-top">
                <a className="brand menu-brand" href="/" aria-label="AION inicio" onClick={() => setMainMenuOpen(false)}>
                  <img src="/aion-logo.svg" alt="" className="brand-mark" /><span>AION</span><small>SPACE</small>
                </a>
                <button className="sidebar-close" type="button" aria-label="Cerrar menú" onClick={() => setMainMenuOpen(false)}>×</button>
              </div>
              <button className="sidebar-new-chat" type="button" onClick={() => { setMessages([]); setInput(""); setAttachments([]); setMainMenuOpen(false); }}><AionEmoji kind="new" /><span>Nuevo chat</span><b>↵</b></button>
              <div className="sidebar-search"><AionEmoji kind="search" /><input aria-label="Buscar chats" placeholder="Buscar en AION" onChange={(event) => { const q = event.target.value.toLowerCase(); document.querySelectorAll(".sidebar-history-item").forEach((item) => { (item as HTMLElement).hidden = !item.textContent?.toLowerCase().includes(q); }); }} /></div>
              <div className="sidebar-scroll">
                <section className="sidebar-section">
                  <div className="sidebar-heading"><span>ESPACIO AION</span><i /></div>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><AionEmoji kind="core" /><span>AION</span><em>IA</em></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><AionEmoji kind="orbit" /><span>Explorar</span></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><AionEmoji kind="image" /><span>Imágenes</span></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><AionEmoji kind="library" /><span>Biblioteca</span></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><AionEmoji kind="project" /><span>Proyectos</span></button>
                </section>
                <section className="sidebar-section sidebar-chats">
                  <div className="sidebar-heading"><span>RECIENTES</span><i /></div>
                  {messages.length > 0 ? <button className="sidebar-history-item" type="button" onClick={() => setMainMenuOpen(false)}><span className="history-dot" />{messages.find((message) => message.role === "user")?.content.slice(0, 34) || "Conversación actual"}</button> : <div className="sidebar-empty"><AionEmoji kind="history" /><span>Tus conversaciones aparecerán aquí.</span></div>}
                </section>
              </div>
              <div className="sidebar-profile">
                <div className="sidebar-avatar">{(userEmail?.[0] || "A").toUpperCase()}</div>
                <div className="sidebar-profile-info"><strong>{userEmail || "Cuenta AION"}</strong><span><i /> Cuenta personal</span></div>
                <button className="sidebar-profile-menu" type="button" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={signOut}><span>↗</span></button>
              </div>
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
