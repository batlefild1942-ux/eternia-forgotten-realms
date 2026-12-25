import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/jersey-10/latin.css";
import "@fontsource-variable/space-grotesk";
import "@fontsource/cinzel/latin-600.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/marcellus/latin.css";
import "./globals.css";
import "./eternia.css";

export const metadata: Metadata = {
  title: "Eternia — Forgotten Realms",
  description: "RPG de ação em um mundo contínuo. Escolha entre seis classes e explore Eternia em uma jornada solo ou cooperativa online.",
  icons: { icon: "/eternia/star.svg" },
};
export const viewport: Viewport = { themeColor: "#081831", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
