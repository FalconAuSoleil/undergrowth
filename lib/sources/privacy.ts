import { createHmac, randomBytes } from "node:crypto";

/**
 * Private people are never named. The key lives for one process only and is never stored,
 * so a hash cannot be matched back to a handle, not even by us.
 */
const KEY = randomBytes(32);

export const pseudonym = (platform: string, id: string): string =>
  `${platform} · ${createHmac("sha256", KEY).update(`${platform}:${id}`).digest("hex").slice(0, 6)}`;

/** Removes what names someone inside a text: @handles, e-mail addresses, and links to a personal page. */
export const maskHandles = (text: string): string =>
  text
    .replace(/[\w.+-]+@[\w-]+\.[a-z]{2,}(?![\w@])/gi, (m, at: number) => (text[at - 1] === "@" ? m : "…@…"))
    .replace(/(^|[^\w])@[\w-]+(?:\.[\w-]+)*(@[\w.-]+)?/g, "$1@…")
    .replace(/\b[\w-]+\.(bsky\.social|substack\.com|wordpress\.com|blogspot\.com)\b\S*/gi, "….$1")
    .replace(/\b(bsky\.app\/profile|facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|linkedin\.com\/in|patreon\.com|ko-fi\.com|gofundme\.com)\/\S+/gi, "$1/…");
