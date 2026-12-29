import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!accountId || !apiToken) {
      return NextResponse.json({ error: "Falta configurar CLOUDFLARE_ACCOUNT_ID o CLOUDFLARE_API_TOKEN en Vercel." }, { status: 500 });
    }
    if (!supabaseUrl || !supabaseKey) {
      return NextResponse.json({ error: "Supabase no está configurado." }, { status: 500 });
    }

    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (body.type !== "image" || !prompt) {
      return NextResponse.json({ error: "AION solo permite generar imágenes. Escribe una descripción." }, { status: 400 });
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
      return NextResponse.json({ error: "Inicia sesión para generar imágenes." }, { status: 401 });
    }

    const { data: quota, error: quotaError } = await supabase.rpc("aion_consume_generation", {
      p_generation_type: "image",
    });
    if (quotaError) {
      console.error("Error de límite AION:", quotaError.message);
      return NextResponse.json({ error: "No se pudo comprobar tu límite de generación. Inténtalo de nuevo." }, { status: 500 });
    }
    const dailyImageLimit = 5;
    const usedToday = Number(quota?.limit) - Number(quota?.remaining);
    if (!quota?.allowed || !Number.isFinite(usedToday) || usedToday > dailyImageLimit) {
      return NextResponse.json({
        error: `Has alcanzado el límite de ${dailyImageLimit} imágenes cada 24 horas. Vuelve a intentarlo cuando se libere un espacio.`,
        quota: { ...quota, limit: dailyImageLimit, remaining: Math.max(0, dailyImageLimit - Math.max(0, usedToday)) },
      }, { status: 429 });
    }

    const generationResponse = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt }),
        signal: AbortSignal.timeout(55000),
      }
    );

    if (!generationResponse.ok) {
      const providerError = await generationResponse.text();
      console.error("Error Cloudflare Workers AI:", generationResponse.status, providerError.slice(0, 500));
      const message = generationResponse.status === 401 || generationResponse.status === 403
        ? "Cloudflare rechazó el token. Revisa que tenga permiso para Workers AI."
        : generationResponse.status === 429
          ? "Se alcanzó el límite gratuito de Cloudflare Workers AI. Inténtalo más tarde."
          : generationResponse.status === 400
            ? "Cloudflare no pudo procesar esa descripción. Prueba con otra."
            : "Cloudflare no pudo completar la generación. Inténtalo más tarde.";
      return NextResponse.json({ error: message }, { status: generationResponse.status === 429 ? 429 : 502 });
    }

    const result = await generationResponse.json() as {
      result?: { image?: string };
      success?: boolean;
      errors?: Array<{ message?: string }>;
    };
    const imageBase64 = result.result?.image;
    if (!result.success || !imageBase64) {
      console.error("Respuesta inesperada de Workers AI:", JSON.stringify(result.errors ?? []).slice(0, 500));
      return NextResponse.json({ error: "Cloudflare no devolvió una imagen. Inténtalo de nuevo." }, { status: 502 });
    }

    const imageBuffer = Buffer.from(imageBase64, "base64");
    const path = `${user.id}/${crypto.randomUUID()}.png`;
    const { error: uploadError } = await supabase.storage
      .from("aion-generations")
      .upload(path, imageBuffer, {
        contentType: "image/png",
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      console.error("Error guardando generación:", uploadError.message);
      return NextResponse.json({ error: "Se generó la imagen, pero no se pudo guardar en tu biblioteca." }, { status: 500 });
    }

    const { data: signed, error: signedError } = await supabase.storage
      .from("aion-generations")
      .createSignedUrl(path, 60 * 60 * 24 * 7);

    if (signedError || !signed?.signedUrl) {
      console.error("Error creando enlace de generación:", signedError?.message);
      return NextResponse.json({ error: "La imagen se guardó, pero no se pudo crear el enlace para verla." }, { status: 500 });
    }

    return NextResponse.json({
      url: signed.signedUrl,
      type: "image",
      contentType: "image/png",
      remaining: quota.remaining,
      limit: quota.limit,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Error desconocido";
    console.error("Error de generación AION:", detail.slice(0, 500));
    const isTimeout = /timeout|timed out|aborted/i.test(detail);
    return NextResponse.json({
      error: isTimeout
        ? "La generación tardó demasiado. Inténtalo de nuevo."
        : "No se pudo completar la generación de imagen. Inténtalo más tarde.",
    }, { status: isTimeout ? 504 : 502 });
  }
}
