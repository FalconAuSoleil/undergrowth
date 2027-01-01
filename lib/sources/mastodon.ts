import type { Post } from "../types";
import { canonical, get, htmlToText, pool } from "./http";
import { maskHandles, pseudonym } from "./privacy";

interface Toot {
  id: string;
  created_at: string;
  language: string | null;
  content: string;
  reblog: unknown;
  favourites_count?: number;
  reblogs_count?: number;
  account: { id: string; created_at: string; bot: boolean };
  card: { url?: string } | null;
}

/** Mastodon ids start with a millisecond timestamp, which lets us jump straight to a past window. */
const idAt = (t: number) => (BigInt(Math.floor(t)) << 16n).toString();

export async function mastodon(hashtags: string[], from: number, to: number): Promise<Post[]> {
  const slices = Math.max(1, Math.min(4, Math.ceil((to - from) / (4 * 86_400_000))));
  const step = (to - from) / slices;
  const jobs = hashtags.flatMap((tag) => Array.from({ length: slices }, (_, i) => ({ tag, b: from + (i + 1) * step })));
  const pages = await pool(jobs, 5, async (j) => {
    const tag = encodeURIComponent(j.tag.replace(/^#/, ""));
    const res = await get(`https://mastodon.social/api/v1/timelines/tag/${tag}?limit=40&max_id=${idAt(j.b)}`);
    return (await res.json()) as Toot[];
  });
  if (jobs.length && pages.every((p) => p === null)) throw new Error("Mastodon did not answer");

  const seen = new Set<string>();
  const out: Post[] = [];
  for (const m of pages.flatMap((p) => p ?? [])) {
    const t = Date.parse(m.created_at);
    if (seen.has(m.id) || m.reblog || !(t >= from && t <= to)) continue;
    seen.add(m.id);
    const text = htmlToText(m.content);
    if (text.length < 12) continue;
    const hrefs = [...m.content.matchAll(/href="([^"]+)"/g)].map((x) => x[1]).filter((u) => !/\/(tags|@|users)\b|\/@/.test(u));
    out.push({
      id: `masto:${seen.size}:${pseudonym("x", m.id).slice(-6)}`,
      platform: "mastodon",
      author: pseudonym("Mastodon", m.account.id),
      authorIsPublic: false,
      url: null,
      t,
      preciseTime: true,
      text: maskHandles(text),
      lang: m.language?.slice(0, 2) ?? null,
      links: [...new Set([...hrefs, ...(m.card?.url ? [m.card.url] : [])].map(canonical).filter((x): x is string => !!x))],
      authorSince: Date.parse(m.account.created_at),
      declaredBot: m.account.bot,
      seen: { reactions: (m.favourites_count ?? 0) + (m.reblogs_count ?? 0) },
    });
  }
  return out;
}
