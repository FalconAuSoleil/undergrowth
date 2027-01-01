import type { Post } from "../types";
import { get, linksIn, canonical, pool } from "./http";
import { maskHandles, pseudonym } from "./privacy";

interface BskyPost {
  uri: string;
  author: { did: string; createdAt?: string; labels?: { val: string }[] };
  record: { text?: string; createdAt: string; langs?: string[]; facets?: { features?: { uri?: string }[] }[] };
  embed?: { external?: { uri?: string } };
  indexedAt: string;
  likeCount?: number;
  repostCount?: number;
  quoteCount?: number;
}

const iso = (t: number) => new Date(t).toISOString();

/**
 * Search is newest-first and capped, so one query over a month would only return its last hours.
 * The window is cut into slices and each slice is read on its own: the field keeps its real shape in time.
 */
export async function bluesky(queries: { lang: string; q: string }[], from: number, to: number, budget: number): Promise<Post[]> {
  const slices = Math.max(4, Math.min(14, Math.ceil((to - from) / 43_200_000)));
  const step = (to - from) / slices;
  const jobs = queries.flatMap((q) => Array.from({ length: slices }, (_, i) => ({ ...q, a: from + i * step, b: from + (i + 1) * step })));
  const per = Math.max(10, Math.min(100, Math.ceil((budget * 1.6) / jobs.length)));

  const pages = await pool(jobs, 8, async (j) => {
    const p = new URLSearchParams({ q: j.q, limit: String(per), sort: "latest", since: iso(j.a), until: iso(j.b) });
    if (j.lang.length === 2) p.set("lang", j.lang);
    const res = await get(`https://api.bsky.app/xrpc/app.bsky.feed.searchPosts?${p}`);
    return ((await res.json()) as { posts: BskyPost[] }).posts;
  });
  if (pages.every((p) => p === null)) throw new Error("Bluesky did not answer");

  const seen = new Set<string>();
  const out: Post[] = [];
  for (const b of pages.flatMap((p) => p ?? [])) {
    if (seen.has(b.uri)) continue;
    seen.add(b.uri);
    const text = b.record.text ?? "";
    // createdAt is written by the client and can be forged; indexedAt is stamped by the network.
    const t = Math.min(Date.parse(b.record.createdAt) || Infinity, Date.parse(b.indexedAt));
    if (!(t >= from && t <= to) || text.trim().length < 12) continue;
    const facetLinks = (b.record.facets ?? []).flatMap((f) => (f.features ?? []).map((x) => x.uri)).filter((x): x is string => !!x);
    const card = b.embed?.external?.uri;
    out.push({
      id: `bsky:${seen.size}:${pseudonym("x", b.uri).slice(-6)}`,
      platform: "bluesky",
      author: pseudonym("Bluesky", b.author.did),
      authorIsPublic: false,
      url: null,
      t,
      preciseTime: true,
      text: maskHandles(text),
      lang: b.record.langs?.[0]?.slice(0, 2) ?? null,
      links: [...new Set([...facetLinks, ...(card ? [card] : [])].map(canonical).filter((x): x is string => !!x).concat(linksIn(text)))],
      authorSince: b.author.createdAt ? Date.parse(b.author.createdAt) : null,
      declaredBot: (b.author.labels ?? []).some((l) => l.val === "bot" || l.val === "automated"),
      seen: { reactions: (b.likeCount ?? 0) + (b.repostCount ?? 0) + (b.quoteCount ?? 0) },
    });
  }
  return out;
}
