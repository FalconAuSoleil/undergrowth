import type { Found, Group, Platform } from "../types";
import { overlaps } from "./text";
import { total } from "../words";

/** A caption and a speech are long enough to compare from this many words. */
const WRITTEN = { words: 8, shared: 0.8 };
/** People who read the same text aloud skip words, and no transcript is perfect: longer texts, looser match. */
const SPOKEN = { words: 30, shared: 0.6 };
/** Two people with the same sentence is a coincidence or a couple of friends. Three is a pattern worth showing. */
export const PEOPLE = 3;

export type Draft = Omit<Group, "name" | "does" | "why" | "signs" | "tactics" | "level">;

/**
 * Finds groups of posts from different people that share the same words, written or spoken.
 * No model takes part: the same posts always give the same groups.
 * Newspapers are left out. They print the same agency reports every day, and everybody knows it.
 */
export function findGroups(posts: Found[]): Draft[] {
  const people = posts.filter((p) => p.platform !== "press");
  const links = new Map<number, Map<number, { written: boolean; spoken: boolean; strength: number }>>();
  const join = (a: number, b: number, kind: "written" | "spoken", strength: number) => {
    // Posting your own text twice is not two people.
    if (people[a].who === people[b].who) return;
    for (const [x, y] of [[a, b], [b, a]]) {
      const m = links.get(x) ?? links.set(x, new Map()).get(x)!;
      const l = m.get(y) ?? m.set(y, { written: false, spoken: false, strength: 0 }).get(y)!;
      l[kind] = true;
      l.strength = Math.max(l.strength, strength);
    }
  };
  for (const o of overlaps(people.map((p) => ({ author: p.who, text: p.text })), WRITTEN.words, WRITTEN.shared)) join(o.a, o.b, "written", o.jaccard);
  for (const o of overlaps(people.map((p) => ({ author: p.who, text: p.heard ?? "" })), SPOKEN.words, SPOKEN.shared, 0.3)) join(o.a, o.b, "spoken", o.jaccard);

  // Every member must match the same central post. Following links from one to the next would drift to another text.
  const free = new Set(links.keys());
  const groups: Draft[] = [];
  for (;;) {
    let centre = -1;
    let around: number[] = [];
    for (const i of free) {
      const near = [...links.get(i)!.keys()].filter((j) => free.has(j));
      if (near.length > around.length || (near.length === around.length && centre >= 0 && people[i].t < people[centre].t)) { centre = i; around = near; }
    }
    if (centre < 0 || !around.length) break;
    const members = [centre, ...around].sort((a, b) => people[a].t - people[b].t);
    members.forEach((m) => free.delete(m));
    const accounts = new Set(members.map((m) => people[m].who)).size;
    if (accounts < PEOPLE) continue;
    const ties = around.map((j) => links.get(centre)!.get(j)!);
    const list = members.map((m) => people[m]);
    const twin = around.reduce((a, b) => (links.get(centre)!.get(b)!.strength > links.get(centre)!.get(a)!.strength ? b : a));
    const pair = [people[centre], people[twin]].sort((a, b) => a.t - b.t);
    groups.push({
      id: "", postIds: list.map((p) => p.id), accounts,
      how: ties.every((t) => t.written && !t.spoken) ? "written" : ties.every((t) => t.spoken && !t.written) ? "spoken" : "both",
      networks: [...new Set(list.map((p) => p.platform))] as Platform[],
      spread: Math.round((list.at(-1)!.t - list[0].t) / 1000),
      views: total(list.map((p) => p.views)),
      exhibit: [pair[0].id, pair[1].id],
    });
  }
  return groups.sort((a, b) => b.postIds.length - a.postIds.length || (b.views ?? 0) - (a.views ?? 0)).map((g, i) => ({ ...g, id: `group-${i + 1}` }));
}
