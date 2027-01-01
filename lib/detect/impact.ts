import type { Field, Group, Platform, Post, Signs } from "../types";
import { total } from "../words";

export interface Weight { posts: number; views: number | null; likes: number | null }
export const weigh = (posts: Post[]): Weight => ({ posts: posts.length, views: total(posts.map((p) => p.views)), likes: total(posts.map((p) => p.likes)) });

/** What is left of the story on one network, or without the groups. */
export function remaining(field: Pick<Field, "posts" | "groups">, network: Platform | null, without: boolean): Post[] {
  const held = new Set(without ? field.groups.flatMap((g) => g.postIds) : []);
  return field.posts.filter((p) => (!network || p.platform === network) && !held.has(p.id));
}

/** How many posts came within the busiest hour. */
export function busiestHour(posts: Pick<Post, "t">[]): number {
  const t = posts.map((p) => p.t).sort((a, b) => a - b);
  let best = 0;
  for (let i = 0, j = 0; j < t.length; j++) { while (t[j] - t[i] > 3_600_000) i++; best = Math.max(best, j - i + 1); }
  return best;
}

/** What the accounts of a group did besides sharing a text. Counts that anyone can check again. */
export function signsOf(group: Pick<Group, "postIds">, groups: Pick<Group, "postIds">[], posts: { id: string; who: string; t: number }[]): Signs {
  const of = new Map(posts.map((p) => [p.id, p]));
  const mine = group.postIds.map((id) => of.get(id)!);
  const count = new Map<string, number>();
  for (const p of mine) count.set(p.who, (count.get(p.who) ?? 0) + 1);
  let again = 0;
  for (const g of groups) {
    if (g === group) continue;
    const both = new Set(g.postIds.map((id) => of.get(id)!.who).filter((w) => count.has(w))).size;
    // One account in two groups is a person who shares a lot. Two accounts that meet twice is a habit.
    if (both >= 2) again = Math.max(again, both);
  }
  const hour = busiestHour(mine);
  // When something happens, everyone posts at once. Only a group that is three times as sudden as the whole story counts.
  const usual = busiestHour(posts) / posts.length;
  return { hour, rush: hour >= 3 && hour * 2 >= mine.length && hour / mine.length >= 3 * usual, again, repeat: [...count.values()].filter((n) => n > 1).length };
}

/** Sharing a text is ordinary. These accounts also did it at the same time, several times, or with several texts. */
export const together = (g: Pick<Group, "signs">): boolean => g.signs.rush || g.signs.again > 0 || g.signs.repeat >= 2;

export const percent = (part: number | null, all: number | null): string => {
  if (!part || !all) return "0%";
  const v = (100 * part) / all;
  return v < 1 ? "less than 1%" : `${Math.round(v)}%`;
};
