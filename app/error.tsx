"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("AION client error:", error);
  }, [error]);

  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        padding: 24,
        background: "#000",
        color: "#f5f5f5",
        fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        textAlign: "center",
      }}
    >
      <img src="/aion-logo.svg" alt="AION" width="58" height="58" />
      <h1 style={{ margin: 0, fontSize: 25, fontWeight: 600 }}>AION tuvo un problema</h1>
      <p style={{ maxWidth: 360, margin: 0, color: "#999", lineHeight: 1.6 }}>
        Ocurrió un error al mostrar esta pantalla. Puedes intentar cargarla de nuevo.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        style={{
          marginTop: 8,
          padding: "12px 20px",
          border: 0,
          borderRadius: 10,
          background: "#fff",
          color: "#000",
          fontSize: 14,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        Volver a intentar
      </button>
      {error.digest ? (
        <small style={{ color: "#666" }}>Código: {error.digest}</small>
      ) : null}
    </main>
  );
}
