import type { Found, Group, Pair, Platform, Tie } from "../types";
import { sameRecording } from "./rhythm";
import { overlaps, rows } from "./text";
import { total } from "../words";

/** A caption and a speech are long enough to compare from this many words. */
const WRITTEN = { words: 8, shared: 0.8 };
/** People who read the same text aloud skip words, and no transcript is perfect: longer texts, looser match. */
const SPOKEN = { words: 30, shared: 0.6 };
/** Two people with the same sentence is a coincidence or a couple of friends. Three is a pattern worth showing. */
export const PEOPLE = 3;

export type Draft = Omit<Group, "name" | "does" | "why" | "signs" | "tactics" | "level" | "more" | "source">;

const KINDS: Tie[] = ["written", "spoken", "video", "reworded", "tags"];

/** What the code cannot see alone, and that Gemini checked pair by pair. */
export interface Seen { video?: Pair[]; reworded?: Pair[]; searched?: string[] }

/**
 * Finds groups of posts from different people that share the same words, the same video or the same row of hashtags.
 * Fixed rules decide: the same posts and the same answers always give the same groups.
 * Newspapers are left out. They print the same agency reports every day, and everybody knows it.
 */
export function findGroups(posts: Found[], seen: Seen = {}): Draft[] {
  const people = posts.filter((p) => p.platform !== "press");
  const links = new Map<number, Map<number, { kinds: Set<Tie>; strength: number }>>();
  const join = (a: number, b: number, kind: Tie, strength: number) => {
    // Posting your own text twice is not two people.
    if (people[a].who === people[b].who) return;
    for (const [x, y] of [[a, b], [b, a]]) {
      const m = links.get(x) ?? links.set(x, new Map()).get(x)!;
      const l = m.get(y) ?? m.set(y, { kinds: new Set(), strength: 0 }).get(y)!;
      l.kinds.add(kind);
      l.strength = Math.max(l.strength, strength);
    }
  };
  for (const o of overlaps(people.map((p) => ({ author: p.who, text: p.text })), WRITTEN.words, WRITTEN.shared)) join(o.a, o.b, "written", o.jaccard);
  for (const o of overlaps(people.map((p) => ({ author: p.who, text: p.heard ?? "" })), SPOKEN.words, SPOKEN.shared, 0.3)) {
    const [a, b] = [people[o.a], people[o.b]];
    // One sound that people pick in the app is a trend, not a text that several people read.
    const picked = !(a.sound && b.sound && a.sound !== b.sound);
    if (!(picked && sameRecording(a.beats, b.beats))) join(o.a, o.b, "spoken", o.jaccard);
  }

  const at = new Map(people.map((p, i) => [p.id, i]));
  for (const kind of ["video", "reworded"] as const) for (const { a, b, p } of seen[kind] ?? []) {
    const [x, y] = [at.get(a), at.get(b)];
    if (x !== undefined && y !== undefined) join(x, y, kind, p / 2);
  }
  const row = new Map<string, number[]>();
  rows(people.map((p) => p.text), seen.searched).forEach((r, i) => { if (r) (row.get(r) ?? row.set(r, []).get(r)!).push(i); });
  for (const l of row.values()) l.forEach((a, i) => l.slice(i + 1).forEach((b) => join(a, b, "tags", 0.4)));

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
      how: KINDS.map((k) => ({ k, n: ties.filter((t) => t.kinds.has(k)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n).map((x) => x.k),
      networks: [...new Set(list.map((p) => p.platform))] as Platform[],
      spread: Math.round((list.at(-1)!.t - list[0].t) / 1000),
      views: total(list.map((p) => p.views)),
      exhibit: [pair[0].id, pair[1].id],
    });
  }
  return groups.sort((a, b) => b.postIds.length - a.postIds.length || (b.views ?? 0) - (a.views ?? 0)).map((g, i) => ({ ...g, id: `group-${i + 1}` }));
}
