import type { Found } from "../types";
import { runActor } from "./apify";
import { day, num, type Search, tidy, toFound } from "./search";

interface Item {
  post_id?: string; url?: string; message?: string; published_at?: string; privacy?: string; reactions_count?: number;
  video_view_count?: number; video_duration_ms?: number; video_files?: { video_sd_file?: string; video_hd_file?: string };
  author?: { name?: string; url?: string; is_business_page?: boolean };
}

/** facebook.com/leparisien is a handle. facebook.com/profile.php?id=… is not: the name is all we have. */
const handleOf = (a: NonNullable<Item["author"]>) => {
  const slug = a.url?.match(/facebook\.com\/(?!profile\.php|people\/|groups\/)([^/?]+)/)?.[1];
  return slug && !/^\d+$/.test(slug) ? slug : a.name ?? "";
};

export const readFacebook = (items: Item[]): Found[] =>
  items.flatMap((v) => {
    const t = Date.parse(v.published_at ?? "");
    if (!v.post_id || !t || !v.author?.name || (v.privacy && v.privacy !== "Public")) return [];
    const file = v.video_files?.video_sd_file ?? v.video_files?.video_hd_file;
    return [toFound("facebook", {
      id: v.post_id, handle: handleOf(v.author), name: v.author.name, isPage: v.author.is_business_page, url: v.url ?? null, t,
      text: v.message ?? "", views: num(v.video_view_count), likes: num(v.reactions_count),
      seconds: v.video_duration_ms ? v.video_duration_ms / 1000 : null, video: file ? { file } : null,
    })];
  });

export async function facebook(s: Search): Promise<Found[]> {
  // Slow to read: three searches are what fits in the time of a visit.
  const searchQueries = s.plan.queries.slice(0, 3).map((q) => q.q);
  const items = await runActor<Item>("topapi/facebook-search-posts-scraper", {
    searchQueries,
    sortBy: "top",
    startDate: day(s.plan.from),
    endDate: day(s.plan.to),
    maxPostsPerQuery: Math.ceil(s.max / searchQueries.length),
    maxItems: s.max,
    includePostDetails: true,
    // Without it, the tool stops at the first page when most posts are too old. Each page costs 0.004 $.
    checkEveryQuery: true,
  }, { usd: +(s.max * 0.0042 + 0.02).toFixed(2), seconds: s.seconds });
  return tidy(readFacebook(items), s);
}
