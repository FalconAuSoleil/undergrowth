import type { Field, Found, Group, Level, Platform, Post, Signs, Tactic, Theme } from "../types";
import { total } from "../words";
import { sameRecording } from "./rhythm";
import { disguised, overlaps } from "./text";

export interface Weight { posts: number; views: number | null; likes: number | null }
export const weigh = (posts: Post[]): Weight => ({ posts: posts.length, views: total(posts.map((p) => p.views)), likes: total(posts.map((p) => p.likes)) });

/** The social posts on screen, on one network or on all of them: people on their own, and groups. */
export function split(field: Pick<Field, "posts" | "groups">, network: Platform | null = null): { own: Post[]; groups: Post[] } {
  const held = new Set(field.groups.flatMap((g) => g.postIds));
  const social = field.posts.filter((p) => p.platform !== "press" && (!network || p.platform === network));
  return { own: social.filter((p) => !held.has(p.id)), groups: social.filter((p) => held.has(p.id)) };
}

const DAY = 86_400_000;
/** An account younger than this is new. */
const NEW = 60 * DAY;
/** Some tools only give the day. Midnight sharp is not a time, and would look like everyone posted at once. */
const exact = (t: number) => t % DAY !== 0;

/** How many posts came within the busiest hour. */
export function busiestHour(posts: Pick<Post, "t">[]): number {
  const t = posts.map((p) => p.t).filter(exact).sort((a, b) => a - b);
  let best = 0;
  for (let i = 0, j = 0; j < t.length; j++) { while (t[j] - t[i] > 3_600_000) i++; best = Math.max(best, j - i + 1); }
  return best;
}

type Seen = Pick<Found, "id" | "who" | "t" | "platform" | "text" | "born" | "heard" | "beats" | "listed">;

/** How many different voices read the same text. One sound that people reuse counts once, whoever posts it. */
export function voicesOf(posts: Pick<Found, "who" | "heard" | "beats">[]): number {
  const spoken = posts.filter((p) => p.beats);
  const same = overlaps(spoken.map((p) => ({ author: p.who, text: p.heard ?? "" })), 30, 0.6, 0.3);
  const read = new Set(same.flatMap((o) => [o.a, o.b]));
  const voices: number[] = [];
  for (const i of read) if (!voices.some((v) => spoken[v].who === spoken[i].who || sameRecording(spoken[v].beats, spoken[i].beats) !== false)) voices.push(i);
  return voices.length > 1 ? voices.length : 0;
}

/**
 * What the accounts of a group did besides sharing a text. Counts that anyone can check again.
 * `everywhere` holds the groups of all the posts we collected, even about other topics: habits show there.
 */
export function signsOf(group: Pick<Group, "postIds">, everywhere: Pick<Group, "postIds">[], posts: Seen[], themes: Theme[] = []): Signs {
  const of = new Map(posts.map((p) => [p.id, p]));
  const ids = new Set(group.postIds);
  const mine = group.postIds.map((id) => of.get(id)!);
  const count = new Map<string, number>();
  for (const p of mine) count.set(p.who, (count.get(p.who) ?? 0) + 1);

  const met = new Set<string>();
  for (const g of everywhere) {
    if (g.postIds.some((id) => ids.has(id))) continue;
    const both = new Set(g.postIds.map((id) => of.get(id)?.who ?? "").filter((w) => count.has(w)));
    // One account in two groups is a person who shares a lot. Two accounts that meet twice is a habit.
    if (both.size >= 2) both.forEach((w) => met.add(w));
  }

  const hour = busiestHour(mine);
  // When something happens, everyone posts at once. Only a group that is three times as sudden as the whole story counts.
  const social = posts.filter((p) => p.platform !== "press" && exact(p.t));
  const usual = busiestHour(social) / (social.length || 1);

  // Did the others come before or after? We start the clock when the group becomes one: at its third account.
  const first = [...new Map([...mine].sort((a, b) => b.t - a.t).map((p) => [p.who, p.t])).values()].sort((a, b) => a - b);
  const theme = [...themes].map((t) => ({ t, k: t.postIds.filter((id) => ids.has(id)).length })).sort((a, b) => b.k - a.k)[0];
  const others = (theme?.k ? theme.t.postIds : []).filter((id) => !ids.has(id)).map((id) => of.get(id)).filter((p): p is Seen => !!p && p.platform !== "press");
  const start = first[Math.min(2, first.length - 1)];

  return {
    hour, rush: hour >= 3 && hour * 2 >= mine.length && hour / mine.length >= 3 * usual,
    again: met.size, repeat: [...count.values()].filter((n) => n > 1).length,
    fresh: new Set(mine.filter((p) => p.born !== null && p.t - p.born < NEW).map((p) => p.who)).size,
    hidden: mine.filter((p) => disguised(p.text)).length,
    voices: voicesOf(mine),
    listed: mine.filter((p) => p.listed).length,
    after: others.length < 10 ? null : others.filter((p) => p.t > start).length / others.length,
  };
}

/** Words that can hurt people, or the same "personal" story told by several accounts. */
const WORRYING = new Set<Tactic["kind"]>(["violence", "hate", "personal"]);

/**
 * Sharing a text is ordinary. A group looks organised when its accounts also did it at the same time, several times,
 * with several texts, or when several people read it aloud, each with their own voice.
 * It shows warning signs when, on top of that, something is hidden, can hurt people, or leads to a website on a public list.
 * Words alone never raise the level: an angry text shared by strangers is only an angry text.
 */
export function levelOf(signs: Signs, tactics: Tactic[], accounts: number, posts: number): Level {
  const fresh = signs.fresh >= 3 && signs.fresh * 2 >= accounts;
  const hidden = signs.hidden >= 3 && signs.hidden * 2 >= posts;
  if (!signs.rush && !signs.again && signs.repeat < 2 && signs.voices < 3 && !fresh && !hidden) return "shared";
  return fresh || hidden || signs.listed > 0 || tactics.some((t) => WORRYING.has(t.kind)) ? "warning" : "organised";
}

export const percent = (part: number | null, all: number | null): string => {
  if (!part || !all) return "0%";
  const v = (100 * part) / all;
  return v < 1 ? "less than 1%" : `${Math.round(v)}%`;
};
