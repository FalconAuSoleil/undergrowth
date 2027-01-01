import { sameRecording } from "../detect/rhythm";
import { overlaps, words } from "../detect/text";
import { pool } from "../sources/http";
import type { Found, Pair, Work } from "../types";
import { check, SURE } from "./checker";
import { gemini, MATCHER, type Part, patient } from "./client";

const SIZE = 768;
/** Nearby is not the same. The numbers only choose what is worth a second look. */
const NEAR = 0.8;
const NEIGHBOURS = 3;

type Content = { parts: ({ text: string } | { inlineData: { mimeType: string; data: string } })[] };

async function vectors(items: Content[], batch: number): Promise<(number[] | null)[]> {
  const chunks = Array.from({ length: Math.ceil(items.length / batch) }, (_, i) => items.slice(i * batch, (i + 1) * batch));
  const done = await pool(chunks, 6, async (contents) => (await patient(() => gemini().models.embedContent({ model: MATCHER, contents, config: { outputDimensionality: SIZE } }))).embeddings?.map((e) => e.values ?? null) ?? []);
  return chunks.flatMap((c, i) => c.map((_, k) => done[i]?.[k] ?? null));
}
const close = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** The closest posts of other people, for each post. */
function nearest(posts: Found[], v: (number[] | null)[], skip: Set<string>, most: number, work: Work): [Found, Found][] {
  const best = new Map<string, { pair: [Found, Found]; c: number }>();
  posts.forEach((p, i) => {
    const mine = v[i];
    if (!mine) return;
    posts.flatMap((q, j) => { const his = v[j]; if (!his || j === i || q.who === p.who || skip.has(key(p.id, q.id))) return []; if (j > i) work.pairs++; const c = close(mine, his); return c >= NEAR ? [{ q, c }] : []; })
      .sort((a, b) => b.c - a.c).slice(0, NEIGHBOURS).forEach(({ q, c }) => best.set(key(p.id, q.id), { pair: [p, q], c }));
  });
  return [...best.values()].sort((a, b) => b.c - a.c).slice(0, most).map((x) => x.pair);
}

type Ask = (a: Found, b: Found) => Promise<number>;

/**
 * Gemini looks at the pairs, two by two. Then a second turn: inside each cluster, everybody is compared with the post
 * that has the most links. A group is never "A looks like B, and B looks like C": all of it looks like one post.
 */
async function confirm(pairs: [Found, Found][], ask: Ask, work: Work): Promise<Pair[]> {
  const asked = new Set<string>();
  const yes: Pair[] = [];
  const turn = async (list: [Found, Found][]) => {
    const p = await pool(list, 24, ([a, b]) => ask(a, b));
    list.forEach(([a, b], i) => { asked.add(key(a.id, b.id)); const sure = p[i] ?? 0; if (sure >= SURE) yes.push({ a: a.id, b: b.id, p: sure }); else if (sure >= 0.5) work.unsure++; });
  };
  await turn(pairs);
  const of = new Map(pairs.flat().map((p) => [p.id, p]));
  const links = new Map<string, string[]>();
  for (const { a, b } of yes) for (const [x, y] of [[a, b], [b, a]]) (links.get(x) ?? links.set(x, []).get(x)!).push(y);
  const left = new Set(links.keys());
  const second: [Found, Found][] = [];
  for (const start of links.keys()) {
    if (!left.delete(start)) continue;
    const cluster = [start];
    for (const id of cluster) for (const next of links.get(id)!) if (left.delete(next)) cluster.push(next);
    const centre = cluster.reduce((a, b) => (links.get(b)!.length > links.get(a)!.length ? b : a));
    for (const id of cluster) if (id !== centre && !asked.has(key(id, centre)) && of.get(id)!.who !== of.get(centre)!.who) second.push([of.get(centre)!, of.get(id)!]);
  }
  await turn(second.slice(0, 120));
  return yes;
}

