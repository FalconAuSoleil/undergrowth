import type { Found } from "../lib/types";

let n = 0;
/** One invented post. */
export const post = (p: Partial<Found> = {}): Found => ({
  id: `p${++n}`, platform: "tiktok", author: "TikTok, account 00000", authorIsPublic: false, url: null, t: 1_790_000_000_000 + n * 60_000, text: "", lang: "en",
  views: null, likes: null, heard: null, who: `someone-${n}`, seconds: 20, video: null, born: null, listed: null, sound: null, beats: null, ...p,
});
/** Different words every time. */
export const own = (i: number) => Array.from({ length: 14 }, (_, k) => `w${i}x${k}`).join(" ");
