"use client";

import React, { FormEvent, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { createClient } from "@/lib/supabase/client";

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

function safeLinkHref(href?: string) {
  if (!href || /[\\u0000-\\u001f\\u007f]/.test(href)) return null;
  try {
    const parsed = new URL(href, window.location.origin);
    if (["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol)) {
      if ((parsed.protocol === "http:" || parsed.protocol === "https:") && !parsed.hostname) return null;
      return href;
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
        <button type="button" onClick={copyCode} aria-label="Copiar código">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>
          {copied ? "Copiado" : "Copiar código"}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [hostingOpen, setHostingOpen] = useState(false);
  const [hostingType, setHostingType] = useState<"bot" | "web" | null>(null);
  const [hostingName, setHostingName] = useState("");
  const [hostingTech, setHostingTech] = useState("Node.js");
  const [hostingNotice, setHostingNotice] = useState("");
  const [hostingStage, setHostingStage] = useState("form");
  const [hostingStatus, setHostingStatus] = useState("Detenido");
  const [hostingServerId, setHostingServerId] = useState<string | null>(null);
  const [hostingLogs, setHostingLogs] = useState(["[AION] Panel preparado.", "[AION] Esperando conexión con Pterodactyl."]);
  const [hostingAiInput, setHostingAiInput] = useState("");
  const [hostingAiReply, setHostingAiReply] = useState("");
  const [hostingEnv, setHostingEnv] = useState("TOKEN=");
  const [hostingTab, setHostingTab] = useState<"console" | "files" | "variables" | "activity" | "ai" | "settings">("console");
  type HostingFile = { path: string; name: string; size: number; kind: string; content: string; isDirectory: boolean };
  const [hostingLocalFiles, setHostingLocalFiles] = useState<HostingFile[]>([
    { path: "src", name: "src", size: 0, kind: "DIR", content: "", isDirectory: true },
    { path: "index.js", name: "index.js", size: 0, kind: "JS", content: '// Archivo principal\nconsole.log("AION Hosting listo");\n', isDirectory: false },
    { path: "package.json", name: "package.json", size: 0, kind: "JSON", content: '{\n  "name": "mi-proyecto",\n  "version": "1.0.0",\n  "scripts": { "start": "node index.js" }\n}\n', isDirectory: false },
  ]);
  const [hostingSelectedPath, setHostingSelectedPath] = useState("index.js");
  const [hostingEditorContent, setHostingEditorContent] = useState('// Archivo principal\nconsole.log("AION Hosting listo");\n');
  const [hostingSaveState, setHostingSaveState] = useState("Guardado");
  const [hostingExpandedFolders, setHostingExpandedFolders] = useState<string[]>(["src"]);
  const [hostingFileNotice, setHostingFileNotice] = useState("");
  const hostingUploadRef = useRef<HTMLInputElement>(null);
  const hostingAiHistoryRef = useRef<Array<{role:"user"|"assistant";content:string}>>([]);
  useEffect(() => {
    try {
      const legacyFiles = window.localStorage.getItem("aion-hosting-files-v2");
      if (!legacyFiles) return;
      const parsed = JSON.parse(legacyFiles) as HostingFile[];
      if (Array.isArray(parsed) && parsed.every(file => typeof file.path === "string")) {
        setHostingLocalFiles(parsed);
        const first = parsed.find(file => !file.isDirectory);
        if (first) { setHostingSelectedPath(first.path); setHostingEditorContent(first.content || ""); }
      }
    } catch {}
  }, []);


  function openHostingFile(file: HostingFile) {
    if (file.isDirectory) {
      setHostingExpandedFolders(current => current.includes(file.path) ? current.filter(path => path !== file.path) : [...current, file.path]);
      return;
    }
    setHostingSelectedPath(file.path);
    setHostingEditorContent(file.content || "");
    setHostingTab("files");
  }

  function updateHostingEditor(value: string) {
    setHostingEditorContent(value);
    setHostingSaveState("Cambios pendientes…");
    setHostingLocalFiles(current => current.map(file => file.path === hostingSelectedPath ? { ...file, content: value, size: new Blob([value]).size } : file));
  }

  async function askHostingAI(prompt: string) {
    const requestText = prompt.trim();
    if (!requestText) return;
    setHostingAiInput("");
    setHostingAiReply("AION está analizando tu proyecto…");
    try {
      const response = await fetch("/api/hosting-ai", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: requestText, projectType: hostingType === "bot" ? "Bot" : "Web", technology: hostingTech,
          files: hostingLocalFiles.filter(file => !file.isDirectory && !/^\.env($|\.)/i.test(file.name)).map(file => ({ path: file.path, content: file.content.slice(0, 10000) })),
          history: hostingAiHistoryRef.current.slice(-6) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo completar la solicitud.");
      const changes = Array.isArray(data.files) ? data.files as Array<{path:string;content:string}> : [];
      if (changes.length) {
        const next = [...hostingLocalFiles];
        for (const change of changes) {
          if (!change || typeof change.path !== "string" || typeof change.content !== "string" || change.path.startsWith("/") || change.path.split("/").includes("..")) continue;
          const path = change.path.replace(/^\.\//, "").trim();
          if (!path || path.length > 180) continue;
          const name = path.split("/").pop() || path;
          const entry: HostingFile = { path, name, size: new Blob([change.content]).size, kind: name.split(".").pop()?.toUpperCase() || "FILE", content: change.content, isDirectory: false };
          const index = next.findIndex(file => file.path === path);
          if (index >= 0) next[index] = entry; else next.push(entry);
          const parts = path.split("/");
          for (let i = 1; i < parts.length; i++) {
            const folderPath = parts.slice(0, i).join("/");
            if (!next.some(file => file.path === folderPath)) next.push({ path: folderPath, name: parts[i-1], size: 0, kind: "DIR", content: "", isDirectory: true });
          }
        }
        setHostingLocalFiles(next);
        const first = changes.find(change => typeof change?.path === "string" && typeof change?.content === "string");
        if (first) { setHostingSelectedPath(first.path); setHostingEditorContent(first.content); setHostingTab("files"); }
      }
      const reply = typeof data.reply === "string" ? data.reply : "Cambios preparados.";
      setHostingAiReply(changes.length ? reply + "\n\nSe prepararon " + changes.length + " archivo(s). Revisa el editor; se guardarán automáticamente en este dispositivo." : reply);
      const updatedHistory: Array<{ role: "user" | "assistant"; content: string }> = [
        ...hostingAiHistoryRef.current,
        { role: "user", content: requestText },
        { role: "assistant", content: reply },
      ];
      hostingAiHistoryRef.current = updatedHistory.slice(-8);
    } catch (error) { setHostingAiReply(error instanceof Error ? error.message : "No se pudo conectar con AION."); }
  }

  async function appendHostingLog(message: string, logType = "activity") {
    setHostingLogs(current => [...current, message].slice(-200));
    if (!supabase || !hostingServerId || !userId) return;
    const { error } = await supabase.from("aion_hosting_logs").insert({
      server_id: hostingServerId, user_id: userId, message, log_type: logType
    });
    if (error) setHostingFileNotice("No se pudo guardar el registro: " + error.message);
  }

  async function createHostingServer() {
    if (!supabase || !userId) {
      setHostingNotice("Inicia sesión para crear tu servidor.");
      return;
    }
    const { data: existing, error: lookupError } = await supabase.from("aion_hosting_servers")
      .select("id,name,server_type,technology,status").eq("user_id", userId).maybeSingle();
    if (lookupError) { setHostingNotice("No se pudo comprobar tu cuenta: " + lookupError.message); return; }
    if (existing) {
      setHostingServerId(existing.id); setHostingName(existing.name); setHostingType(existing.server_type);
      setHostingTech(existing.technology); setHostingStatus(existing.status); setHostingStage("panel");
      setHostingNotice("Tu cuenta ya tiene un servidor. Abrimos el que ya existe.");
      return;
    }
    const { data: created, error } = await supabase.from("aion_hosting_servers").insert({
      user_id: userId, name: hostingName.trim(), server_type: hostingType, technology: hostingTech, status: "Detenido"
    }).select("id").single();
    if (error || !created) {
      setHostingNotice(error?.code === "23505" ? "Ya existe un servidor en esta cuenta." : "No se pudo crear el servidor: " + (error?.message || "error desconocido"));
      return;
    }
    setHostingServerId(created.id);
    setHostingStatus("Detenido");
    setHostingStage("installing");
    const initialLogs = ["[AION] Servidor creado y guardado en Supabase.", "[AION] Panel preparado. Pterodactyl todavía no está conectado."];
    setHostingLogs(initialLogs);
    for (const message of initialLogs) {
      await supabase.from("aion_hosting_logs").insert({ server_id: created.id, user_id: userId, message, log_type: "system" });
    }
    window.setTimeout(() => setHostingStage("panel"), 1800);
  }

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [generationMode, setGenerationMode] = useState<"image" | "video" | null>(null);
  const [openedImage, setOpenedImage] = useState<string | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [mainMenuOpen, setMainMenuOpen] = useState(false);
  const [introVisible, setIntroVisible] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyError, setHistoryError] = useState("");
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [messageFeedback, setMessageFeedback] = useState<Record<number, "like" | "dislike">>({});
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const activeRequestRef = useRef<AbortController | null>(null);
  const supabase = createClient();

  useEffect(() => {
    if (!hostingOpen || !userId) return;
    let cancelled = false;
    const client = createClient();
    if (!client) return;
    async function loadHostingServer() {
      const { data: server, error } = await client.from("aion_hosting_servers")
        .select("id,name,server_type,technology,status")
        .eq("user_id", userId)
        .maybeSingle();
      if (cancelled) return;
      if (error) { setHostingNotice("No se pudo cargar tu servidor: " + error.message); setHostingStage("form"); return; }
      if (!server) { setHostingServerId(null); setHostingStage("form"); return; }
      setHostingServerId(server.id);
      setHostingName(server.name);
      setHostingType(server.server_type);
      setHostingTech(server.technology);
      setHostingStatus(server.status);
      const { data: logs } = await client.from("aion_hosting_logs").select("message")
        .eq("server_id", server.id).order("created_at", { ascending: true }).limit(100);
      if (!cancelled && logs?.length) setHostingLogs(logs.map(item => item.message));
      const { data: storedFiles } = await client.from("aion_hosting_files")
        .select("path,name,size,kind,is_directory,storage_path")
        .eq("server_id", server.id).order("path");
      if (!storedFiles || cancelled) { if (!cancelled) setHostingStage("panel"); return; }
      const restored: HostingFile[] = await Promise.all(storedFiles.map(async (item: any) => {
        let content = "";
        if (!item.is_directory && item.storage_path && !/^\.env($|\.)/i.test(item.name)) {
          const { data: blob } = await client.storage.from("aion-hosting-files").download(item.storage_path);
          if (blob && /\.(js|jsx|ts|tsx|json|html|css|txt|md|py|yml|yaml|xml|sh|toml)$/i.test(item.name)) {
            try { content = await blob.text(); } catch {}
          }
        }
        return { path: item.path, name: item.name, size: Number(item.size || 0), kind: item.kind, content, isDirectory: item.is_directory };
      }));
      if (!cancelled && restored.length) {
        setHostingLocalFiles(restored);
        const first = restored.find(file => !file.isDirectory);
        if (first) { setHostingSelectedPath(first.path); setHostingEditorContent(first.content); }
      }
      if (!cancelled) setHostingStage("panel");
    }
    void loadHostingServer();
    return () => { cancelled = true; };
  }, [hostingOpen, userId]);

  useEffect(() => {
    if (!hostingOpen || hostingStage !== "panel" || !hostingServerId || !userId) return;
    setHostingSaveState("Guardando en Supabase…");
    const timer = window.setTimeout(async () => {
      const client = createClient();
      if (!client) return;
      try {
        for (const file of hostingLocalFiles) {
          const path = file.path.replace(/\\/g, "/").replace(/^\/+/, "");
          if (!path || path.split("/").includes("..") || /^\.env($|\.)/i.test(file.name)) continue;
          const storagePath = userId + "/" + hostingServerId + "/" + path;
          if (!file.isDirectory && (file.content !== "" || file.size === 0)) {
            const { error: uploadError } = await client.storage.from("aion-hosting-files")
              .upload(storagePath, new Blob([file.content], { type: "text/plain;charset=utf-8" }), { upsert: true });
            if (uploadError) throw uploadError;
          }
          const { error } = await client.from("aion_hosting_files").upsert({
            server_id: hostingServerId, user_id: userId, path, name: file.name,
            size: file.size, kind: file.kind, is_directory: file.isDirectory,
            storage_path: file.isDirectory || /^\.env($|\.)/i.test(file.name) ? null : storagePath,
            updated_at: new Date().toISOString()
          }, { onConflict: "server_id,path" });
          if (error) throw error;
        }
        setHostingSaveState("Guardado en Supabase");
      } catch (error) {
        setHostingSaveState(error instanceof Error ? "Error al guardar: " + error.message : "No se pudo guardar en Supabase");
      }
    }, 700);
    return () => window.clearTimeout(timer);
  }, [hostingLocalFiles, hostingOpen, hostingStage, hostingServerId, userId]);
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

  async function generateMedia(requestedPrompt?: string, requestedMode?: "image" | "video") {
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

      const resultText = mode === "image"
        ? `![Imagen generada por AION](${data.url})`
        : `[Vídeo generado por AION](${data.url})`;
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
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (generationMode) { await generateMedia(); return; }
    const text = input.trim();
    if (!text && attachments.length === 0) return;
    if (loading) return;

    // Detecta solicitudes directas de creación para usar Hugging Face sin obligar a elegir el menú +.
    if (attachments.length === 0) {
      const imageIntent = /\b(crea|crear|genera|generar|haz|hacer|dibuja|dibujar|produce|producir|renderiza|renderizar)\b.{0,90}\b(imagen|imágenes|foto|fotografía|ilustración|dibujo|poster|póster|logo)\b/i.test(text)
        || /\b(imagen|foto|fotografía|ilustración)\b.{0,50}\b(crea|genera|haz|dibuja)\b/i.test(text);
      const videoIntent = /\b(crea|crear|genera|generar|haz|hacer|produce|producir|renderiza|renderizar)\b.{0,90}\b(vídeo|video|clip|animación)\b/i.test(text)
        || /\b(vídeo|video|clip|animación)\b.{0,50}\b(crea|genera|haz)\b/i.test(text);
      if (imageIntent || videoIntent) {
        await generateMedia(text, videoIntent ? "video" : "image");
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
              <button className="sidebar-new-chat" type="button" onClick={() => { setMessages([]); setInput(""); setAttachments([]); setActiveConversationId(null); setMainMenuOpen(false); }}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18"/><path d="m18 4 2 2-2 2"/></svg><span>Nuevo chat</span><b>↵</b></button>
              <div className="sidebar-search"><svg className="aion-menu-icon search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><input aria-label="Buscar chats" placeholder="Buscar en AION" onChange={(event) => { const q = event.target.value.toLowerCase(); document.querySelectorAll(".sidebar-history-item").forEach((item) => { (item as HTMLElement).hidden = !item.textContent?.toLowerCase().includes(q); }); }} /></div>
              <div className="sidebar-scroll">
                <section className="sidebar-section">
                  <div className="sidebar-heading"><span>ESPACIO AION</span><i /></div>
                  <button className="sidebar-item" type="button" onClick={() => { setHostingOpen(false); setMainMenuOpen(false); }}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8 20.5 8v8L12 21.2 3.5 16V8z"/><path d="m8 12 2.5 2.5L16.5 8.5"/></svg><span>AION</span><em>IA</em></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="4" ry="9" transform="rotate(45 12 12)"/><path d="M18.5 4.5h.01"/></svg><span>Explorar</span></button>
                  <button className="sidebar-item" type="button" onClick={() => { setHostingOpen(true); setMainMenuOpen(false); }}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/></svg><span>Hosting</span></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3.5" width="18" height="17" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 5-5 3.5 3 2.5-2.5 5 5"/></svg><span>Imágenes</span></button>
                  <button className="sidebar-item" type="button" onClick={() => setMainMenuOpen(false)}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 6h16M8 3v17M12 9h5M12 13h5"/></svg><span>Biblioteca</span></button>
                  <button className="sidebar-item" type="button" onClick={createProject}><svg className="aion-menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5h7l2 2H21v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7.5v-2a2 2 0 0 1 2-2h4l2 2h5"/></svg><span>Crear proyecto</span></button>
                </section>
                <section className="sidebar-section sidebar-chats">
                  <div className="sidebar-heading"><span>RECIENTES</span><i /></div>
                  {historyError && <div className="sidebar-empty" role="alert">{historyError}</div>}
                  {conversations.length > 0 ? conversations.map((conversation) => (
                    <button className="sidebar-history-item" type="button" key={conversation.id} onClick={() => openConversation(conversation.id)} aria-current={activeConversationId === conversation.id ? "page" : undefined}>
                      <svg className="aion-menu-icon history-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>{conversation.title || "Conversación"}
                    </button>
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

      {hostingOpen ? (
        <section className="hosting-area" aria-label="Hosting AION">
          <div className="hosting-heading">
            <span className="hosting-kicker">AION SERVICES</span>
            <h1>Hosting</h1>
            <p>Elige qué proyecto quieres alojar.</p>
          </div>

          {hostingStage === "installing" ? <div className="hosting-install-screen"><div className="hosting-spinner"></div><h2>Instalando tu servidor</h2><p>Preparando tu panel AION...</p><small>Vista previa: falta conectar Pterodactyl.</small></div> : hostingStage === "panel" ? (
            <div className="hosting-server-panel">
              <button className="hosting-back" type="button" onClick={()=>{setHostingStage("form");setHostingType(null);}}>← Hosting</button>
              <div className="hosting-server-heading"><div><span className="hosting-kicker">AION SERVER</span><h2>{hostingName || "Mi servidor"}</h2><p>{hostingTech} · 520 MB RAM · 100% CPU</p></div><span>{hostingStatus}</span></div>
              <div className="hosting-controls">
                <button type="button" onClick={async()=>{setHostingStatus("En línea");if(supabase&&hostingServerId)await supabase.from("aion_hosting_servers").update({status:"En línea",updated_at:new Date().toISOString()}).eq("id",hostingServerId);void appendHostingLog("[AION] Inicio solicitado (demostración).");}}>▶ Iniciar</button>
                <button type="button" onClick={async()=>{setHostingStatus("Detenido");if(supabase&&hostingServerId)await supabase.from("aion_hosting_servers").update({status:"Detenido",updated_at:new Date().toISOString()}).eq("id",hostingServerId);void appendHostingLog("[AION] Detención solicitada (demostración).");}}>■ Detener</button>
                <button type="button" onClick={async()=>{setHostingStatus("Detenido");if(supabase&&hostingServerId)await supabase.from("aion_hosting_servers").update({status:"Detenido",updated_at:new Date().toISOString()}).eq("id",hostingServerId);void appendHostingLog("[AION] Reinicio solicitado (demostración).");}}>↻ Reiniciar</button>
              </div>
              <nav className="hosting-tabs" aria-label="Secciones del servidor">
                {([{id:"console",label:"Consola"},{id:"files",label:"Files"},{id:"variables",label:"Variables"},{id:"activity",label:"Actividad"},{id:"ai",label:"IA"},{id:"settings",label:"Configuración"}] as const).map(tab=>(
                  <button key={tab.id} type="button" className={hostingTab===tab.id?"active":""} aria-current={hostingTab===tab.id?"page":undefined} onClick={()=>setHostingTab(tab.id)}>{tab.label}</button>
                ))}
              </nav>
              <div className="hosting-tab-content">
                {hostingTab==="console" && <section className="hosting-module"><div className="hosting-module-title"><h3>Consola</h3><span>{hostingStatus}</span></div><div className="hosting-console">{hostingLogs.map((line,i)=><p key={i}>{line}</p>)}</div><small>La consola en vivo estará disponible al conectar el servidor de ejecución.</small></section>}
                {hostingTab==="files" && <section className="hosting-module hosting-files-module">
                  <div className="hosting-files-top"><div><h3>Explorador de archivos</h3><p>Sube archivos sueltos, varios archivos o un paquete ZIP. También podrás crear carpetas y editar código.</p></div><button type="button" onClick={()=>hostingUploadRef.current?.click()}>＋ Subir archivos</button><input ref={hostingUploadRef} type="file" multiple className="hosting-hidden-input" onChange={async e=>{const picked=Array.from(e.target.files||[]);const added:HostingFile[]=[];for(const file of picked){const path=(file as any).webkitRelativePath||file.name;const isSecretFile=/^\.env($|\.)/i.test(file.name);const isText=!isSecretFile&&(/\.(js|jsx|ts|tsx|json|html|css|txt|md|py|yml|yaml|xml|sh|toml)$/i.test(file.name)||file.type.startsWith("text/"));let content="";if(isText&&file.size<1048576){try{content=await file.text();}catch{content="";}}added.push({path,name:file.name,size:file.size,kind:file.name.toLowerCase().endsWith(".zip")?"ZIP":file.name.split(".").pop()?.toUpperCase()||"FILE",content,isDirectory:false});const parts=path.split("/");for(let i=1;i<parts.length;i++){const folderPath=parts.slice(0,i).join("/");if(!hostingLocalFiles.some(item=>item.path===folderPath)&&!added.some(item=>item.path===folderPath))added.push({path:folderPath,name:parts[i-1],size:0,kind:"DIR",content:"",isDirectory:true});}}setHostingLocalFiles(old=>[...old.filter(item=>!added.some(file=>file.path===item.path)),...added]);
if (supabase && hostingServerId && userId) {
  for (const file of picked) {
    const path = ((file as any).webkitRelativePath || file.name).replace(/\\/g, "/").replace(/^\/+/, "");
    if (!path || path.split("/").includes("..") || /^\.env($|\.)/i.test(file.name)) continue;
    const storagePath = userId + "/" + hostingServerId + "/" + path;
    const { error: uploadError } = await supabase.storage.from("aion-hosting-files").upload(storagePath, file, { upsert: true, contentType: file.type || "application/octet-stream" });
    if (uploadError) { setHostingFileNotice("No se pudo subir " + file.name + ": " + uploadError.message); continue; }
    const { error: metaError } = await supabase.from("aion_hosting_files").upsert({
      server_id: hostingServerId, user_id: userId, path, name: file.name, size: file.size,
      kind: file.name.toLowerCase().endsWith(".zip") ? "ZIP" : file.name.split(".").pop()?.toUpperCase() || "FILE",
      is_directory: false, storage_path: storagePath, updated_at: new Date().toISOString()
    }, { onConflict: "server_id,path" });
    if (metaError) setHostingFileNotice("Archivo subido, pero faltan sus datos: " + metaError.message);
  }
  for (const folder of added.filter(item => item.isDirectory)) {
    const { error } = await supabase.from("aion_hosting_files").upsert({
      server_id: hostingServerId, user_id: userId, path: folder.path, name: folder.name,
      size: 0, kind: "DIR", is_directory: true, storage_path: null, updated_at: new Date().toISOString()
    }, { onConflict: "server_id,path" });
    if (error) setHostingFileNotice("No se pudo guardar la carpeta: " + error.message);
  }
} else {
  setHostingFileNotice("Inicia sesión y crea tu servidor antes de subir archivos.");
}
setHostingFileNotice(picked.length+" archivo(s) añadidos a Supabase. Los archivos de texto se pueden abrir para editarlos.");e.currentTarget.value="";}}/></div>
                  <div className="hosting-file-toolbar"><button type="button" onClick={()=>{const name=window.prompt("Ruta del archivo (ej. src/index.js):");if(name?.trim()){const path=name.trim().replace(/^\/+|\\/g,"");if(path.split("/").includes(".."))return;const file:HostingFile={path,name:path.split("/").pop()||path,size:0,kind:path.split(".").pop()?.toUpperCase()||"FILE",content:"",isDirectory:false};setHostingLocalFiles(old=>[...old.filter(item=>item.path!==path),file]);setHostingSelectedPath(path);setHostingEditorContent("");setHostingFileNotice("Archivo creado: "+path);}}}>＋ Nuevo archivo</button><button type="button" onClick={()=>{const name=window.prompt("Ruta de la carpeta (ej. src/commands):");if(name?.trim()){const path=name.trim().replace(/^\/+|\\/g,"").replace(/\/+$/,"");if(path.split("/").includes(".."))return;setHostingLocalFiles(old=>old.some(item=>item.path===path)?old:[...old,{path,name:path.split("/").pop()||path,size:0,kind:"DIR",content:"",isDirectory:true}]);setHostingExpandedFolders(old=>[...old,path]);setHostingFileNotice("Carpeta creada: "+path);}}}>＋ Nueva carpeta</button><span>{hostingLocalFiles.length} elementos · {hostingSaveState}</span></div>
                  <div className="hosting-file-workspace"><div className="hosting-file-tree"><strong>ARCHIVOS DEL PROYECTO</strong>{hostingLocalFiles.map((file,index)=>{const depth=file.path.split("/").length-1;const parent=file.path.split("/").slice(0,-1).join("/");const visible=!parent||hostingExpandedFolders.includes(parent);if(!visible)return null;return <button key={file.path+"-"+index} type="button" className={hostingSelectedPath===file.path?"selected":""} style={{paddingLeft:12+depth*14}} onClick={()=>openHostingFile(file)}><span>{file.isDirectory?(hostingExpandedFolders.includes(file.path)?"▾":"▸"):file.kind.slice(0,4)}</span>{file.name}</button>;})}</div><div className="hosting-file-editor"><div className="hosting-editor-head"><strong>{hostingSelectedPath||"Selecciona un archivo"}</strong><span>{hostingSaveState}</span></div>{hostingLocalFiles.find(file=>file.path===hostingSelectedPath)?.isDirectory?<p className="hosting-editor-empty">Carpeta abierta. Selecciona un archivo para editarlo.</p>:hostingSelectedPath?<textarea spellCheck={false} value={hostingEditorContent} onChange={e=>updateHostingEditor(e.target.value)} placeholder="Escribe el contenido del archivo…"/>:<p className="hosting-editor-empty">Selecciona un archivo del explorador para comenzar.</p>}</div></div>
                  {hostingFileNotice && <p className="hosting-tab-note" role="status">{hostingFileNotice}</p>}
                  <p className="hosting-tab-note">Los archivos y cambios se guardan automáticamente en Supabase. La ejecución real se habilitará al conectar Pterodactyl.</p>
                </section>}
                {hostingTab==="variables" && <section className="hosting-module hosting-vars-module"><h3>Variables de entorno</h3><p>Administra claves y valores que tu aplicación necesita. Los secretos deben mantenerse privados.</p><textarea className="hosting-env-editor" value={hostingEnv} onChange={e=>setHostingEnv(e.target.value)} spellCheck={false}/><div className="hosting-vars-actions"><button type="button" onClick={()=>setHostingEnv(value=>value.trimEnd()+"\nNUEVA_VARIABLE=")}>＋ Añadir variable</button><button type="button" onClick={()=>setHostingAiReply("Prepara las variables necesarias para "+(hostingType==="bot"?"un bot "+hostingTech:"una web "+hostingTech)+". Indica los nombres y explica cuáles son secretos; no inventes valores.")}>Pedir variables a la IA</button></div><small>Editor local de demostración. Guardar o inyectar variables al proceso se habilitará con el servidor conectado. No pegues secretos reales aquí todavía.</small></section>}
                {hostingTab==="activity" && <section className="hosting-module"><h3>Actividad y logs</h3><div className="hosting-console">{hostingLogs.map((line,i)=><p key={i}>{line}</p>)}</div><small>Historial de actividad guardado en Supabase.</small></section>}
                {hostingTab==="ai" && <section className="hosting-module hosting-ai-module"><div className="hosting-ai-heading"><div><h3>Asistente IA de AION</h3><p>Describe lo que necesitas y prepara cambios para tu proyecto.</p></div><span>AI</span></div><div className="hosting-ai-capabilities"><span>Crear archivos</span><span>Editar código</span><span>Organizar carpetas</span><span>Preparar variables</span></div><div className="hosting-ai-reply">{hostingAiReply || "¡Hola! Puedo ayudarte a planear la estructura de tu bot o web, proponer archivos y preparar variables de entorno. Puedo analizar los archivos actuales y preparar código completo para revisar antes de aplicarlo."}</div><form className="hosting-ai-form" onSubmit={e=>{e.preventDefault();void askHostingAI(hostingAiInput);}}><textarea value={hostingAiInput} onChange={e=>setHostingAiInput(e.target.value)} placeholder="Pide crear un bot, corregir un error o modificar archivos…"/><button type="submit" aria-label="Enviar solicitud IA">↑</button></form><small>Antes de aplicar cambios reales, AION mostrará los archivos que va a crear o modificar para que puedas revisarlos.</small></section>}
                {hostingTab==="settings" && <section className="hosting-module"><h3>Configuración</h3><div className="hosting-settings-row"><span>Nombre</span><strong>{hostingName || "Mi servidor"}</strong></div><div className="hosting-settings-row"><span>Tipo</span><strong>{hostingType==="bot"?"Bot":"Web"}</strong></div><div className="hosting-settings-row"><span>Tecnología</span><strong>{hostingTech}</strong></div><div className="hosting-settings-row"><span>Recursos previstos</span><strong>520 MB RAM · 100% CPU</strong></div><div className="hosting-settings-row"><span>Despliegue</span><strong>Subida de archivos ZIP</strong></div></section>}
              </div>
              <p className="hosting-panel-disclaimer">Archivos, servidor y actividad guardados en Supabase. La consola en vivo y la ejecución del proceso se activarán al conectar Pterodactyl.</p>
            </div>
          ) : !hostingType ? (
            <div className="hosting-grid">
              <button className="hosting-card hosting-choice" type="button" onClick={() => { setHostingType("bot"); setHostingTech("Node.js"); setHostingNotice(""); }}>
                <span className="hosting-card-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01M11 7h6M11 17h6"/></svg></span>
                <span className="hosting-choice-copy"><strong>Hosting de bots</strong><small>Aloja bots de Discord y mantenlos en línea.</small><em>Configurar bot <b>→</b></em></span>
              </button>
              <button className="hosting-card hosting-choice" type="button" onClick={() => { setHostingType("web"); setHostingTech("HTML, CSS y JavaScript"); setHostingNotice(""); }}>
                <span className="hosting-card-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 6.5h.01M6 6.5h.01M12 14h6M12 17h4"/></svg></span>
                <span className="hosting-choice-copy"><strong>Hosting de webs</strong><small>Publica páginas web y aplicaciones.</small><em>Configurar web <b>→</b></em></span>
              </button>
            </div>
          ) : (
            <div className="hosting-form-card">
              <button className="hosting-back" type="button" onClick={() => { setHostingType(null); setHostingNotice(""); }}>← Volver a Hosting</button>
              <div className="hosting-form-title">
                <span className="hosting-kicker">{hostingType === "bot" ? "BOT HOSTING" : "WEB HOSTING"}</span>
                <h2>{hostingType === "bot" ? "Configura tu bot" : "Configura tu web"}</h2>
                <p>{hostingType === "bot" ? "Cuéntanos lo básico sobre tu bot de Discord." : "Indica el nombre y la tecnología de tu proyecto web."}</p>
              </div>
              <form className="hosting-form" onSubmit={(event) => { event.preventDefault(); void createHostingServer(); }}>
                <label htmlFor="hosting-project-name">Nombre del {hostingType === "bot" ? "bot" : "proyecto"}</label>
                <input id="hosting-project-name" value={hostingName} onChange={(event) => { setHostingName(event.target.value); setHostingNotice(""); }} placeholder={hostingType === "bot" ? "Ej. Mi bot de Discord" : "Ej. Mi página web"} maxLength={50} required />
                <label htmlFor="hosting-project-tech">{hostingType === "bot" ? "Lenguaje / entorno" : "Tecnología web"}</label>
                <select id="hosting-project-tech" value={hostingTech} onChange={(event) => { setHostingTech(event.target.value); setHostingNotice(""); }}>
                  {hostingType === "bot" ? (
                    <>
                      <option>JavaScript</option><option>Python</option><option>Node.js</option>
                    </>
                  ) : (
                    <>
                      <option>HTML, CSS y JavaScript</option><option>React</option><option>Next.js</option><option>Otro</option>
                    </>
                  )}
                </select>
                {hostingType === "bot" && <><label htmlFor="hosting-bot-platform">Tipo de bot</label><select id="hosting-bot-platform" defaultValue="Discord"><option>Discord</option></select></>}
                <button className="hosting-submit" type="submit">Preparar configuración <span>→</span></button>
                {hostingNotice && <p className="hosting-notice" role="status">{hostingNotice}</p>}
                <p className="hosting-form-footnote">Plan previsto: 520 MB RAM · 100% CPU · un servidor por cuenta. Despliegue pendiente de Pterodactyl.</p>
              </form>
            </div>
          )}
        </section>
      ) : (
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
                    <ReactMarkdown components={{
                      img({ src, alt }: { src?: string; alt?: string }) {
                        if (!src || !/^https:\/\//i.test(src)) return null;
                        const downloadImage = async () => {
                          try {
                            const response = await fetch(src);
                            if (!response.ok) throw new Error("download");
                            const blob = await response.blob();
                            const objectUrl = URL.createObjectURL(blob);
                            const link = document.createElement("a");
                            link.href = objectUrl;
                            link.download = `aion-imagen-${Date.now()}.png`;
                            document.body.appendChild(link);
                            link.click();
                            link.remove();
                            URL.revokeObjectURL(objectUrl);
                          } catch {
                            window.open(src, "_blank", "noopener,noreferrer");
                          }
                        };
                        return <div className="generated-image-wrap"><button type="button" className="generated-image-open" onClick={() => setOpenedImage(src)} aria-label="Abrir imagen completa"><img src={src} alt={alt || "Imagen generada por AION"} loading="lazy" /></button><button type="button" className="generated-image-download" onClick={downloadImage}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 17v3h16v-3"/></svg>Descargar</button></div>;
                      },
                      a({ href, children }: { href?: string; children?: React.ReactNode }) {
                        const safeHref = safeLinkHref(href);
                        if (!safeHref) return <span className="message-invalid-link">{children}</span>;
                        const external = /^https?:\/\//i.test(safeHref);
                        try { if (/\\.mp4$/i.test(new URL(safeHref, window.location.origin).pathname)) return <video className="generated-video" src={safeHref} controls playsInline preload="metadata" />; } catch { /* Enlace no reproducible. */ }
                        return <a href={safeHref} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer nofollow" : undefined}>{children}</a>;
                      },
                      pre({ children }: { children?: React.ReactNode }) {
                        const child = React.Children.toArray(children)[0];
                        if (React.isValidElement<{ children?: React.ReactNode; className?: string }>(child)) {
                          const language = child.props.className?.replace("language-", "") || "código";
                          return <CodeBlock code={String(child.props.children ?? "").replace(/\n$/, "")} language={language} />;
                        }
                        return <pre>{children}</pre>;
                      },
                    }}>{message.content}</ReactMarkdown>
                    <div className="message-actions" aria-label="Acciones de respuesta">
                      <button type="button" title={speakingIndex === index ? "Detener audio" : "Escuchar"} aria-label={speakingIndex === index ? "Detener audio" : "Escuchar respuesta"} onClick={() => {
                        if (!("speechSynthesis" in window)) return;
                        if (speakingIndex === index) {
                          window.speechSynthesis.cancel();
                          setSpeakingIndex(null);
                          return;
                        }
                        window.speechSynthesis.cancel();
                        const spokenText = cleanTextForSpeech(message.content);
                        if (!spokenText) return;
                        const utterance = new SpeechSynthesisUtterance(spokenText);
                        utterance.lang = "es-CO";
                        utterance.onend = () => setSpeakingIndex(null);
                        utterance.onerror = () => setSpeakingIndex(null);
                        setSpeakingIndex(index);
                        window.speechSynthesis.speak(utterance);
                      }}>
                        {speakingIndex === index
                          ? <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
                          : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M17 9a5 5 0 0 1 0 6M19.5 6.5a9 9 0 0 1 0 11"/></svg>}
                      </button>
                      <button type="button" title="Copiar respuesta" aria-label="Copiar respuesta completa" onClick={async () => {
                        try { await navigator.clipboard.writeText(message.content); } catch { /* Portapapeles no disponible. */ }
                      }}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>
                      </button>
                      <button type="button" title="Me gusta" aria-label="Me gusta" className={messageFeedback[index] === "like" ? "selected" : ""} onClick={() => setMessageFeedback(current => { const next = { ...current }; if (next[index] === "like") delete next[index]; else next[index] = "like"; return next; })}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 1.5 2.5 3.5L13.5 10H19a2 2 0 0 1 2 2l-1.5 7a2 2 0 0 1-2 2H7"/></svg>
                      </button>
                      <button type="button" title="No me gusta" aria-label="No me gusta" className={messageFeedback[index] === "dislike" ? "selected" : ""} onClick={() => setMessageFeedback(current => { const next = { ...current }; if (next[index] === "dislike") delete next[index]; else next[index] = "dislike"; return next; })}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8c2 0 3-1.5 2.5-3.5L13.5 14H19a2 2 0 0 0 2-2l-1.5-7a2 2 0 0 0-2-2H7"/></svg>
                      </button>
                      <button type="button" title="Compartir" aria-label="Compartir respuesta" onClick={async () => {
                        const shareData = { title: "Respuesta de AION", text: message.content };
                        try {
                          if (navigator.share) await navigator.share(shareData);
                          else await navigator.clipboard.writeText(message.content);
                        } catch { /* Compartir cancelado. */ }
                      }}>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.1"/></svg>
                      </button>
                    </div>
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
      )}

      {historyError && <div className="sidebar-empty" role="alert" style={{ maxWidth: 720, margin: "0 auto 10px", color: "#ff8b8b" }}>{historyError}</div>}
      {!hostingOpen && <form className="composer" onSubmit={sendMessage}>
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
              <button type="button" role="menuitem" onClick={() => { setGenerationMode("video"); setAttachMenuOpen(false); }}>
                <span className="attach-menu-icon"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg></span><span>Generar vídeo</span>
              </button>
            </div>
          )}
        </div>
        <div className="composer-main">
          {generationMode && <div className="generation-mode"><span>{generationMode === "image" ? "Generar imagen" : "Generar vídeo"}</span><button type="button" onClick={() => setGenerationMode(null)} aria-label="Cancelar generación">×</button></div>}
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
            placeholder={generationMode ? (generationMode === "image" ? "Describe la imagen que quieres crear..." : "Describe el vídeo que quieres crear...") : "Escribe un mensaje..."}
            aria-label="Escribe un mensaje"
            rows={1}
          />
        </div>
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
      </form>}
      {!hostingOpen && <p className="disclaimer">AION puede cometer errores. Comprueba la información importante.</p>}
      {openedImage && <div className="image-lightbox" role="dialog" aria-modal="true" aria-label="Imagen ampliada" onClick={() => setOpenedImage(null)}><button type="button" className="image-lightbox-close" onClick={() => setOpenedImage(null)} aria-label="Cerrar imagen">×</button><img src={openedImage} alt="Imagen ampliada" onClick={(event) => event.stopPropagation()} /></div>}
    </main>
  );
}
