import type { Field, Platform } from "../lib/types";
import { findGroups } from "../lib/detect/groups";
import { judge } from "../lib/detect/verdict";
import { trim } from "../lib/grow";
import { total } from "../lib/words";
import { own, post } from "./make";

const CALL = "On Saturday we all meet in front of the town hall at noon, bring a friend and a drum";
const SONG = "We were told to wait for a better day, but the better day is the one we make together now";

/** An invented field: 300 posts, two groups, five networks. */
export function sample(): Field {
  const nets: Platform[] = ["tiktok", "instagram", "youtube", "facebook"];
  const found = [
    ...Array.from({ length: 220 }, (_, i) => post({ text: own(i), platform: nets[(i * i) % 4], views: i % 9 ? Math.round(10 ** (1 + ((i * 37) % 60) / 10)) : null, likes: i })),
    ...Array.from({ length: 14 }, (_, i) => post({ text: CALL, platform: nets[i % 3], views: 1000 * (i + 1) })),
    ...Array.from({ length: 6 }, () => post({ text: SONG, platform: "facebook", likes: 30 })),
    ...Array.from({ length: 60 }, (_, i) => post({ text: `A headline about the day, number ${i}`, platform: "press", authorIsPublic: true, author: "news.example" })),
  ];
  const groups = findGroups(found).map((g) => ({ ...g, name: "A call to meet", does: "The text asks people to come on Saturday.", tactics: [], level: "shared" as const, signs: { hour: 2, rush: false, again: 0, repeat: 0, fresh: 0, hidden: 0, voices: 0, listed: 0, after: null }, more: null, source: null, why: "Clubs often ask members to share one text." }));
  const themes = ["The march", "The price of bread", "Jokes", "Dogs"].map((title, k) => ({ id: `theme-${k + 1}`, title, postIds: found.filter((_, i) => (i * 7) % 11 % 4 === k).map((p) => p.id) }));
  return {
    slug: "sample", about: "People marched in the town on Saturday, because bread costs more.", collectedAt: 0, plan: { topic: "", title: "", context: "", languages: ["en"], queries: [], hashtags: [], from: 0, to: 0 }, posts: trim(found, groups), themes, groups, dropped: 0, work: { pairs: 0, checks: 0, unsure: 0, searches: 0 }, verdict: judge({ posts: found, groups }),
    networks: [...nets, "press" as const].map((platform) => { const m = found.filter((p) => p.platform === platform); return { platform, posts: m.length, views: total(m.map((p) => p.views)), likes: total(m.map((p) => p.likes)), heard: 0, missing: null }; }),
  };
}
