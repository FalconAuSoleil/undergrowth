import { z } from "zod";
import type { Found } from "../types";
import { pool } from "../sources/http";
import { askJson, DATA_RULE, type Part, READER } from "./client";

/** Three minutes are enough to recognise a text that several people read out loud. */
const LISTEN = "180s";
/** A request to Gemini carries at most 20 MB, and base64 adds a third. */
const MAX_BYTES = 14_000_000;

const Heard = z.object({ speech: z.string().describe("The spoken words, in the original language. Empty if nobody speaks.") });

/** Only real video hosts, only https: the address comes from someone else's tool. */
export const safeVideo = (url: string): boolean => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)(apify\.com|tiktokcdn(-\w+)?\.com|tiktok\.com|cdninstagram\.com|fbcdn\.net)$/.test(u.hostname);
  } catch { return false; }
};

async function fileOf(url: string): Promise<{ data: string; mime: string } | null> {
  if (!safeVideo(url)) return null;
  const own = new URL(url).hostname === "api.apify.com" && process.env.APIFY_TOKEN;
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: "no-store", headers: own ? { authorization: `Bearer ${own}` } : {} });
  if (!r.ok || !r.body || Number(r.headers.get("content-length") ?? 0) > MAX_BYTES) { await r.body?.cancel(); return null; }
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) {
    if ((size += p.length) > MAX_BYTES) return null;
    parts.push(p);
  }
  return { data: Buffer.concat(parts).toString("base64"), mime: "video/mp4" };
}

async function listen(p: Found): Promise<string> {
  // Sound only: what people say is the question, and it costs far less than the pictures.
  const processing = { type: "static" as const, content_layers: ["audio"], end_offset: LISTEN };
  let video: Part;
  if (p.video && "page" in p.video) video = { type: "video", uri: p.video.page, processing };
  else {
    const f = p.video && (await fileOf(p.video.file));
    if (!f) throw new Error("no video");
    video = { type: "video", data: f.data, mime_type: f.mime, processing };
  }
  const { speech } = await askJson({
    model: READER,
    thinking: "minimal",
    seconds: 60,
    system: `You write down what people say in a video, word for word, in the language they speak. ${DATA_RULE}
Do not translate, do not summarise, do not correct. Leave out song lyrics, noises and names of speakers. If nobody speaks, or you cannot hear the words, give an empty text: never guess.`,
    input: [video, { type: "text", text: "Write down the spoken words." }],
    schema: Heard,
  });
  return speech.trim();
}

/** Gemini listens to the most seen videos first. A video that cannot be heard is simply not compared by voice. */
export async function hear(posts: Found[], max: number, seconds: number): Promise<Found[]> {
  const end = Date.now() + seconds * 1000;
  // A very long video is a show, not a post.
  const queue = posts.filter((p) => p.video && (p.seconds === null || (p.seconds >= 4 && p.seconds <= 3600))).sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, max);
  const said = new Map<string, string>();
  const job = pool(queue, 12, async (p) => { if (Date.now() < end) said.set(p.id, await listen(p)); });
  await Promise.race([job, new Promise((r) => setTimeout(r, seconds * 1000))]);
  return posts.map((p) => (said.has(p.id) ? { ...p, heard: said.get(p.id)! } : p));
}
