import type { Platform } from "./types";

export const NAME: Record<Platform, string> = { tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", press: "News" };

/** 1,234 stays exact. 48,213,004 becomes "48 million": nobody reads eight digits. */
export function big(v: number): string {
  if (v >= 1e9) return `${short(v / 1e9)} billion`;
  if (v >= 1e6) return `${short(v / 1e6)} million`;
  if (v >= 1e4) return `${Math.round(v / 1e3).toLocaleString("en-US")},000`;
  return v.toLocaleString("en-US");
}
/** For small labels: 31M, 420K. */
export function tiny(v: number): string {
  if (v >= 1e9) return `${short(v / 1e9)}B`;
  if (v >= 1e6) return `${short(v / 1e6)}M`;
  if (v >= 1e3) return `${short(v / 1e3)}K`;
  return String(v);
}
const short = (v: number) => (v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));

export const total = (v: (number | null)[]): number | null => {
  const known = v.filter((x): x is number => x !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};

export const list = (v: string[]): string => (v.length < 2 ? v.join("") : `${v.slice(0, -1).join(", ")} and ${v.at(-1)}`);
