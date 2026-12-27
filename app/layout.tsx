import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AION",
  description: "AION — una nueva inteligencia.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}