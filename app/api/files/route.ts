import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const runtime = "nodejs";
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
export async function GET() {
  const supabase = client();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const { data: files, error } = await supabase.from("aion_user_files").select("id,file_name,mime_type,size_bytes,storage_path,created_at").eq("user_id", auth.user.id).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "No se pudo cargar tu espacio." }, { status: 500 });
  const rows = await Promise.all((files || []).map(async (file) => {
    const { data } = await supabase.storage.from("aion-user-files").createSignedUrl(file.storage_path, 60 * 60);
    return { ...file, url: data?.signedUrl || null };
  }));
  const used = rows.reduce((sum, file) => sum + Number(file.size_bytes), 0);
  return NextResponse.json({ files: rows, used, limit: 262144000 });
}
export async function POST(request: Request) {
  const supabase = client();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size < 1 || file.size > 262144000) return NextResponse.json({ error: "Archivo vacío o mayor de 250 MB." }, { status: 400 });
  const path = `${auth.user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0,100)}`;
  const { error: uploadError } = await supabase.storage.from("aion-user-files").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
  if (uploadError) return NextResponse.json({ error: "No se pudo subir el archivo." }, { status: 500 });
  const { error } = await supabase.from("aion_user_files").insert({ user_id: auth.user.id, storage_path: path, file_name: file.name.slice(0,180), mime_type: file.type || "application/octet-stream", size_bytes: file.size });
  if (error) {
    await supabase.storage.from("aion-user-files").remove([path]);
    return NextResponse.json({ error: error.message.includes("AION_STORAGE_LIMIT") ? "Tu espacio de 250 MB está lleno." : "No se pudo guardar el archivo." }, { status: 507 });
  }
  return NextResponse.json({ success: true });
}
export async function DELETE(request: Request) {
  const supabase = client();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const { id } = await request.json();
  const { data: file } = await supabase.from("aion_user_files").select("id,storage_path").eq("id", id).eq("user_id", auth.user.id).single();
  if (!file) return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  const { error: removeError } = await supabase.storage.from("aion-user-files").remove([file.storage_path]);
  if (removeError) return NextResponse.json({ error: "No se pudo eliminar el archivo." }, { status: 500 });
  await supabase.from("aion_user_files").delete().eq("id", id).eq("user_id", auth.user.id);
  return NextResponse.json({ success: true });
}
