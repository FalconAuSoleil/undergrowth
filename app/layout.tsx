import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import "./globals.css";

const face = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], axes: ["opsz", "wdth"], variable: "--face", display: "swap" });

export const metadata: Metadata = {
  title: "Undergrowth: who is really talking about this?",
  description: "Type a news story. See which public posts are separate and which are connected, as plants on a 3D island.",
};
export const viewport: Viewport = { themeColor: "#cfe3ea", width: "device-width", initialScale: 1 };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={face.variable}>
      <body>{children}</body>
    </html>
  );
}
