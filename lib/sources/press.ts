import type { Post } from "../types";
import { decodeEntities, get, pool } from "./http";

const EDITION: Record<string, string> = {
  fr: "hl=fr&gl=FR&ceid=FR:fr", en: "hl=en-US&gl=US&ceid=US:en", de: "hl=de&gl=DE&ceid=DE:de", es: "hl=es&gl=ES&ceid=ES:es",
  it: "hl=it&gl=IT&ceid=IT:it", pl: "hl=pl&gl=PL&ceid=PL:pl", ru: "hl=ru&gl=RU&ceid=RU:ru", uk: "hl=uk&gl=UA&ceid=UA:uk",
  pt: "hl=pt-BR&gl=BR&ceid=BR:pt-419", nl: "hl=nl&gl=NL&ceid=NL:nl", ro: "hl=ro&gl=RO&ceid=RO:ro", ar: "hl=ar&gl=EG&ceid=EG:ar",
};
const tag = (s: string, n: string) => s.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`))?.[1] ?? "";
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

/** News articles through Google News RSS: who reported it, and when. Headlines only. */
export async function press(queries: { lang: string; q: string }[], from: number, to: number): Promise<Post[]> {
  const pages = await pool(queries, 6, async ({ lang, q }) => {
    const query = encodeURIComponent(`${q} after:${day(from - 86_400_000)} before:${day(to + 86_400_000)}`);
    const xml = await (await get(`https://news.google.com/rss/search?q=${query}&${EDITION[lang] ?? EDITION.en}`)).text();
    return xml.split("<item>").slice(1).map((i) => ({ i, lang }));
  });
  if (queries.length && pages.every((p) => p === null)) throw new Error("Google News did not answer");

  const seen = new Map<string, Post>();
  for (const { i, lang } of pages.flatMap((p) => p ?? [])) {
    const t = Date.parse(tag(i, "pubDate"));
    const outlet = decodeEntities(tag(i, "source"));
    const host = i.match(/<source url="https?:\/\/(?:www\.)?([^"/]+)/)?.[1] ?? outlet;
    const title = decodeEntities(tag(i, "title")).replace(new RegExp(`\\s+-\\s+${outlet.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    if (!(t >= from && t <= to) || title.length < 12) continue;
    const key = `${host}|${title}`;
    if (seen.has(key)) continue;
    const d = new Date(t);
    seen.set(key, {
      id: `press:${seen.size}:${host}`,
      platform: "press",
      author: host,
      authorIsPublic: true,
      url: decodeEntities(tag(i, "link")),
      t,
      // For older articles the feed rounds to the hour: useless as proof of timing.
      preciseTime: !(d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0),
      text: title,
      lang,
      links: [],
      authorSince: null,
      declaredBot: false,
    });
  }
  return [...seen.values()];
}
