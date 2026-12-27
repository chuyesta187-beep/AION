# AION

Primera versión: chat web minimalista en blanco y negro con Groq.

## Requisitos
- Node.js 18+
- Una API key de Groq

## Variables de entorno
Copia `.env.example` a `.env.local` y configura `GROQ_API_KEY`.
Opcionalmente configura `GROQ_MODEL`.

## Desarrollo
```bash
npm install
npm run dev
```

## Vercel
Importa este repositorio en Vercel y agrega `GROQ_API_KEY` en Project Settings → Environment Variables. Después despliega.
