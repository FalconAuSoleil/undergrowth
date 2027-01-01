import type { Found } from "../types";
import { runActor } from "./apify";
import { day, num, type Search, tidy, toFound } from "./search";

interface Item {
  shortCode?: string; reelUrl?: string; caption?: string; postedAt?: string; plays?: number; views?: number; likes?: number; hasHiddenLikes?: boolean;
  durationSeconds?: number; videoUrl?: string; authorUsername?: string; authorFullName?: string; authorFollowers?: number; authorIsPrivate?: boolean;
}

export const readInstagram = (items: Item[]): Found[] =>
  items.flatMap((v) => {
    const t = Date.parse(v.postedAt ?? "");
    if (!v.shortCode || !t || !v.authorUsername || v.authorIsPrivate) return [];
    return [toFound("instagram", {
      id: v.shortCode, handle: v.authorUsername, name: v.authorFullName || v.authorUsername, followers: num(v.authorFollowers), url: v.reelUrl ?? null, t,
      text: v.caption ?? "", views: num(v.plays) ?? num(v.views), likes: v.hasHiddenLikes ? null : num(v.likes),
      seconds: num(v.durationSeconds), video: v.videoUrl ? { file: v.videoUrl } : null,
    })];
  });

export async function instagram(s: Search): Promise<Found[]> {
  const keywords = [...s.plan.queries.map((q) => q.q), ...s.plan.hashtags.map((h) => `#${h}`)];
  const items = await runActor<Item>("deepmine/instagram-reels-search", {
    keywords,
    maxResultsPerKeyword: Math.max(12, Math.ceil((s.max * 1.6) / keywords.length)),
    maxResults: Math.ceil(s.max * 1.6),
    onlyPostsNewerThan: day(s.plan.from),
    // A search has about 45 reels, and most are too old. So we read its neighbours too, and Gemini drops what is off topic.
    includeRelatedTopics: !s.light,
    requireKeywordMatch: !!s.light,
    searchCreatorReels: false,
    includeComments: false,
  }, { usd: +Math.max(0.03, s.max * 1.6 * 0.0007).toFixed(2), seconds: s.seconds });
  return tidy(readInstagram(items), s);
}
