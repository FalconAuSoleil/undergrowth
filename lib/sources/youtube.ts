import type { Found } from "../types";
import { Missing } from "./apify";
import { decodeEntities, pool } from "./http";
import { num, type Search, tidy, toFound } from "./search";

const BASE = () => process.env.YOUTUBE_BASE_URL ?? "https://www.googleapis.com";

interface Video {
  id: string;
  snippet: { publishedAt: string; channelId: string; title: string; description: string; channelTitle: string; defaultAudioLanguage?: string };
  statistics?: { viewCount?: string; likeCount?: string };
  contentDetails?: { duration?: string };
}
interface Channel { id: string; snippet?: { customUrl?: string; publishedAt?: string }; statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean } }

/** PT1H2M3S → 3723 */
export const seconds = (iso = ""): number | null => {
  const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  return m ? (+(m[1] ?? 0) * 24 + +(m[2] ?? 0)) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : null;
};
const whole = (v?: string) => (v === undefined ? null : num(Number(v)));

async function api<T>(path: string, params: Record<string, string>): Promise<T[]> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Missing("not connected");
  // The key travels in a header: an address can end up in a log.
  const r = await fetch(`${BASE()}/youtube/v3/${path}?${new URLSearchParams(params)}`, { headers: { "x-goog-api-key": key }, signal: AbortSignal.timeout(12_000), cache: "no-store" });
  if (r.status === 403 || r.status === 429) throw new Missing("daily limit");
  if (!r.ok) throw new Error(`YouTube ${r.status}`);
  return ((await r.json()) as { items?: T[] }).items ?? [];
}

export const readYoutube = (videos: Video[], channels: Channel[]): Found[] => {
  const of = new Map(channels.map((c) => [c.id, c]));
  return videos.map((v) => {
    const c = of.get(v.snippet.channelId);
    const intro = v.snippet.description.split("\n").find((l) => l.trim().length > 20 && !/https?:/.test(l)) ?? "";
    return toFound("youtube", {
      id: v.id, handle: c?.snippet?.customUrl ?? v.snippet.channelTitle, name: v.snippet.channelTitle, followers: whole(c?.statistics?.subscriberCount), born: Date.parse(c?.snippet?.publishedAt ?? "") || null,
      url: `https://www.youtube.com/watch?v=${v.id}`, t: Date.parse(v.snippet.publishedAt), text: decodeEntities([v.snippet.title, intro].filter(Boolean).join(". ")),
      more: v.snippet.description, lang: v.snippet.defaultAudioLanguage?.slice(0, 2), views: whole(v.statistics?.viewCount), likes: whole(v.statistics?.likeCount),
      seconds: seconds(v.contentDetails?.duration), video: { page: `https://www.youtube.com/watch?v=${v.id}` },
    });
  });
};

/** The official API of YouTube. Free, about a hundred searches a day. */
export async function youtube(s: Search): Promise<Found[]> {
  const { plan } = s;
  const pages = await Promise.all(plan.queries.slice(0, 5).map(({ q, lang }) =>
    api<{ id: { videoId?: string } }>("search", { part: "snippet", type: "video", maxResults: "50", order: "relevance", q, relevanceLanguage: lang, publishedAfter: new Date(plan.from).toISOString(), publishedBefore: new Date(plan.to).toISOString() })));
  const ids = [...new Set(pages.flat().map((i) => i.id.videoId).filter((x): x is string => !!x))];
  const chunks = (l: string[]) => Array.from({ length: Math.ceil(l.length / 50) }, (_, i) => l.slice(i * 50, i * 50 + 50).join(","));
  const videos = (await pool(chunks(ids), 4, (id) => api<Video>("videos", { part: "snippet,statistics,contentDetails", id }))).flatMap((x) => x ?? []);
  const channels = (await pool(chunks([...new Set(videos.map((v) => v.snippet.channelId))]), 4, (id) => api<Channel>("channels", { part: "snippet,statistics", id }))).flatMap((x) => x ?? []);
  return tidy(readYoutube(videos, channels), s);
}
