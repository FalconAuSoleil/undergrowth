import type { Post } from "../types";
import { adjust, asFastAs, combined, type Reaction, REACTION } from "./luck";
import { overlaps, shingles, words } from "./text";

export interface SyncLink {
  a: string;
  b: string;
  /** Distinct texts both accounts published, with the delay between the two copies. */
  hits: { x: Post; y: Post; gap: number }[];
  /** Adjusted for the number of pairs tested. */
  luck: number;
}

export interface SyncGroup {
  outlets: string[];
  links: SyncLink[];
  posts: Post[];
}

const MAX_GAP = 24 * 3600;
const FDR = 0.01;

const isPrivate = (p: Post) => !p.authorIsPublic;

/**
 * Finds accounts that publish the same words at a pace ordinary people do not reach.
 *
 * What is deliberately NOT evidence:
 *  - press articles: newsrooms print the same wire within minutes, that is their job;
 *  - two people sharing the same headline: the share button wrote it, not them;
 *  - the same text on Bluesky and Mastodon: one person cross-posting;
 *  - accounts that declare themselves automated: nothing is hidden.
 */
export function findSync(posts: Post[], reaction: Reaction = REACTION): { groups: SyncGroup[]; tested: number } {
  const headlines = new Set<string>();
  for (const p of posts) if (p.platform === "press") for (const s of shingles(words(p.text))) headlines.add(s);

  const pool = posts.filter((p) => p.preciseTime && p.platform !== "press" && !p.declaredBot);
  const isHeadline = pool.map((p) => {
    const s = [...shingles(words(p.text))];
    return s.length > 0 && s.filter((x) => headlines.has(x)).length / s.length > 0.6;
  });

  const pairs = new Map<string, { a: string; b: string; hits: SyncLink["hits"] }>();
  const same: [Post, Post][] = [];
  for (const o of overlaps(pool)) {
    const [x, y] = pool[o.a].t <= pool[o.b].t ? [pool[o.a], pool[o.b]] : [pool[o.b], pool[o.a]];
    if (x.author === y.author) continue;
    const gap = (y.t - x.t) / 1000;
    if (gap > MAX_GAP) continue;
    if (isPrivate(x) && isPrivate(y)) {
      if (x.platform !== y.platform) continue;
      if (isHeadline[o.a] || isHeadline[o.b]) continue;
      if (x.links.some((l) => y.links.includes(l))) continue;
    }
    same.push([x, y]);
    const [a, b] = [x.author, y.author].sort();
    const key = `${a}|${b}`;
    (pairs.get(key) ?? pairs.set(key, { a, b, hits: [] }).get(key)!).hits.push({ x, y, gap });
  }

  // Two questions, one correction for both: do these two keep doing it, and did this crowd do it all at once?
  const list = [...pairs.values()].map((p) => ({ ...p, hits: distinct(p.hits) }));
  const crowds = crowdsOf(same);
  const adjusted = adjust([
    // Every shared text counts, slow ones included: keeping only the fast ones would fake significance.
    ...list.map((p) => combined(p.hits.map((h) => asFastAs(h.gap, reaction)))),
    // Delay of each account behind the first one. A text that goes viral spreads over hours and passes.
    ...crowds.map((c) => combined(c.slice(1).map((p) => asFastAs((p.t - c[0].t) / 1000, reaction)))),
  ]);
  const links = list
    .map((p, i): SyncLink => ({ ...p, luck: adjusted[i] }))
    .filter((l) => l.luck <= FDR && median(l.hits.map((h) => h.gap)) <= 900)
    // One coincidence between two private people is never enough to say anything about them.
    .filter((l) => l.hits.length >= 2 || l.hits.every((h) => h.x.authorIsPublic && h.y.authorIsPublic));
  crowds.forEach((c, i) => {
    const luck = adjusted[list.length + i];
    if (luck > FDR || c.length < (c.some(isPrivate) ? 4 : 3)) return;
    for (const p of c.slice(1)) {
      const gap = (p.t - c[0].t) / 1000;
      if (gap <= 900) links.push({ a: c[0].author, b: p.author, hits: [{ x: c[0], y: p, gap }], luck });
    }
  });
  return { groups: components(links), tested: list.length + crowds.length };
}

/** One text published three times is one event, not three. */
function distinct(hits: SyncLink["hits"]): SyncLink["hits"] {
  const kept: SyncLink["hits"] = [];
  for (const h of [...hits].sort((p, q) => p.gap - q.gap)) {
    if (!kept.some((k) => k.x.id === h.x.id || k.y.id === h.y.id || overlaps([{ author: "a", text: k.x.text }, { author: "b", text: h.x.text }]).length)) kept.push(h);
  }
  return kept;
}

/** Groups posts that carry the same text, and keeps the first copy of each account, in order. */
function crowdsOf(same: [Post, Post][]): Post[][] {
  const group = new Map<string, string>();
  const byId = new Map<string, Post>();
  const find = (x: string): string => (group.get(x) === undefined || group.get(x) === x ? x : find(group.get(x)!));
  for (const [x, y] of same) {
    byId.set(x.id, x).set(y.id, y);
    group.set(find(x.id), find(y.id));
  }
  const sets = new Map<string, Post[]>();
  for (const p of byId.values()) (sets.get(find(p.id)) ?? sets.set(find(p.id), []).get(find(p.id))!).push(p);
  return [...sets.values()]
    .map((s) => s.sort((p, q) => p.t - q.t).filter((p, i, all) => all.findIndex((o) => o.author === p.author) === i))
    .filter((s) => s.length >= 3);
}

export const median = (v: number[]): number => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0;
};

function components(links: SyncLink[]): SyncGroup[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const p = parent.get(x) ?? x;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  for (const l of links) parent.set(find(l.a), find(l.b));
  const groups = new Map<string, SyncLink[]>();
  for (const l of links) (groups.get(find(l.a)) ?? groups.set(find(l.a), []).get(find(l.a))!).push(l);
  return [...groups.values()]
    .map((ls) => ({
      outlets: [...new Set(ls.flatMap((l) => [l.a, l.b]))].sort(),
      links: ls,
      posts: [...new Map(ls.flatMap((l) => l.hits.flatMap((h) => [h.x, h.y])).map((p) => [p.id, p])).values()],
    }))
    .sort((p, q) => q.posts.length - p.posts.length);
}
