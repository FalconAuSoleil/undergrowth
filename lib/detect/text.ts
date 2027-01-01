/** Text comparison. Everything here is deterministic: no model decides that two posts are the same. */

/** Letters that look the same in two alphabets: "pоlice" with a Cyrillic "о" is a different word for a search engine. */
const TWINS: Record<string, string> = { а: "a", е: "e", о: "o", р: "p", с: "c", х: "x", у: "y", і: "i", ј: "j", ѕ: "s", ο: "o", α: "a", ι: "i", ν: "v", ρ: "p" };
const MIXED = /(?=\p{L}*\p{Script=Latin})(?=\p{L}*[\p{Script=Cyrillic}\p{Script=Greek}])\p{L}{3,}/gu;
const unmask = (text: string) => text.replace(MIXED, (w) => [...w].map((c) => TWINS[c] ?? c).join(""));
/** True when a word mixes two alphabets. Nobody types that by accident. Bold or fancy letters do not count: many people like them. */
export const disguised = (text: string): boolean => (text.toLowerCase().match(MIXED) ?? []).some((w) => [...w].some((c) => TWINS[c]));

/** NFKC folds "𝗠𝗮𝗻𝗶𝗳" into "manif": styled letters are a common way to dodge keyword search. */
export function words(text: string): string[] {
  return unmask(text.normalize("NFKC").toLowerCase())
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
export function overlaps(items: { author: string; text: string }[], minWords = 8, minContainment = 0.8, minJaccard = 0.45): Overlap[] {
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
    if (containment >= minContainment && jaccard >= minJaccard) out.push({ a, b, containment, jaccard });
  }
  return out;
}

/** Tags that say nothing about the subject. Everybody adds them to be seen. */
const EVERYWHERE = /^(fyp\w*|foryou\w*|fy|pourtoi\w*|parati\w*|viral\w*|trend\w*|explore\w*|reels?\w*|tiktok\w*|insta\w*|video\w*|shorts?|news|actu\w*|info\w*|follow\w*|like\w*|edit|capcut|greenscreen|duet|stitch)$/;

/**
 * The row of hashtags of each post, when it is a real signature.
 * Two people can choose the same tag. They do not choose the same four, in the same order, when almost nobody else uses them.
 */
export function rows(texts: string[], searched: string[] = []): (string | null)[] {
  // With only a few posts, every tag looks rare.
  if (texts.length < 25) return texts.map(() => null);
  const skip = new Set(searched.map((h) => h.toLowerCase()));
  const tags = texts.map((t) => [...new Set((t.normalize("NFKC").toLowerCase().match(/#[\p{L}\p{N}_]+/gu) ?? []).map((h) => h.slice(1)))].filter((h) => !EVERYWHERE.test(h) && !skip.has(h)));
  const tally = (l: string[]) => { const m = new Map<string, number>(); for (const x of l) m.set(x, (m.get(x) ?? 0) + 1); return m; };
  const tag = tally(tags.flat());
  const row = tally(tags.map((l) => l.join(" ")));
  return tags.map((l) => { const key = l.join(" "); return l.filter((h) => tag.get(h)! <= 2 * row.get(key)!).length >= 4 ? key : null; });
}
