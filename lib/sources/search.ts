import type { Found, Platform, Plan } from "../types";
import { knownList } from "../detect/known";
import { NAME } from "../words";
import { PUBLIC_FROM, pseudonym, samePerson } from "./privacy";

/** What every network is asked: the same words, the same days, and how many posts at most. */
export interface Search { plan: Plan; max: number; seconds: number; /** Words are enough: do not fetch the videos. */ light?: boolean }

export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
export const day = (t: number) => new Date(t).toISOString().slice(0, 10);

interface Raw {
  id: string; handle: string; name: string; followers?: number | null; isPage?: boolean;
  url: string | null; t: number; text: string; lang?: string | null; views: number | null; likes: number | null;
  seconds: number | null; video: Found["video"]; born?: number | null; sound?: string | null;
  /** More text where a link can be, such as a long description. We only look for known websites in it. */
  more?: string;
}

/** The one place where a person becomes a code. */
export function toFound(platform: Exclude<Platform, "press">, r: Raw): Found {
  const isPublic = !!r.isPage || (r.followers ?? 0) >= PUBLIC_FROM;
  return {
    id: `${platform}:${samePerson(`${platform}${r.id}`)}`,
    platform,
    author: isPublic ? `${r.name} on ${NAME[platform]}` : pseudonym(NAME[platform], r.handle),
    authorIsPublic: isPublic,
    url: isPublic ? r.url : null,
    t: r.t, text: r.text, lang: r.lang ?? null, views: r.views, likes: r.likes, heard: null, listed: knownList(r.text, r.more),
    who: samePerson(r.handle), seconds: r.seconds, video: r.video, born: r.born ?? null, sound: r.sound ?? null, beats: null,
  };
}

/** Right days, one copy of each post, most seen first. */
export const tidy = (posts: Found[], { plan, max }: Search): Found[] =>
  [...new Map(posts.filter((p) => p.t >= plan.from && p.t <= plan.to).map((p) => [p.id, p])).values()]
    .sort((a, b) => (b.views ?? b.likes ?? 0) - (a.views ?? a.likes ?? 0))
    .slice(0, max);
