/** Text comparison. Everything here is deterministic: no model decides that two posts are the same. */

/** NFKC folds "𝗠𝗮𝗻𝗶𝗳" into "manif": styled letters are a common way to dodge keyword search. */
export function words(text: string): string[] {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/https?:\/\/\S+|\b[\w-]+\.(com|fr|org|net|ru|info)\/\S*/g, " ")
    .replace(/[@#][\p{L}\p{N}_.…-]+/gu, " ")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
}

const K = 3;

export function shingles(w: string[]): Set<string> {
  const s = new Set<string>();
  for (let i = 0; i + K <= w.length; i++) s.add(w.slice(i, i + K).join(" "));
  return s;
}

export interface Overlap {
  a: number;
  b: number;
  /** Shared part of the shorter text, 0 to 1. */
  containment: number;
  /** Shared part of both texts together, 0 to 1. */
  jaccard: number;
}

/**
 * Finds every pair of texts that share most of their wording, through an inverted index.
 * Signatures such as "Subscribe to our channel…" are learnt per author and removed first,
 * otherwise a channel would look like a copy of itself.
 */
export function overlaps(items: { author: string; text: string }[], minWords = 8, minContainment = 0.8): Overlap[] {
  const sets = items.map((i) => shingles(words(i.text)));

  const byAuthor = new Map<string, Map<string, number>>();
  const postsOf = new Map<string, number>();
  items.forEach((it, i) => {
    postsOf.set(it.author, (postsOf.get(it.author) ?? 0) + 1);
    const m = byAuthor.get(it.author) ?? byAuthor.set(it.author, new Map()).get(it.author)!;
    for (const s of sets[i]) m.set(s, (m.get(s) ?? 0) + 1);
  });
  items.forEach((it, i) => {
    const n = postsOf.get(it.author)!;
    if (n < 4) return;
    const m = byAuthor.get(it.author)!;
    for (const s of sets[i]) if (m.get(s)! >= Math.max(4, n * 0.3)) sets[i].delete(s);
  });

  const index = new Map<string, number[]>();
  sets.forEach((set, i) => {
    if (set.size < minWords - K + 1) return;
    for (const s of set) (index.get(s) ?? index.set(s, []).get(s)!).push(i);
  });

  const common = new Map<number, number>();
  const n = items.length;
  for (const ids of index.values()) {
    if (ids.length > 200) continue;
    for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
      const key = ids[x] * n + ids[y];
      common.set(key, (common.get(key) ?? 0) + 1);
    }
  }

  const out: Overlap[] = [];
  for (const [key, c] of common) {
    const a = Math.floor(key / n);
    const b = key % n;
    const small = Math.min(sets[a].size, sets[b].size);
    const containment = c / small;
    const jaccard = c / (sets[a].size + sets[b].size - c);
    // A short line quoted inside a long article is a quotation, not a copy.
    if (containment >= minContainment && jaccard >= 0.45) out.push({ a, b, containment, jaccard });
  }
  return out;
}

/** "manifest" matches "manifestants": keywords are word beginnings, accents and case aside. */
export function matcher(keywords: string[]): (text: string) => boolean {
  const keys = keywords.map((k) => words(k).join(" ")).filter((k) => k.length >= 3);
  return (text) => {
    const t = ` ${words(text).join(" ")}`;
    return keys.some((k) => t.includes(` ${k}`));
  };
}

/** How many different keywords a text contains. Used to pick the example that is most about the story, never to accuse. */
export function relevance(keywords: string[]): (text: string) => number {
  const each = keywords.map((k) => matcher([k]));
  return (text) => each.reduce((n, m) => n + (m(text) ? 1 : 0), 0);
}
