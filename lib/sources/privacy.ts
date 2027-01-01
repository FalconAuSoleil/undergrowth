import { createHmac, randomBytes } from "node:crypto";

/**
 * Private people are never named. The key lives for one process only and is never stored,
 * so a hash cannot be matched back to a handle, not even by us.
 */
const KEY = randomBytes(32);

export const pseudonym = (platform: string, id: string): string =>
  `${platform} · ${createHmac("sha256", KEY).update(`${platform}:${id}`).digest("hex").slice(0, 6)}`;

/** Removes @handles from what we display: a quoted handle names someone just as well. */
export const maskHandles = (text: string): string =>
  text.replace(/(^|[^\w/.])@[\w.-]+(@[\w.-]+)?/g, "$1@…");
