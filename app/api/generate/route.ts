import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { InferenceClient } from "@huggingface/inference";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const hfToken = process.env.HF_TOKEN;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!hfToken) {
      return NextResponse.json({ error: "Falta configurar HF_TOKEN en Vercel." }, { status: 500 });
    }
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ error: "Supabase no está configurado." }, { status: 500 });
    }

    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const type = body.type === "video" ? "video" : body.type === "image" ? "image" : null;

    if (!type || !prompt) {
      return NextResponse.json({ error: "Escribe una descripción y selecciona imagen o vídeo." }, { status: 400 });
    }
    if (prompt.length > 1200) {
      return NextResponse.json({ error: "La descripción no puede superar 1200 caracteres." }, { status: 400 });
    }

    const cookieStore = cookies();
    const supabase = createServerClient(supabaseUrl, supabaseKey, {
      cookies: {
        get(name: string) { return cookieStore.get(name)?.value; },
        set(name: string, value: string, options: Record<string, unknown>) {
          cookieStore.set({ name, value, ...(options as object) });
        },
        remove(name: string, options: Record<string, unknown>) {
          cookieStore.set({ name, value: "", ...(options as object) });
        },
      },
    });

    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData.user;
    if (authError || !user) {
      return NextResponse.json({ error: "Inicia sesión para generar contenido." }, { status: 401 });
    }

    const { data: quota, error: quotaError } = await supabase.rpc("aion_consume_generation", {
      p_generation_type: type,
    });
    if (quotaError) {
      console.error("Error de límite AION:", quotaError.message);
      return NextResponse.json({ error: "No se pudo comprobar tu límite de generación. Inténtalo de nuevo." }, { status: 500 });
    }
    if (!quota?.allowed) {
      const unit = type === "image" ? "imágenes" : "vídeos";
      return NextResponse.json({
        error: `Has alcanzado el límite de ${quota.limit} ${unit} cada 24 horas. Vuelve a intentarlo cuando se libere un espacio.`,
        quota,
      }, { status: 429 });
    }

    const client = new InferenceClient(hfToken);
    const output = type === "image"
      ? await client.textToImage({
          provider: "auto",
          model: "black-forest-labs/FLUX.1-dev",
          inputs: prompt,
        })
      : await client.textToVideo({
          provider: "auto",
          model: "Wan-AI/Wan2.2-TI2V-5B",
          inputs: prompt,
        });

    let mediaBlob: Blob;
    if (output instanceof Blob) {
      mediaBlob = output;
    } else if (output.startsWith("http://") || output.startsWith("https://") || output.startsWith("data:")) {
      const mediaResponse = await fetch(output);
      if (!mediaResponse.ok) {
        throw new Error(`No se pudo descargar el archivo generado (HTTP ${mediaResponse.status}).`);
      }
      mediaBlob = await mediaResponse.blob();
    } else {
      mediaBlob = new Blob([Buffer.from(output, "base64")], {
        type: type === "image" ? "image/png" : "video/mp4",
      });
    }

    const contentType = mediaBlob.type || (type === "image" ? "image/png" : "video/mp4");
    const extension = type === "video" ? "mp4" : contentType.includes("jpeg") ? "jpg" : "png";
    const path = `${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("aion-generations")
      .upload(path, Buffer.from(await mediaBlob.arrayBuffer()), {
        contentType,
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      console.error("Error guardando generación:", uploadError.message);
      return NextResponse.json({ error: "Se generó el archivo, pero no se pudo guardar en tu biblioteca." }, { status: 500 });
    }

    const { data: signed, error: signedError } = await supabase.storage
      .from("aion-generations")
      .createSignedUrl(path, 60 * 60 * 24 * 7);

    if (signedError || !signed?.signedUrl) {
      console.error("Error creando enlace de generación:", signedError?.message);
      return NextResponse.json({ error: "El archivo se guardó, pero no se pudo crear el enlace para verlo." }, { status: 500 });
    }

    return NextResponse.json({
      url: signed.signedUrl,
      type,
      contentType,
      remaining: quota.remaining,
      limit: quota.limit,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Error desconocido";
    console.error("Error de generación AION:", detail);
    const status = /rate limit|too many requests|429/i.test(detail) ? 429 : 502;
    return NextResponse.json({
      error: status === 429
        ? "Hugging Face está ocupado. Espera un momento e inténtalo de nuevo."
        : "No se pudo completar la generación. Comprueba los créditos y el acceso de Hugging Face e inténtalo de nuevo.",
    }, { status });
  }
}
