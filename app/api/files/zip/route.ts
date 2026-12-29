import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import JSZip from "jszip";

export const runtime = "nodejs";
export const maxDuration = 60;

function client() {
  const store = cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      get(name: string) { return store.get(name)?.value; },
      set(name: string, value: string, options: Record<string, unknown>) { store.set({ name, value, ...(options as object) }); },
      remove(name: string, options: Record<string, unknown>) { store.set({ name, value: "", ...(options as object) }); },
    },
  });
}

export async function POST(request: Request) {
  try {
    const supabase = client();
    const { data: auth, error: authError } = await supabase.auth.getUser();
    if (authError || !auth.user) return NextResponse.json({ error: "Inicia sesión para crear archivos." }, { status: 401 });
    const storageLimit = 262144000;
    const { data: existingFiles, error: storageError } = await supabase
      .from("aion_user_files")
      .select("size_bytes")
      .eq("user_id", auth.user.id);
    if (storageError) return NextResponse.json({ error: "No se pudo comprobar tu espacio personal." }, { status: 500 });
    const storageUsed = (existingFiles || []).reduce((sum, file) => sum + Number(file.size_bytes || 0), 0);
    if (storageUsed >= storageLimit) {
      return NextResponse.json({ error: "Tu espacio de 250 MB está lleno. Elimina archivos en «Mi espacio» antes de generar otro ZIP.", storageFull: true, used: storageUsed, limit: storageLimit }, { status: 507 });
    }
    if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: "La generación de archivos necesita GROQ_API_KEY." }, { status: 503 });
    const body = await request.json();
    const rawDescription = typeof body.description === "string" ? body.description.trim() : "";
    const description = /^(?:dame|regálame|regalame|quiero|necesito|hazme|pásame|pasame)\s+(?:un\s+)?(?:archivo\s+)?(?:\.zip|zip)(?:\s+por\s+favor)?[.! ]*$/i.test(rawDescription)
      ? "Crea un proyecto web sencillo, completo y funcional desde cero. Incluye index.html, styles.css, script.js y README.txt. Diseña una página de presentación moderna con navegación, una sección principal, tarjetas informativas y un botón interactivo. No hagas preguntas; elige un tema creativo por tu cuenta."
      : rawDescription;
    if (!description || description.length > 5000) return NextResponse.json({ error: "Describe qué archivos debe incluir el ZIP (máximo 5000 caracteres)." }, { status: 400 });

    const systemPrompt = "You generate project files. Return ONLY one valid JSON object. Required schema: {\\"files\\":[{\\"path\\":\\"index.html\\",\\"content\\":\\"complete file text\\"}]}. The files array must contain 3 to 8 complete, useful text files. Escape all JSON string characters correctly, including newlines as \\n and quotes as \\". Do not use Markdown fences. Use safe relative paths only; never use .. or absolute paths. Maximum 20 files and 1.5 MB total text. Do not include explanations.";
    const configuredModel = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
    const models = [configuredModel, "llama-3.3-70b-versatile"].filter((model, index, all) => all.indexOf(model) === index);
    let raw = "";
    let generationError = "";
    for (const model of models) {
      try {
        const ai = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 6000,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: description }
            ]
          }),
          signal: AbortSignal.timeout(24000),
        });
        const data = await ai.json().catch(() => ({}));
        if (!ai.ok) {
          generationError = data.error?.message || `Groq HTTP ${ai.status}`;
          console.error("AION ZIP model error:", model, generationError);
          continue;
        }
        raw = typeof data.choices?.[0]?.message?.content === "string" ? data.choices[0].message.content : "";
        if (raw.trim()) break;
        generationError = "El modelo devolvió una respuesta vacía.";
      } catch (error) {
        generationError = error instanceof Error ? error.message : "Error de generación";
        console.error("AION ZIP generation attempt failed:", model, generationError);
      }
    }
    if (!raw.trim()) return NextResponse.json({ error: "No se pudieron generar los archivos en este momento. Inténtalo otra vez." }, { status: 502 });
    let parsed: any;
    try {
      const cleaned = raw.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
      parsed = JSON.parse(cleaned);
    } catch {
      console.error("AION ZIP invalid JSON response:", raw.slice(0, 1200));
      return NextResponse.json({ error: "El generador devolvió archivos en un formato inválido. Inténtalo otra vez." }, { status: 502 });
    }
    if (!Array.isArray(parsed.files) || parsed.files.length < 1 || parsed.files.length > 20) return NextResponse.json({ error: "La IA no devolvió una lista válida de archivos." }, { status: 502 });

    const zip = new JSZip();
    let total = 0;
    for (const file of parsed.files) {
      if (typeof file.path !== "string" || typeof file.content !== "string") continue;
      const path = file.path.replace(/\\/g, "/");
      if (!path || path.startsWith("/") || path.split("/").some((part: string) => !part || part === "." || part === "..") || path.length > 180) continue;
      total += Buffer.byteLength(file.content, "utf8");
      if (total > 1500000) return NextResponse.json({ error: "El proyecto generado supera el tamaño permitido." }, { status: 413 });
      zip.file(path, file.content);
    }
    if (!Object.keys(zip.files).length) return NextResponse.json({ error: "No se pudieron validar los archivos generados." }, { status: 502 });
    const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
    const path = `${auth.user.id}/${crypto.randomUUID()}.zip`;
    const { error: uploadError } = await supabase.storage.from("aion-user-files").upload(path, buffer, { contentType: "application/zip", upsert: false });
    if (uploadError) return NextResponse.json({ error: uploadError.message.includes("AION_STORAGE_LIMIT") ? "Tu espacio de 250 MB está lleno." : "No se pudo guardar el ZIP en tu espacio personal." }, { status: 507 });
    const { error: recordError } = await supabase.from("aion_user_files").insert({ user_id: auth.user.id, storage_path: path, file_name: "aion-proyecto.zip", mime_type: "application/zip", size_bytes: buffer.length });
    if (recordError) {
      await supabase.storage.from("aion-user-files").remove([path]);
      return NextResponse.json({ error: recordError.message.includes("AION_STORAGE_LIMIT") ? "Tu espacio de 250 MB está lleno." : "No se pudo registrar el ZIP en tu espacio." }, { status: 507 });
    }
    const { data: signed, error: signedError } = await supabase.storage.from("aion-user-files").createSignedUrl(path, 60 * 60 * 24, { download: "aion-proyecto.zip" });
    if (signedError || !signed?.signedUrl) return NextResponse.json({ error: "El ZIP se guardó, pero no se pudo crear el enlace de descarga." }, { status: 500 });
    const { data: rows } = await supabase.from("aion_user_files").select("size_bytes").eq("user_id", auth.user.id);
    const used = (rows || []).reduce((sum, row) => sum + Number(row.size_bytes || 0), 0);
    return NextResponse.json({ url: signed.signedUrl, name: "aion-proyecto.zip", files: Object.keys(zip.files).length, size: buffer.length, used, limit: 262144000 });
  } catch (error) {
    console.error("AION ZIP error:", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ error: "No se pudo crear el ZIP. Inténtalo de nuevo." }, { status: 500 });
  }
}
