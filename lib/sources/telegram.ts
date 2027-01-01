import { count } from "../detect/reach";
import type { Post } from "../types";
import { canonical, get, htmlToText, pool } from "./http";

/** Reads the public web preview of a channel (t.me/s/…): broadcast channels only, never private groups. */
export function parseChannel(html: string): { id: string; channel: string; t: number; text: string; links: string[]; views?: number }[] {
  const out = [];
  for (const chunk of html.split("tgme_widget_message_wrap").slice(1)) {
    const post = chunk.match(/data-post="([^"]+)"/)?.[1];
    const time = [...chunk.matchAll(/<time datetime="([^"]+)"/g)].at(-1)?.[1];
    const start = chunk.search(/<div class="tgme_widget_message_text[^"]*js-message_text"/);
    if (!post || !time || start < 0) continue;
    // The text block can nest <div>s: walk the tags until the block closes.
    let depth = 0;
    let end = chunk.length;
    for (const m of chunk.slice(start).matchAll(/<(\/?)div\b[^>]*>/g)) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) {
        end = start + m.index!;
        break;
      }
    }
    const block = chunk.slice(start, end);
    out.push({
      id: post,
      channel: post.split("/")[0],
      t: Date.parse(time),
      text: htmlToText(block),
      views: count(chunk.match(/tgme_widget_message_views">([^<]+)/)?.[1]),
      links: [...new Set([...block.matchAll(/href="([^"]+)"/g)].map((x) => canonical(x[1].replace(/&amp;/g, "&"))).filter((x): x is string => !!x && !x.startsWith("t.me/s/")))],
    });
  }
  return out;
}

export async function telegram(channels: string[], terms: string[], from: number, to: number, pages = 2): Promise<Post[]> {
  const jobs = channels.flatMap((c) => terms.map((q) => ({ c, q })));
  const results = await pool(jobs, 10, async ({ c, q }) => {
    const got: ReturnType<typeof parseChannel> = [];
    let before = "";
    for (let i = 0; i < pages; i++) {
      const res = await get(`https://t.me/s/${c}?q=${encodeURIComponent(q)}${before}`, 7000);
      const page = parseChannel(await res.text());
      got.push(...page);
      const oldest = page[0];
      if (!oldest || oldest.t < from || page.length < 15) break;
      before = `&before=${oldest.id.split("/")[1]}`;
    }
    return got;
  });
  if (jobs.length && results.every((r) => r === null)) throw new Error("Telegram did not answer");

  const seen = new Map<string, Post>();
  for (const m of results.flatMap((r) => r ?? [])) {
    if (seen.has(m.id) || !(m.t >= from && m.t <= to) || m.text.length < 12) continue;
    seen.set(m.id, {
      id: `tg:${m.id}`,
      platform: "telegram",
      author: `t.me/${m.channel}`,
      authorIsPublic: true,
      url: `https://t.me/${m.id}`,
      t: m.t,
      preciseTime: true,
      text: m.text.slice(0, 1200),
      lang: null,
      links: m.links,
      authorSince: null,
      declaredBot: false,
      ...(m.views !== undefined ? { seen: { views: m.views } } : {}),
    });
  }
  return [...seen.values()];
}
