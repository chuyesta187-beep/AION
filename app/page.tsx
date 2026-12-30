"use client";

import React, { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { createClient } from "@/lib/supabase/client";
import AionStudio from "@/components/AionStudio";

type Attachment = { id: string; file: File; previewUrl?: string };
type MessageAttachment = { name: string; type: string; previewUrl?: string; dataUrl?: string };
type Message = { role: "user" | "assistant"; content: string; attachments?: MessageAttachment[] };
type Conversation = { id: string; title: string; updated_at: string };



function cleanTextForSpeech(value: string) {
  return value
    .replace(/\x60{3}[\s\S]*?\x60{3}/g, " ")
    .replace(/\x60[^\x60]*\x60/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/(^|\n)\s{0,3}#{1,6}\s*/g, "$1")
    .replace(/[*_~|>]/g, " ")
    .replace(/[“”‘’"«»„‟]/g, " ")
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function linkifyPlainUrls(content: string) {
  // Convierte URLs completas y dominios simples en enlaces Markdown.
  // Conserva el contenido de código y no modifica enlaces Markdown ya existentes.
  return content.split(/(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60]*\x60)/g).map((segment) => {
    if (segment.startsWith("\x60\x60\x60") || segment.startsWith("\x60")) return segment;
    // Convierte correos escritos como texto en enlaces que abren la aplicación de correo.
    const withEmailLinks = segment.replace(/(^|[\s|])([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})(?=$|[\s|.,;:!?])/gi, (_match, prefix: string, email: string) => {
      return prefix + "[" + email + "](mailto:" + email + ")";
    });
    return withEmailLinks.replace(/(^|[\s|])((?:(?:https?:\/\/|www\.)[^\s<>()[\]{}]+|[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s<>()[\]{}]*)?))/gi, (match, prefix: string, rawUrl: string) => {
      const trailing = rawUrl.match(/[.,;:!?]+$/)?.[0] || "";
      const url = trailing ? rawUrl.slice(0, -trailing.length) : rawUrl;
      if (!url || url.includes("|")) return match;
      const href = url.startsWith("www.") ? "https://" + url : /^https?:\/\//i.test(url) ? url : "https://" + url;
      return prefix + "[" + url + "](" + href + ")" + trailing;
    });
  }).join("");
}

function safeLinkHref(href?: string) {
  if (!href || /[\u0000-\u001f\u007f]/.test(href)) return null;
  try {
    const raw = href.trim();
    const candidate = /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/:?#]|$)/i.test(raw) && !/^[a-z][a-z0-9+.-]*:/i.test(raw)
      ? `https://${raw}`
      : raw;
    const parsed = new URL(candidate, window.location.origin);
    if (["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol)) {
      if ((parsed.protocol === "http:" || parsed.protocol === "https:") && !parsed.hostname) return null;
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      const area = document.createElement("textarea");
      area.value = code;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      setCopied(true);
    }
  }
  return (
    <div className="aion-code-block">
      <div className="aion-code-header">
        <span>{language || "código"}</span>
        <div className="aion-code-actions">
          <button type="button" onClick={() => downloadCode(code, language)} aria-label="Descargar código">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/></svg>
            {language.toLowerCase() === "html" || language.toLowerCase() === "htm" ? "Descargar HTML" : "Descargar"}
          </button>
          <button type="button" onClick={copyCode} aria-label="Copiar código">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>
            {copied ? "Copiado" : "Copiar código"}
          </button>
        </div>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

function downloadCode(code: string, language: string) {
  const extensionMap: Record<string, string> = {
    html: "html", htm: "html", css: "css", javascript: "js", js: "js",
    typescript: "ts", ts: "ts", jsx: "jsx", tsx: "tsx", json: "json",
    python: "py", py: "py", sql: "sql", bash: "sh", shell: "sh",
  };
  const extension = extensionMap[language.toLowerCase()] || "txt";
  const filename = extension === "html" ? "index.html" : `aion-code.${extension}`;
  const blob = new Blob([code], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [generationMode, setGenerationMode] = useState<"image" | null>(null);
  const [openedImage, setOpenedImage] = useState<string | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [mainMenuOpen, setMainMenuOpen] = useState(false);
  const [supportMode, setSupportMode] = useState(false);
  const [spaceOpen, setSpaceOpen] = useState(false);
  const [spaceFiles, setSpaceFiles] = useState<Array<{id:string;file_name:string;mime_type:string;size_bytes:number;url:string|null}>>([]);
  const [spaceUsed, setSpaceUsed] = useState(0);
  const [spaceError, setSpaceError] = useState("");
  const [spaceLoading, setSpaceLoading] = useState(false);
  const [introVisible, setIntroVisible] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [chatMenuId, setChatMenuId] = useState<string | null>(null);
  const [pinnedChats, setPinnedChats] = useState<string[]>([]);
  const [archivedChats, setArchivedChats] = useState<string[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [messageFeedback, setMessageFeedback] = useState<Record<number, "like" | "dislike">>({});
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const voiceRecognitionRef = useRef<any>(null);
  const voiceBaseTextRef = useRef("");
  const activeRequestRef = useRef<AbortController | null>(null);
  const supabase = createClient();

  const bottomRef = useRef<HTMLDivElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const photosInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const spaceInputRef = useRef<HTMLInputElement>(null);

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
      setUserId(session?.user?.id ?? null);
      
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

  useEffect(() => {
    if (!supabase || !userId) {
      setConversations([]);
      setActiveConversationId(null);
      return;
    }
    const client = supabase;
    let cancelled = false;
    async function loadConversations() {
      const { data, error } = await client
        .from("aion_conversations")
        .select("id,title,updated_at")
        .eq("user_id", userId)
        .order("updated_at", { ascending: false });
      if (!cancelled) {
        if (error) {
          console.error("Error al cargar el historial AION:", error.message);
          setHistoryError(`No se pudo cargar el historial: ${error.message}`);
        } else {
          setHistoryError("");
          setConversations((data ?? []) as Conversation[]);
        }
      }
    }
    loadConversations();
    return () => { cancelled = true; };
  }, [userId]);

  async function openConversation(conversationId: string) {
    if (!supabase || !userId) return;
    const { data, error } = await supabase
      .from("aion_messages")
      .select("role,content,attachments")
      .eq("conversation_id", conversationId)
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) {
      console.error("No se pudo cargar la conversación:", error.message);
      return;
    }
    setMessages((data ?? []).map((item: any) => ({
      role: item.role,
      content: item.content,
      attachments: Array.isArray(item.attachments) ? item.attachments : [],
    })));
    setActiveConversationId(conversationId);
    setMainMenuOpen(false);
  }

  useEffect(() => {
    try {
      setPinnedChats(JSON.parse(localStorage.getItem("aion-pinned-chats") || "[]"));
      setArchivedChats(JSON.parse(localStorage.getItem("aion-archived-chats") || "[]"));
    } catch { /* Preferencias locales opcionales. */ }
  }, []);

  useEffect(() => { localStorage.setItem("aion-pinned-chats", JSON.stringify(pinnedChats)); }, [pinnedChats]);
  useEffect(() => { localStorage.setItem("aion-archived-chats", JSON.stringify(archivedChats)); }, [archivedChats]);

  async function runChatMenuAction(action: string, conversation: Conversation) {
    setChatMenuId(null);
    if (action === "share") {
      const shareUrl = `${window.location.origin}/?chat=${conversation.id}`;
      if (navigator.share) {
        try { await navigator.share({ title: conversation.title || "Chat de AION", text: "Mira esta conversación de AION", url: shareUrl }); } catch { /* El usuario puede cancelar. */ }
      } else {
        await navigator.clipboard.writeText(shareUrl);
        alert("Enlace copiado.");
      }
      return;
    }
    if (action === "pin" || action === "home") {
      setPinnedChats((items) => items.includes(conversation.id) ? items.filter((id) => id !== conversation.id) : [conversation.id, ...items]);
      return;
    }
    if (action === "files" || action === "search") {
      const client = supabase;
      const ownerId = userId;
      if (!client || !ownerId) { alert("Inicia sesión para consultar este chat."); return; }
      const { data, error } = await client.from("aion_messages").select("content,attachments").eq("conversation_id", conversation.id).eq("user_id", ownerId).order("created_at", { ascending: true });
      if (error) { alert("No se pudo consultar este chat."); return; }
      if (action === "files") {
        const files = (data || []).flatMap((message: any) => Array.isArray(message.attachments) ? message.attachments.map((file: any) => file.name) : []);
        alert(files.length ? "Archivos cargados:\n" + files.join("\n") : "Este chat no tiene archivos cargados.");
      } else {
        const query = window.prompt("¿Qué quieres buscar en este chat?");
        if (!query?.trim()) return;
        const matches = (data || []).filter((message: any) => String(message.content || "").toLowerCase().includes(query.toLowerCase()));
        alert(matches.length ? `Encontré ${matches.length} mensaje(s) con «${query}».` : "No encontré coincidencias.");
        if (matches.length) await openConversation(conversation.id);
      }
      return;
    }
    if (action === "archive") {
      setArchivedChats((items) => items.includes(conversation.id) ? items.filter((id) => id !== conversation.id) : [...items, conversation.id]);
      return;
    }
    if (action === "delete") {
      const client = supabase;
      const ownerId = userId;
      if (!client || !ownerId) { alert("Inicia sesión para eliminar este chat."); return; }
      if (!confirm(`¿Eliminar «${conversation.title || "Conversación"}» y sus mensajes? Esta acción no se puede deshacer.`)) return;
      const { error: messagesError } = await client.from("aion_messages").delete().eq("conversation_id", conversation.id).eq("user_id", ownerId);
      if (messagesError) { alert("No se pudieron eliminar los mensajes."); return; }
      const { error } = await client.from("aion_conversations").delete().eq("id", conversation.id).eq("user_id", ownerId);
      if (error) { alert("No se pudo eliminar el chat."); return; }
      setConversations((items) => items.filter((item) => item.id !== conversation.id));
      setPinnedChats((items) => items.filter((id) => id !== conversation.id));
      setArchivedChats((items) => items.filter((id) => id !== conversation.id));
      if (activeConversationId === conversation.id) { setMessages([]); setActiveConversationId(null); }
    }
  }

  async function saveMessage(conversationId: string, message: Message, ownerId: string | null = userId) {
    if (!supabase) throw new Error("Supabase no está configurado.");
    if (!ownerId) throw new Error("No hay una sesión iniciada; el mensaje no se puede guardar.");
    const safeAttachments = (message.attachments ?? []).map(({ name, type }) => ({ name, type }));
    const { data, error } = await supabase.from("aion_messages").insert({
      conversation_id: conversationId,
      user_id: ownerId,
      role: message.role,
      content: message.content,
      attachments: safeAttachments,
    }).select("id").single();
    if (error || !data?.id) {
      const detail = error?.message || "Supabase no confirmó el guardado.";
      console.error("No se pudo guardar un mensaje:", detail);
      setHistoryError(`No se pudo guardar el mensaje: ${detail}`);
      throw new Error(detail);
    }
    return data.id as string;
  }

  async function createProject() {
    if (!supabase) {
      setHistoryError("Supabase no está configurado.");
      return;
    }
    const { data: authData } = await supabase.auth.getUser();
    const ownerId = authData.user?.id;
    if (!ownerId) {
      setHistoryError("Inicia sesión para crear proyectos.");
      return;
    }
    const name = window.prompt("Nombre del proyecto:");
    if (!name?.trim()) return;
    const { data, error } = await supabase
      .from("aion_projects")
      .insert({ user_id: ownerId, name: name.trim() })
      .select("id,name")
      .single();
    if (error || !data) {
      setHistoryError(`No se pudo crear el proyecto: ${error?.message || "error desconocido"}`);
      return;
    }
    setActiveProjectId(data.id);
    setHistoryError("");
    window.alert(`Proyecto "${data.name}" creado. Los códigos nuevos se guardarán también en este proyecto.`);
  }

  async function saveGeneratedCode(reply: string, conversationId: string | null, messageId: string | null = null) {
    if (!supabase) return;
    const { data: authData } = await supabase.auth.getUser();
    const ownerId = authData.user?.id;
    if (!ownerId) return;
    const blocks = Array.from(reply.matchAll(/```([\w+#.-]*)\n([\s\S]*?)```/g));
    for (let index = 0; index < blocks.length; index++) {
      const language = blocks[index][1] || "text";
      const content = blocks[index][2].trim();
      if (!content) continue;
      const title = `Código ${index + 1}`;
      const { error } = await supabase.from("aion_code_snippets").insert({
        user_id: ownerId,
        conversation_id: conversationId,
        message_id: messageId,
        title,
        language,
        content,
      });
      if (error) {
        setHistoryError(`No se pudo guardar el código: ${error.message}`);
        continue;
      }
      if (activeProjectId) {
        const extension = language.replace(/[^a-z0-9]/gi, "").toLowerCase() || "txt";
        const { error: fileError } = await supabase.from("aion_project_files").upsert({
          project_id: activeProjectId,
          user_id: ownerId,
          name: `codigo-${index + 1}.${extension}`,
          path: `codigo-${index + 1}.${extension}`,
          language,
          content,
          updated_at: new Date().toISOString(),
        }, { onConflict: "project_id,path" });
        if (fileError) setHistoryError(`Código guardado, pero no se pudo guardar en el proyecto: ${fileError.message}`);
      }
    }
  }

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
    setConversations([]);
    setActiveConversationId(null);
    setUserId(null);
  }

  useEffect(() => {
    // Mostrar la cinemática al entrar, incluso si la sesión ya está iniciada.
    if (!authInitialized) return;
    const timer = window.setTimeout(() => setIntroVisible(false), 6350);
    return () => window.clearTimeout(timer);
  }, [authInitialized]);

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

  async function copyMessage(value: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const area = document.createElement("textarea");
      area.value = value;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
  }

  function toggleVoiceInput() {
    if (voiceListening) {
      voiceRecognitionRef.current?.stop();
      setVoiceListening(false);
      return;
    }
    const browser = window as any;
    const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Recognition) {
      setHistoryError("El reconocimiento de voz no está disponible en este navegador. Puedes usar el dictado del teclado.");
      return;
    }
    const recognition = new Recognition();
    voiceRecognitionRef.current = recognition;
    voiceBaseTextRef.current = input.trim();
    recognition.lang = "es-CO";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results as ArrayLike<any>)
        .map((result: any) => result[0]?.transcript || "")
        .join(" ").trim();
      setInput(voiceBaseTextRef.current ? `${voiceBaseTextRef.current} ${transcript}` : transcript);
    };
    recognition.onerror = (event: any) => {
      setVoiceListening(false);
      const errors: Record<string,string> = {
        "not-allowed": "Permite el acceso al micrófono desde los ajustes del navegador.",
        "audio-capture": "No se encontró un micrófono disponible.",
        "no-speech": "No se detectó voz. Pulsa el micrófono e inténtalo otra vez.",
        "network": "El reconocimiento de voz necesita conexión a Internet."
      };
      setHistoryError(errors[event.error] || "No se pudo usar el micrófono. Inténtalo de nuevo.");
    };
    recognition.onend = () => setVoiceListening(false);
    try {
      recognition.start();
      setVoiceListening(true);
      setHistoryError("");
    } catch {
      setVoiceListening(false);
      setHistoryError("No se pudo iniciar el micrófono. Revisa el permiso del navegador.");
    }
  }

  function notifyCompletion(title: string, body: string) {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    try {
      if (document.visibilityState === "hidden") new Notification(title, { body, icon: "/aion-logo.svg" });
    } catch { /* Las notificaciones son opcionales. */ }
  }

  function toggleReadAloud(value: string, index: number) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (speakingIndex === index) {
      window.speechSynthesis.cancel();
      setSpeakingIndex(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanTextForSpeech(value));
    utterance.lang = "es-CO";
    const availableVoices = window.speechSynthesis.getVoices();
    const spanishVoices = availableVoices.filter((voice) => /^es(-|_)/i.test(voice.lang));
    const paisaMaleVoice = spanishVoices.find((voice) =>
      /^es[-_]co$/i.test(voice.lang) &&
      /\b(male|masculino|jorge|andres|andrés|juan|carlos|diego|mateo|gonzalo|miguel|pablo)\b/i.test(voice.name)
    );
    const otherMaleSpanishVoice = spanishVoices.find((voice) =>
      /\b(male|masculino|jorge|andres|andrés|juan|carlos|diego|mateo|gonzalo|miguel|pablo)\b/i.test(voice.name)
    );
    if (paisaMaleVoice || otherMaleSpanishVoice) {
      utterance.voice = paisaMaleVoice || otherMaleSpanishVoice || null;
    }
    utterance.onend = () => setSpeakingIndex(null);
    utterance.onerror = () => setSpeakingIndex(null);
    setSpeakingIndex(index);
    window.speechSynthesis.speak(utterance);
  }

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

  async function generateMedia(requestedPrompt?: string, requestedMode?: "image") {
    const prompt = (requestedPrompt ?? input).trim();
    const mode = requestedMode ?? generationMode;
    if (!prompt || loading || !mode) return;
    if (!supabase) {
      setMessages((current) => [...current, { role: "assistant", content: "Supabase no está configurado." }]);
      return;
    }

    setLoading(true);
    setAttachMenuOpen(false);
    const userMessage: Message = { role: "user", content: prompt };
    const next = [...messages, userMessage];
    setMessages(next);
    setInput("");
    setGenerationMode(null);

    let ownerId: string | null = userId;
    let conversationId = activeConversationId;
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      ownerId = authData.user?.id ?? null;
      if (authError || !ownerId) throw new Error("Inicia sesión para generar contenido.");

      if (!conversationId) {
        const { data: created, error: createError } = await supabase
          .from("aion_conversations")
          .insert({ user_id: ownerId, title: prompt.slice(0, 60) || "Generación" })
          .select("id,title,updated_at")
          .single();
        if (createError || !created) throw new Error("No se pudo crear la conversación.");
        conversationId = created.id;
        setActiveConversationId(created.id);
        setConversations((current) => [created as Conversation, ...current]);
      }

      if (!conversationId) throw new Error("No se pudo identificar la conversación.");
      const ensuredConversationId = conversationId;
      await saveMessage(ensuredConversationId, userMessage, ownerId);
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, type: mode }),
      });
      const data: { url?: string; error?: string } = await response.json();
      if (!response.ok || !data.url) throw new Error(data.error || "No se pudo generar el archivo.");

      const resultText = `![Imagen generada por AION](${data.url})`;
      const assistantMessage: Message = { role: "assistant", content: resultText };
      setMessages((current) => [...current, assistantMessage]);
      await saveMessage(ensuredConversationId, assistantMessage, ownerId);
      const { data: updated } = await supabase
        .from("aion_conversations")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", ensuredConversationId)
        .eq("user_id", ownerId)
        .select("id,title,updated_at")
        .single();
      if (updated) setConversations((current) => [updated as Conversation, ...current.filter((item) => item.id !== ensuredConversationId)]);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Ocurrió un error inesperado.";
      setMessages((current) => [...current, { role: "assistant", content: detail }]);
    } finally {
      setLoading(false);
      notifyCompletion("AION terminó", "Tu imagen ya está lista.");
    }
  }

  async function openPersonalSpace() {
    setSpaceOpen(true);
    setMainMenuOpen(false);
    setSpaceLoading(true);
    setSpaceError("");
    try {
      const response = await fetch("/api/files");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo cargar tu espacio.");
      setSpaceFiles(data.files || []);
      setSpaceUsed(Number(data.used || 0));
    } catch (error) {
      setSpaceError(error instanceof Error ? error.message : "Error al cargar archivos.");
    } finally { setSpaceLoading(false); }
  }

  async function uploadToPersonalSpace(file?: File) {
    if (!file) return;
    setSpaceLoading(true);
    setSpaceError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/files", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo guardar el archivo.");
      await openPersonalSpace();
    } catch (error) {
      setSpaceError(error instanceof Error ? error.message : "Error al subir archivo.");
    } finally { setSpaceLoading(false); }
  }

  async function deletePersonalFile(id: string) {
    if (!confirm("¿Eliminar este archivo de tu espacio personal?")) return;
    setSpaceLoading(true);
    try {
      const response = await fetch("/api/files", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo eliminar.");
      await openPersonalSpace();
    } catch (error) {
      setSpaceError(error instanceof Error ? error.message : "Error al eliminar.");
    } finally { setSpaceLoading(false); }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generationMode) { await generateMedia(); return; }
    const text = input.trim();
    if (!text && attachments.length === 0) return;
    if (loading) return;

    // Detecta la intención de pedir un ZIP aunque el usuario lo exprese de distintas formas.
    const zipIntent = /\b(?:dame|da me|regálame|regalame|pásame|pasame|envíame|enviame|mándame|mandame|compárteme|comparteme|quiero|necesito|puedes|podrías|podrias|haz|hazme|créame|creame|crea|genera|genérame|generame|arma|ármame|armame|prepara|prepárame|preparame|comprime|empaqueta|exporta|descarga|descárgame|descargame)\b[\s\S]{0,140}\b(?:zip|\.zip|archivo comprimido|archivo zip|proyecto en zip)\b/i.test(text)
      || /\b(?:zip|\.zip|archivo comprimido|archivo zip|proyecto en zip)\b[\s\S]{0,100}\b(?:dame|regálame|regalame|pásame|pasame|envíame|enviame|quiero|necesito|hazme|créame|creame|genera|crea|prepara|arma|comprime|empaqueta|exporta)\b/i.test(text);
    const zipClarificationPending = messages.slice(-4).some((message) =>
      message.role === "assistant" && /(?:qué quieres que incluya el zip|qué proyecto quieres|qué debe incluir el zip|qué archivos debe incluir)/i.test(message.content)
    );
    const acceptsAnyZip = /^(?:no[, ]*)?(?:lo que sea|cualquiera|como quieras|sorpréndeme|sorprendeme|elige tú|elige tu|da igual|lo que quieras)[.! ]*$/i.test(text);
    if (attachments.length === 0 && (zipIntent || (zipClarificationPending && acceptsAnyZip))) {
      // Si la persona pide un ZIP sin especificar proyecto, elegir automáticamente un proyecto web sencillo.
      const requestDescription = zipIntent ? text : "Crea un proyecto web sencillo, completo y funcional desde cero. Incluye index.html, styles.css, script.js y README.txt. Elige un tema creativo por tu cuenta y no hagas preguntas.";
      const nextMessages: Message[] = [...messages, { role: "user", content: text }];
      setMessages(nextMessages);
      setInput("");
      setLoading(true);
      try {
        const response = await fetch("/api/files/zip", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: requestDescription }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "No se pudo generar el ZIP.");
        setMessages([...nextMessages, { role: "assistant", content: `[Descargar ZIP](${result.url})` }]);
      } catch (error) {
        setMessages([...nextMessages, { role: "assistant", content: error instanceof Error ? error.message : "No se pudo crear el ZIP." }]);
      } finally { setLoading(false); }
      return;
    }

    // Detecta solicitudes directas de creación de imágenes sin obligar a elegir el menú +.
    if (attachments.length === 0) {
      const imageIntent = /\b(crea|crear|genera|generar|haz|hacer|hazme|dibújame|dibuja|dibujar|ilustra|ilustrar|diseña|diseñar|imagina|renderiza|renderizar)\b.{0,140}\b(imagen|imágenes|foto|fotografía|ilustración|dibujo|póster|poster|logo|imagen|avatar|fondo|paisaje|personaje)\b/i.test(text)
        || /\b(imagen|foto|fotografía|ilustración|dibujo|logo|avatar|fondo)\b.{0,80}\b(crea|genera|haz|dibuja|diseña)\b/i.test(text)
        || /^(dibuja|dibújame|hazme|créame|crea|genera|genérame|ilustra|diseña)\b/i.test(text);
      if (imageIntent) {
        await generateMedia(text, "image");
        return;
      }
    }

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
    let conversationId = activeConversationId;
    let ownerId = userId;
    if (supabase) {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      ownerId = authData.user?.id ?? null;
      if (authError || !ownerId) {
        setHistoryError(`AION no detecta una sesión válida de Supabase${authError?.message ? `: ${authError.message}` : ""}. Cierra sesión y vuelve a entrar con Google.`);
      }
    }
    if (!supabase) {
      setHistoryError("No se guardó: Supabase no está configurado en esta web. Revisa las variables de entorno de Vercel.");
    }
    if (supabase && ownerId) {
      if (!conversationId) {
        const title = messageText.slice(0, 60) || "Nuevo chat";
        const { data: created, error: createError } = await supabase
          .from("aion_conversations")
          .insert({ user_id: ownerId, title })
          .select("id,title,updated_at")
          .single();
        if (!createError && created) {
          conversationId = created.id;
          setActiveConversationId(created.id);
          setConversations((current) => [created as Conversation, ...current]);
        } else {
          console.error("No se pudo crear la conversación:", createError?.message);
          setHistoryError(`No se pudo crear el chat: ${createError?.message || "error desconocido"}`);
        }
      }
      if (conversationId) {
        try {
          await saveMessage(conversationId, next[next.length - 1], ownerId);
          setHistoryError("");
        } catch {
          // El error ya se muestra en la interfaz; se continúa para no perder la respuesta de AION.
        }
      }
    } else if (supabase && !ownerId) {
      setHistoryError("No se guardó: no hay una sesión de Supabase activa. Cierra sesión y vuelve a entrar con Google.");
    }
    setInput("");
    setAttachments([]);
    setLoading(true);

    const controller = new AbortController();
    activeRequestRef.current = controller;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supportMode,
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

      const assistantMessage: Message = { role: "assistant", content: data.reply };
      setMessages([...next, assistantMessage]);
      if (conversationId) {
        try {
          const assistantMessageId = await saveMessage(conversationId, assistantMessage, ownerId);
          setHistoryError("");
          await saveGeneratedCode(assistantMessage.content, conversationId, assistantMessageId);
        } catch {
          // Se conserva la respuesta en pantalla aunque falle la persistencia.
        }
      }
      if (conversationId && supabase && userId) {
        const { data: updated } = await supabase
          .from("aion_conversations")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", conversationId)
          .eq("user_id", ownerId)
          .select("id,title,updated_at")
          .single();
        if (updated) setConversations((current) => [updated as Conversation, ...current.filter((item) => item.id !== conversationId)]);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        const message = error instanceof Error ? error.message : "Ocurrió un error inesperado.";
        setMessages([...next, { role: "assistant", content: message }]);
      }
    } finally {
      if (activeRequestRef.current === controller) activeRequestRef.current = null;
      setLoading(false);
      notifyCompletion("AION respondió", "Tu respuesta ya está disponible.");
    }
  }

  return (
    <main className="app-shell">
      {authInitialized && introVisible && (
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
              <button className="sidebar-new-chat" type="button" onClick={() => { setSupportMode(false); setMessages([]); setInput(""); setAttachments([]); setActiveConversationId(null); setMainMenuOpen(false); }}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18"/><path d="m18 4 2 2-2 2"/></svg><span>Nuevo chat</span><b>↵</b></button>
              <div className="sidebar-search"><svg className="aion-menu-icon search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input aria-label="Buscar chats" placeholder="Buscar en AION" onChange={(event) => { const q = event.target.value.toLowerCase(); document.querySelectorAll(".sidebar-history-item").forEach((item) => { (item as HTMLElement).hidden = !item.textContent?.toLowerCase().includes(q); }); }} /></div>
              <div className="sidebar-scroll">
                <section className="sidebar-section">
                  <div className="sidebar-heading"><span>ESPACIO AION</span><i /></div>
                  <button className="sidebar-item" type="button" onClick={() => { setSupportMode(false); setMainMenuOpen(false); }}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 20.5 8v8L12 21.2 3.5 16V8z"/><path d="m8 12 2.5 2.5L16.5 8.5"/></svg><span>AION</span><em>IA</em></button>
                  <button className="sidebar-item" type="button" onClick={openPersonalSpace}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5h7l2 2h9v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7V5a2 2 0 0 1 2-2h5l2 2h7"/></svg><span>Mi espacio</span><em>250 MB</em></button>
                  <AionStudio onPrompt={(value) => { setInput(value); setMainMenuOpen(false); }} onOpenSpace={openPersonalSpace} />
                  <button className="sidebar-item" type="button" onClick={() => { setSupportMode(true); setMessages([{ role: "assistant", content: "Soy el soporte especializado de AION. Cuéntame qué problema tienes en la web o qué función necesitas entender. Te guiaré paso a paso.\n\nSi prefieres contactar directamente al equipo, escribe a [Gmail: correo.aion.web@gmail.com](mailto:correo.aion.web@gmail.com?subject=Soporte%20AION) o [Outlook: correo.aion.web@outlook.com](mailto:correo.aion.web@outlook.com?subject=Soporte%20AION).\n\nAl enviar tu consulta, incluye qué estabas intentando hacer, qué ocurrió y el mensaje de error si aparece. Nunca incluyas contraseñas ni códigos de verificación." }]); setInput(""); setAttachments([]); setActiveConversationId(null); setMainMenuOpen(false); }}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13a8 8 0 0 1 16 0v4a2 2 0 0 1-2 2h-2v-6h4M4 13v4a2 2 0 0 0 2 2h2v-6H4"/><path d="M9 19v1a2 2 0 0 0 2 2h2"/></svg><span>Soporte</span><em>AYUDA</em></button>

                </section>
                <section className="sidebar-section sidebar-chats">
                  <div className="sidebar-heading"><span>RECIENTES</span><i /></div>
                  {historyError && <div className="sidebar-empty" role="alert">{historyError}</div>}
                  {conversations.length > 0 ? [...conversations.filter((conversation) => !archivedChats.includes(conversation.id)).sort((a,b) => Number(pinnedChats.includes(b.id))-Number(pinnedChats.includes(a.id))), ...conversations.filter((conversation) => archivedChats.includes(conversation.id))].map((conversation) => (
                    <div className="sidebar-chat-row" key={conversation.id}>
                      <button className="sidebar-history-item" type="button" onClick={() => openConversation(conversation.id)} aria-current={activeConversationId === conversation.id ? "page" : undefined}>
                        <svg className="aion-menu-icon history-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg><span>{conversation.title || "Conversación"}</span>
                        {pinnedChats.includes(conversation.id) && <small className="chat-pinned-mark">Fijado</small>}
                        {archivedChats.includes(conversation.id) && <small className="chat-pinned-mark">Archivado</small>}
                      </button>
                      <button className="chat-more-button" type="button" aria-label={`Opciones de ${conversation.title || "conversación"}`} aria-expanded={chatMenuId === conversation.id} onClick={() => setChatMenuId((current) => current === conversation.id ? null : conversation.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg></button>
                      {chatMenuId === conversation.id && <div className="chat-context-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => runChatMenuAction("share", conversation)}>Compartir</button>
                        <button type="button" role="menuitem" onClick={() => runChatMenuAction("pin", conversation)}>{pinnedChats.includes(conversation.id) ? "Desfijar" : "Fijar"}</button>
                        <button type="button" role="menuitem" onClick={() => runChatMenuAction("files", conversation)}>Archivos cargados</button>
                        <button type="button" role="menuitem" onClick={() => runChatMenuAction("search", conversation)}>Buscar en el chat</button>
                        <button type="button" role="menuitem" onClick={() => runChatMenuAction("home", conversation)}>{pinnedChats.includes(conversation.id) ? "Quitar de inicio" : "Agregar a inicio"}</button>
                        <button type="button" role="menuitem" onClick={() => runChatMenuAction("archive", conversation)}>{archivedChats.includes(conversation.id) ? "Desarchivar" : "Archivar"}</button>
                        <button className="chat-menu-delete" type="button" role="menuitem" onClick={() => runChatMenuAction("delete", conversation)}>Eliminar</button>
                      </div>}
                    </div>
                  )) : <div className="sidebar-empty"><span className="empty-orbit" aria-hidden="true">⦿✧</span><span>Tus conversaciones aparecerán aquí.</span></div>}
                </section>
              </div>
              <div className="sidebar-profile">
                <div className="sidebar-avatar">{(userEmail?.[0] || "A").toUpperCase()}</div>
                <div className="sidebar-profile-info"><strong>{userEmail || "Cuenta AION"}</strong><span><i /> Cuenta personal</span></div>
                <button className="sidebar-profile-menu" type="button" aria-label="Cerrar sesión" title="Cerrar sesión" onClick={signOut}><svg className="aion-menu-icon logout-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5"/><path d="M14 8l4 4-4 4M8 12h10"/></svg></button>
              </div>
            </nav>
          </>
        )}
      </header>

      
      <section className="chat-area" aria-label={supportMode ? "Soporte AION" : "Conversación AION"}>
        {messages.length === 0 ? (
          <div className="welcome">
            <img src="/aion-logo.svg" alt="" className="welcome-mark" />
            <h1>{supportMode ? "Soporte AION" : "¿En qué puedo ayudarte?"}</h1>
             {supportMode && <p className="welcome-subtitle">Asistencia especializada para resolver problemas de esta web.</p>}
          </div>
        ) : (
          <div className="messages">
            {messages.map((message, index) => (
              <article className={message.role === "user" ? "message user" : "message assistant"} key={index}>
                {message.role === "assistant" ? (
                  <>
                    <img src="/aion-logo.svg" alt="" className="message-mark" />
                    <div className="assistant-message-body">
                      <div className="message-content">
                        {message.attachments?.length ? (
                          <div className="message-attachments">
                            {message.attachments.map((file, fileIndex) => (
                              file.previewUrl ? (
                                <img key={fileIndex} src={file.previewUrl} alt={file.name} />
                              ) : (
                                <span className="attachment-file-icon" key={fileIndex}>{file.name}</span>
                              )
                            ))}
                          </div>
                        ) : null}
                        {message.content && (
                          <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                            pre({ children }) {
                              const child = React.Children.toArray(children).find((item) => React.isValidElement(item));
                              if (React.isValidElement(child)) {
                                const props = child.props as { className?: string; children?: React.ReactNode };
                                const language = props.className?.match(/language-([\w-]+)/)?.[1] || "código";
                                const code = String(props.children ?? "").replace(/\n$/, "");
                                return <CodeBlock code={code} language={language} />;
                              }
                              return <pre>{children}</pre>;
                            },
                            img({ src, alt }) {
                              if (typeof src !== "string" || !src) return null;
                              return (
                                <div className="generated-image-wrap">
                                  <button type="button" className="generated-image-open" onClick={() => setOpenedImage(src)} aria-label="Ampliar imagen generada">
                                    <img src={src} alt={alt || "Imagen generada por AION"} loading="lazy" />
                                  </button>
                                  <a className="generated-image-download" href={src} download="aion-imagen.png" target="_blank" rel="noreferrer">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/></svg>
                                    Descargar imagen
                                  </a>
                                </div>
                              );
                            },
                            a({ href, children }) {
                              const safeHref = safeLinkHref(typeof href === "string" ? href : undefined);
                              if (!safeHref) return <>{children}</>;
                              if (/^https?:\/\//i.test(safeHref) && /\.(mp4|webm|mov)(?:$|[?#])/i.test(safeHref)) {
                                return (
                                  <div className="generated-media-video">
                                    <video className="generated-video" src={safeHref} controls playsInline preload="metadata">
                                      Tu navegador no puede reproducir este vídeo.
                                    </video>
                                    <a className="generated-image-download" href={safeHref} download="aion-video.mp4" target="_blank" rel="noopener noreferrer">
                                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/></svg>
                                      Descargar vídeo
                                    </a>
                                  </div>
                                );
                              }
                              const linkLabel = React.Children.toArray(children).map((child) => typeof child === "string" || typeof child === "number" ? String(child) : "").join("").trim();
                              if (linkLabel.toLowerCase() === "descargar zip") {
                                return (
                                  <a className="generated-image-download zip-download-button" href={safeHref} download="aion-proyecto.zip" rel="noopener noreferrer">
                                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/></svg>
                                    Descargar ZIP
                                  </a>
                                );
                              }
                              return <a href={safeHref} target="_self" rel="noopener noreferrer">{children}</a>;
                            },
                          }}>{linkifyPlainUrls(message.content)}</ReactMarkdown>
                        )}
                      </div>
                      {message.content && (
                        <div className="message-actions" aria-label="Acciones del mensaje">
                          <button type="button" title="Copiar respuesta" aria-label="Copiar respuesta" onClick={() => copyMessage(message.content)}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>
                          </button>
                          <button type="button" title={speakingIndex === index ? "Detener lectura" : "Leer en voz alta"} aria-label={speakingIndex === index ? "Detener lectura" : "Leer en voz alta"} className={speakingIndex === index ? "selected" : ""} onClick={() => toggleReadAloud(message.content, index)}>
                            {speakingIndex === index
                              ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
                              : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4z"/><path d="M17 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/></svg>}
                          </button>
                          <button type="button" title="Buena respuesta" aria-label="Buena respuesta" className={messageFeedback[index] === "like" ? "selected" : ""} onClick={() => setMessageFeedback((current) => ({ ...current, [index]: current[index] === "like" ? undefined as never : "like" }))}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v10H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM7 20h9.2a2 2 0 0 0 2-1.6l1.5-7A2 2 0 0 0 17.8 9H13l.7-3.2A2.3 2.3 0 0 0 11.5 3L7 10z"/></svg>
                          </button>
                          <button type="button" title="Mala respuesta" aria-label="Mala respuesta" className={messageFeedback[index] === "dislike" ? "selected" : ""} onClick={() => setMessageFeedback((current) => ({ ...current, [index]: current[index] === "dislike" ? undefined as never : "dislike" }))}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V4H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2zM7 4h9.2a2 2 0 0 1 2 1.6l1.5 7a2 2 0 0 1-1.9 2.4H13l.7 3.2a2.3 2.3 0 0 1-2.2 2.8L7 14z"/></svg>
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="user-message-content">
                    {message.attachments?.length ? (
                      <div className="message-attachments">
                        {message.attachments.map((file, fileIndex) => (
                          file.previewUrl ? (
                            <img key={fileIndex} src={file.previewUrl} alt={file.name} />
                          ) : (
                            <span className="attachment-file-icon" key={fileIndex}>{file.name}</span>
                          )
                        ))}
                      </div>
                    ) : null}
                    {message.content && <p>{message.content}</p>}
                  </div>
                )}
              </article>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </section>
      {historyError && <div className="sidebar-empty" role="alert" style={{ maxWidth: 720, margin: "0 auto 10px", color: "#ff8b8b" }}>{historyError}</div>}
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
              <button type="button" role="menuitem" onClick={() => { setGenerationMode("image"); setAttachMenuOpen(false); }}>
                <span className="attach-menu-icon"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m4 17 5-5 3 3 3-4 5 6"/></svg></span><span>Generar imagen</span>
              </button>
            </div>
          )}
        </div>
        <div className="composer-main">
          {generationMode && <div className="generation-mode"><span>Generar imagen</span><button type="button" onClick={() => setGenerationMode(null)} aria-label="Cancelar generación">×</button></div>}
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
            placeholder={generationMode ? "Describe la imagen que quieres crear..." : "Escribe un mensaje..."}
            aria-label="Escribe un mensaje"
            rows={1}
          />
        </div>
        <button className={`voice-input-button${voiceListening ? " is-listening" : ""}`} type="button" onClick={toggleVoiceInput} aria-label={voiceListening ? "Detener dictado por voz" : "Dictar mensaje por voz"} title={voiceListening ? "Escuchando… pulsa para detener" : "Dictar mensaje por voz"} disabled={loading}>
          {voiceListening && <span className="voice-live-dot" aria-hidden="true" />}
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8"/></svg>
        </button>
        <button
          className={loading ? "send-button is-stop" : "send-button"}
          type="submit"
          aria-label={loading ? "Detener respuesta" : "Enviar mensaje"}
          title={loading ? "Detener respuesta" : "Enviar mensaje"}
          disabled={!loading && !input.trim() && attachments.length === 0}
          onClick={loading ? () => activeRequestRef.current?.abort() : undefined}
        >
          {loading
            ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
            : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>}
        </button>
      </form>
      <p className="disclaimer">AION puede cometer errores. Comprueba la información importante.</p>
      {spaceOpen && <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="Mi espacio" onClick={() => setSpaceOpen(false)}>
        <section className="personal-space-panel" onClick={(event) => event.stopPropagation()}>
          <header><div><strong>Mi espacio</strong><span>Archivos privados · 250 MB</span></div><button type="button" onClick={() => setSpaceOpen(false)} aria-label="Cerrar">×</button></header>
          <div className="personal-space-meter"><div><span>{(spaceUsed / 1048576).toFixed(1)} MB usados</span><span>250 MB</span></div><i><b style={{width:`${Math.min(100, spaceUsed / 262144000 * 100)}%`}} /></i></div>
          <button type="button" className="personal-space-upload" onClick={() => spaceInputRef.current?.click()}>＋ Guardar archivo</button>
          <input ref={spaceInputRef} className="file-input" type="file" onChange={(event) => uploadToPersonalSpace(event.target.files?.[0])} />
          {spaceError && <p role="alert">{spaceError}</p>}
          {spaceLoading ? <p>Cargando...</p> : spaceFiles.length ? <div className="personal-space-list">{spaceFiles.map(file => <article key={file.id}><div><strong>{file.file_name}</strong><small>{(file.size_bytes / 1048576).toFixed(2)} MB</small></div><a href={file.url || "#"} target="_blank" rel="noopener noreferrer">Abrir</a><button type="button" onClick={() => deletePersonalFile(file.id)} aria-label={`Eliminar ${file.file_name}`}>×</button></article>)}</div> : <p className="personal-space-empty">Todavía no tienes archivos guardados.</p>}
        </section>
      </div>}
      {openedImage && <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="Imagen ampliada" onClick={() => setOpenedImage(null)}><button type="button" className="image-lightbox-close" onClick={() => setOpenedImage(null)} aria-label="Cerrar imagen">×</button><img src={openedImage} alt="Imagen ampliada" onClick={(event) => event.stopPropagation()} /></div>}
    </main>
  );
}
