import type { Post } from "../types";
import { canonical, decodeEntities, get, htmlToText, pool } from "./http";

/**
 * Sites of the Pravda network, documented by VIGINUM. Each article names the channel it was copied from,
 * so a relay is read on the page, never guessed.
 */
const EDITIONS: Record<string, string[]> = {
  fr: ["francais", "france"], en: ["uk", "usa", "eu"], de: ["deutsch", "germany"], es: ["spanish"], it: ["italy"], pl: ["poland"],
  ro: ["romania"], nl: ["netherlands"], uk: ["ukraine"], ru: ["ukraine"],
};

const OWN = /^t\.me\/(pravda\w*|share|addlist|\+|s\/)/i;
const channelsIn = (html: string) =>
  [...new Set([...html.matchAll(/https?:\/\/t\.me\/[\w+/-]+/g)].map((m) => canonical(m[0])).filter((x): x is string => !!x && !OWN.test(x)))];

/** Titles are often the first line of the body again: keep them only when they add something. */
export const toPost = (host: string, url: string, t: number, title: string, body: string, links: string[]): Post => ({
  id: `site:${url.replace(/^https?:\/\//, "")}`,
  platform: "site",
  author: host,
  authorIsPublic: true,
  url,
  t,
  preciseTime: true,
  text: (body.startsWith(title.slice(0, 24)) ? body : `${title}\n${body}`).slice(0, 1200),
  lang: null,
  links,
  authorSince: null,
  declaredBot: false,
});

/** Live: the last fifty articles of each edition. */
export async function pravdaNow(langs: string[], match: (text: string) => boolean, from: number, to: number): Promise<Post[]> {
  const subs = [...new Set(langs.flatMap((l) => EDITIONS[l] ?? []))];
  const feeds = await pool(subs, 6, async (sub) => ({ host: `${sub}.news-pravda.com`, xml: await (await get(`https://${sub}.news-pravda.com/rss.xml`)).text() }));
  return feeds.flatMap((f) =>
    (f?.xml.split("<item>").slice(1) ?? []).flatMap((i) => {
      const pick = (n: string) => i.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1].replace(/^<!\[CDATA\[|\]\]>$/g, "") ?? "";
      const title = decodeEntities(pick("title")).trim();
      const body = htmlToText(pick("content:encoded") || pick("description"));
      const t = Date.parse(pick("pubDate"));
      return t >= from && t <= to && match(`${title} ${body}`) ? [toPost(f!.host, pick("link").trim(), t, title, body, channelsIn(i))] : [];
    }),
  );
}

export function parseArticle(html: string): { t: number; title: string; body: string; links: string[] } | null {
  const meta = (p: string) => decodeEntities(html.match(new RegExp(`<meta property="${p}" content="([^"]*)"`))?.[1] ?? "");
  const t = Date.parse(meta("article:published_time"));
  if (!t) return null;
  // Only the "Sources:" line under the article counts. The sidebar also lists channels, of other articles.
  const meta0 = html.indexOf("article-meta__title\">Sources");
  const sources = meta0 > 0 ? html.slice(meta0, meta0 + 900) : "";
  const a = html.indexOf('class="article__cont');
  const body = a > 0 ? htmlToText(html.slice(html.indexOf(">", a) + 1, meta0 > a ? meta0 : a + 6000).replace(/<[^>]*$/, "")) : meta("og:description");
  return { t, title: meta("og:title").trim(), body, links: [...new Set([...sources.matchAll(/data-source-url="([^"]+)"/g)].map((m) => canonical(m[1])).filter((x): x is string => !!x))] };
}
