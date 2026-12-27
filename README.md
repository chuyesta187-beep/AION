# AION

Primera versión: chat web minimalista en blanco y negro con Groq.

## Requisitos
- Node.js 18+
- Una API key de Groq

## Variables de entorno
Copia `.env.example` a `.env.local` y configura `GROQ_API_KEY`, `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
Opcionalmente configura `GROQ_MODEL`.

## Acceso con Google (Supabase)
1. En Supabase, crea o abre el proyecto de AION y copia Project URL y la clave publicable/anon (nunca la service_role).
2. En Authentication → Providers → Google, activa Google y agrega el OAuth Client ID y Client Secret creados en Google Cloud.
3. En Google Cloud, agrega como URI de redirección autorizada la URL de callback que muestra Supabase: `https://<project-ref>.supabase.co/auth/v1/callback`.
4. En Supabase → Authentication → URL Configuration, configura el Site URL con el dominio de AION y agrega como Redirect URL `https://<dominio-de-aion>/auth/callback` (y `http://localhost:3000/auth/callback` para desarrollo).
5. En Vercel → Project Settings → Environment Variables, agrega `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` para Production, Preview y Development; después vuelve a desplegar.

Supabase Auth crea y conserva el usuario en `auth.users` al completar el primer inicio con Google. La sesión se mantiene mediante cookies seguras.

## Desarrollo
```bash
npm install
npm run dev
```

## Vercel
Importa este repositorio en Vercel y agrega `GROQ_API_KEY` en Project Settings → Environment Variables. Después despliega.