/** The same text, translated or written again with other words. Comparing words cannot see it. */
export async function reworded(posts: Found[], work: Work): Promise<Pair[]> {
  const long = posts.filter((p) => p.platform !== "press" && words(p.text).length >= 12);
  if (long.length < 3) return [];
  const known = new Set(overlaps(long.map((p) => ({ author: p.who, text: p.text }))).map((o) => key(long[o.a].id, long[o.b].id)));
  const v = await vectors(long.map((p) => ({ parts: [{ text: `task: sentence similarity | query: ${p.text.slice(0, 1500)}` }] })), 50);
  return confirm(nearest(long, v, known, 150, work), async (a, b) => (await check(JSON.stringify({ text_a: a.text.slice(0, 1500), text_b: b.text.slice(0, 1500) }), {
    same: {
      ask: "Is text_b the same text as text_a, translated into another language or written again with other words?",
      yes: "Both make the same points, in the same order, sentence after sentence. One was clearly made from the other.",
      no: "They are about the same event, or share an opinion, a slogan or a few facts, but two people could have written them alone.",
    },
  }, work)).same, work);
}

const YOUTUBE = /[?&]v=([\w-]{11})/;
const cover = async (p: Found): Promise<Content | null> => {
  const id = p.video && "page" in p.video ? p.video.page.match(YOUTUBE)?.[1] : null;
  if (!id) return null;
  const r = await fetch(`${process.env.YOUTUBE_COVERS_URL ?? "https://i.ytimg.com"}/vi/${id}/hqdefault.jpg`, { signal: AbortSignal.timeout(8_000) });
  return r.ok ? { parts: [{ inlineData: { mimeType: "image/jpeg", data: Buffer.from(await r.arrayBuffer()).toString("base64") } }] } : null;
};
const film = (p: Found, reels: Map<string, string>): Part => (reels.has(p.id) ? { type: "video", data: reels.get(p.id)!, mime_type: "video/mp4", resolution: "low" } : { type: "video", uri: (p.video as { page: string }).page, mime_type: "video/mp4", resolution: "low" });

/**
 * The same video, posted again by someone else. First the pictures become numbers, and we keep the closest ones.
 * Then Gemini looks at both videos. It compares scenes. It never looks for who the people are.
 */
export async function footage(posts: Found[], reels: Map<string, string>, work: Work): Promise<Pair[]> {
  const files = posts.filter((p) => reels.has(p.id));
  // Gemini opens both YouTube pages to compare them: short videos only.
  const pages = posts.filter((p) => p.video && "page" in p.video && p.seconds !== null && p.seconds <= 180);
  const covers = await pool(pages, 12, cover);
  const shown = pages.filter((_, i) => covers[i]);
  const [v, w] = await Promise.all([
    vectors(files.map((p) => ({ parts: [{ inlineData: { mimeType: "video/mp4", data: reels.get(p.id)! } }] })), 6),
    vectors(covers.filter((c): c is Content => !!c), 20),
  ]);
  const none = new Set<string>();
  // One recording under two videos is worth a look, whatever the pictures say.
  const heard = files.flatMap((a, i) => files.slice(i + 1).filter((b) => a.who !== b.who && sameRecording(a.beats, b.beats)).map((b) => [a, b] as [Found, Found]));
  const pairs = new Map([...heard, ...nearest(files, v, none, 80, work), ...nearest(shown, w, none, 40, work)].map((p) => [key(p[0].id, p[1].id), p]));
  return confirm([...pairs.values()].slice(0, 120), async (a, b) => (await check([{ type: "text", text: "Video A:" }, film(a, reels), { type: "text", text: "\nVideo B:" }, film(b, reels)], {
    same: {
      ask: "Do video A and video B come from the same filmed recording?",
      yes: "The same shots appear in both, even if one is cropped, turned, shortened, recoloured, or has other text on it.",
      no: "They show the same kind of place, event or person, but another camera or another moment filmed them. Or they only share a logo, a still picture or a black screen.",
    },
  }, work, 60)).same, work);
}
