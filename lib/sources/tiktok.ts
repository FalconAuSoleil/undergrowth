import type { Found } from "../types";
import { runActor } from "./apify";
import { day, num, type Search, tidy, toFound } from "./search";

interface Item {
  id?: string; text?: string; textLanguage?: string; createTimeISO?: string; webVideoUrl?: string; playCount?: number; diggCount?: number;
  isAd?: boolean; isSlideshow?: boolean; mediaUrls?: string[]; videoMeta?: { duration?: number }; musicMeta?: { musicId?: string };
  authorMeta?: { name?: string; nickName?: string; fans?: number; privateAccount?: boolean };
}

/** TikTok only filters by rough periods. The exact days are checked again on our side. */
export function period(from: number, now = Date.now()): string {
  const days = (now - from) / 86_400_000;
  return days <= 1 ? "PAST_24_HOURS" : days <= 7 ? "PAST_WEEK" : days <= 31 ? "PAST_MONTH" : days <= 92 ? "LAST_3_MONTHS" : days <= 183 ? "LAST_6_MONTHS" : "ALL_TIME";
}

export const readTiktok = (items: Item[]): Found[] =>
  items.flatMap((v) => {
    const t = Date.parse(v.createTimeISO ?? "");
    const handle = v.authorMeta?.name;
    if (!v.id || !t || !handle || v.isAd || v.authorMeta?.privateAccount) return [];
    const file = v.isSlideshow ? undefined : v.mediaUrls?.[0];
    return [toFound("tiktok", {
      id: v.id, handle, name: v.authorMeta?.nickName || handle, followers: num(v.authorMeta?.fans), url: v.webVideoUrl ?? null, t,
      text: v.text ?? "", lang: v.textLanguage === "un" ? null : v.textLanguage, views: num(v.playCount), likes: num(v.diggCount),
      seconds: num(v.videoMeta?.duration), video: file ? { file } : null, sound: v.musicMeta?.musicId ? `tiktok:${v.musicMeta.musicId}` : null,
    })];
  });

export async function tiktok(s: Search): Promise<Found[]> {
  const searchQueries = s.plan.queries.map((q) => q.q);
  const items = await runActor<Item>("clockworks/tiktok-scraper", {
    searchQueries,
    searchSection: "/video",
    resultsPerPage: Math.ceil(s.max / searchQueries.length),
    videoSearchDateFilter: period(s.plan.from),
    oldestPostDateUnified: day(s.plan.from),
    newestPostDate: day(s.plan.to),
    // Gemini needs the video itself to hear what people say.
    shouldDownloadVideos: !s.light,
  }, { usd: +(s.max * 0.0085).toFixed(2), seconds: s.seconds, floor: 0.5 });
  return tidy(readTiktok(items), s);
}
