import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

const face = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], axes: ["opsz", "wdth"], variable: "--face", display: "swap" });

export const metadata: Metadata = {
  title: "Undergrowth: is this outrage real, or was it planted?",
  description: "Type a story. Every public post about it grows as grass in 3D. Real grass has roots. Astroturf has wires.",
};
export const viewport: Viewport = { themeColor: "#d9b48c", width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={face.variable}>
      <body>{children}</body>
    </html>
  );
}
