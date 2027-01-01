import { createHmac, randomBytes } from "node:crypto";

/**
 * Private people are never named. The key lives for one process only and is never stored,
 * so a hash cannot be matched back to a handle, not even by us.
 */
const KEY = randomBytes(32);

const code = (id: string) => createHmac("sha256", KEY).update(id).digest("hex");

/** How many followers make an account public. Below, it is a person, and a person gets a code. */
export const PUBLIC_FROM = 100_000;

/** The same handle on two networks is taken for the same person. */
export const samePerson = (handle: string): string => code(handle.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")).slice(0, 16);

export const pseudonym = (network: string, handle: string): string => `${network}, account ${code(handle).slice(0, 5)}`;

/** Two digits are enough to see how far a post went, and not enough to look it up. */
export const roundly = (v: number | null): number | null => (v === null || v < 100 ? v : Number(v.toPrecision(2)));

/** Removes what names someone inside a text: @handles, e-mail addresses, and links to a personal page. */
export const maskHandles = (text: string): string =>
  text
    .replace(/[\w.+-]+@[\w-]+\.[a-z]{2,}(?![\w@])/gi, (m, at: number) => (text[at - 1] === "@" ? m : "…@…"))
    .replace(/(^|[^\w])@[\w-]+(?:\.[\w-]+)*(@[\w.-]+)?/g, "$1@…")
    .replace(/\b[\w-]+\.(bsky\.social|substack\.com|wordpress\.com|blogspot\.com)\b\S*/gi, "….$1")
    .replace(/\b(bsky\.app\/profile|facebook\.com|instagram\.com|x\.com|twitter\.com|tiktok\.com|linkedin\.com\/in|patreon\.com|ko-fi\.com|gofundme\.com)\/\S+/gi, "$1/…");
