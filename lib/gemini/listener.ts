import { z } from "zod";
import { words } from "../detect/text";
import { unpack } from "../media";
import type { Beat, Found } from "../types";
import { pool } from "../sources/http";
import { askJson, DATA_RULE, gemini, LISTENER, patient, READER } from "./client";

/** Enough to recognise a text that several people read out loud. */
const LISTEN = "180s";
/** Larger files are shows, not posts. */
const MAX_BYTES = 40_000_000;

const Heard = z.object({ speech: z.string().describe("The spoken words, in the original language. Empty if nobody speaks.") });

/** Only real video hosts, only https: the address comes from someone else's tool. */
export const safeVideo = (url: string): boolean => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)(apify\.com|tiktokcdn(-\w+)?\.com|tiktok\.com|cdninstagram\.com|fbcdn\.net)$/.test(u.hostname);
  } catch { return false; }
};

async function fileOf(url: string): Promise<Uint8Array | null> {
  // Our own stand-in server, when a developer sets one.
  const local = process.env.APIFY_BASE_URL && url.startsWith(`${process.env.APIFY_BASE_URL}/`);
  if (!local && !safeVideo(url)) return null;
  const own = new URL(url).hostname === "api.apify.com" && process.env.APIFY_TOKEN;
  const r = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: "no-store", headers: own ? { authorization: `Bearer ${own}` } : {} });
  if (!r.ok || !r.body || Number(r.headers.get("content-length") ?? 0) > MAX_BYTES) { await r.body?.cancel(); return null; }
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) {
    if ((size += p.length) > MAX_BYTES) return null;
    parts.push(p);
  }
  return Buffer.concat(parts);
}

const PROMPT = `You write down what people say in a video, word for word, in the language they speak. ${DATA_RULE}
Do not translate, do not summarise, do not correct. Leave out song lyrics, noises and names of speakers. If nobody speaks, or you cannot hear the words, give an empty text: never guess.`;

/** A YouTube page is only an address: Gemini opens it alone. Sound only, which costs far less than the pictures. */
async function hearPage(uri: string): Promise<string> {
  const { speech } = await askJson({
    model: READER, thinking: "minimal", seconds: 60, system: PROMPT, schema: Heard,
    input: [{ type: "video", uri, processing: { type: "static", content_layers: ["audio"], end_offset: LISTEN } }, { type: "text", text: "Write down the spoken words." }],
  });
  return speech.trim();
}

const second = (t = "") => Number.parseFloat(t) || 0;

/** For a file, a model made for speech. It knows the names of this story, and says when each word starts. */
async function hearFile(sound: string, names: string[]): Promise<{ text: string; beats: Beat[] }> {
  const r = await patient(() => gemini().interactions.create({
    model: LISTENER,
    input: [{ type: "audio", data: sound, mime_type: "audio/m4a" }],
    generation_config: { transcription_config: { ...(names.length ? { custom_vocabulary: names } : {}), mode: { type: "verbatim", timestamp_granularities: ["word"] } } },
    store: false,
  }, { timeout: 60_000 }));
  const beats: Beat[] = [];
  for (const step of r.steps ?? []) if (step.type === "model_output") for (const c of step.content ?? []) if (c.type === "text") for (const a of c.annotations ?? []) {
    if (a.type === "word_info") for (const w of words(a.text ?? "")) beats.push({ w, s: second(a.start_offset) });
  }
  return { text: (r.output_text ?? "").trim(), beats };
}

export interface Listened { posts: Found[]; /** A tiny film of key pictures for each video file, kept for this search only. */ reels: Map<string, string> }

/** The most seen videos of each network, in turn: a network with huge numbers must not take every place. */
export function queueOf(posts: Found[], max: number): Found[] {
  const rank = new Map<string, number>();
  return posts.filter((p) => p.video && (p.seconds === null || (p.seconds >= 4 && p.seconds <= 3600))) // A very long video is a show, not a post.
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .map((p) => { const n = rank.get(p.platform) ?? 0; rank.set(p.platform, n + 1); return { p, n }; })
    .sort((a, b) => a.n - b.n).slice(0, max).map((x) => x.p);
}

/** A video that cannot be heard is simply not compared by voice. */
export async function hear(posts: Found[], max: number, seconds: number, names: string[] = []): Promise<Listened> {
  const end = Date.now() + seconds * 1000;
  const queue = queueOf(posts, max);
  const said = new Map<string, Pick<Found, "heard" | "beats">>();
  const reels = new Map<string, string>();
  const job = pool(queue, 14, async (p) => {
    if (!p.video || Date.now() > end) return;
    if ("page" in p.video) { said.set(p.id, { heard: await hearPage(p.video.page), beats: null }); return; }
    const file = await fileOf(p.video.file);
    if (!file) return;
    const { sound, reel } = await unpack(file);
    if (reel) reels.set(p.id, reel);
    if (!sound) { said.set(p.id, { heard: "", beats: null }); return; }
    const { text, beats } = await hearFile(sound, names);
    said.set(p.id, { heard: text, beats: beats.length ? beats : null });
  });
  await Promise.race([job, new Promise((r) => setTimeout(r, Math.max(0, end - Date.now())))]);
  return { posts: posts.map((p) => ({ ...p, ...said.get(p.id) })), reels };
}
