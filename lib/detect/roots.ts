import registry from "../../data/actors.json" with { type: "json" };
import watchlist from "../../data/watchlist.json" with { type: "json" };
import type { Actor, Post, Reference, Root } from "../types";
import { findSync, median, type SyncGroup } from "./sync";
import { overlaps } from "./text";
import { duration } from "../duration";
import { type Reaction, REACTION } from "./luck";

interface Entry {
  id: string;
  name: string;
  kind: string;
  note: string;
  domains: string[];
  channels: string[];
  references: Reference[];
}

const ENTRIES = registry.actors as Entry[];
const WATCHED = new Set(Object.values(watchlist.channels).flat().map((c) => c.toLowerCase()));
const CHECKFIRST: Reference = { title: "Channels republished by the Pravda network", publisher: "CheckFirst", url: watchlist.url };

/** The documented actor behind a public outlet, or null. Exact match on the domain or the channel, never on the content. */
export function ownerOf(author: string): Entry | null {
  const a = author.toLowerCase();
  const channel = a.startsWith("t.me/") ? a.slice(5) : null;
  return (
    ENTRIES.find((e) =>
      channel !== null ? e.channels.some((c) => c.toLowerCase() === channel) : e.domains.some((d) => a === d || a.endsWith(`.${d}`)),
    ) ?? null
  );
}

const isWatched = (author: string) => author.startsWith("t.me/") && WATCHED.has(author.slice(5).toLowerCase());

const times = (n: number) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

export interface Relay {
  copy: Post;
  source: Post;
  gap: number;
}

/** A site article that names a channel as its source, matched with the very post it copied. */
export function findRelays(posts: Post[]): Relay[] {
  const sites = posts.filter((p) => p.platform === "site");
  const channels = posts.filter((p) => p.platform === "telegram");
  const both = [...sites, ...channels];
  const best = new Map<string, Relay>();
  for (const o of overlaps(both, 6, 0.6)) {
    const [s, c] = o.a < sites.length ? [both[o.a], both[o.b]] : [both[o.b], both[o.a]];
    if (s.platform !== "site" || c.platform !== "telegram") continue;
    const gap = (s.t - c.t) / 1000;
    const cited = s.links.some((l) => l.toLowerCase().startsWith(c.author.toLowerCase()));
    if (!cited || gap < 0 || gap > 86_400) continue;
    if (!best.has(s.id) || best.get(s.id)!.gap > gap) best.set(s.id, { copy: s, source: c, gap });
  }
  return [...best.values()];
}

/** The pair to put on the card: among the typical or faster ones, the one most about the story. */
function example<T>(list: T[], first: (x: T) => Post, gap: (x: T) => number, about: (text: string) => number): T | undefined {
  if (!list.length) return undefined;
  const typical = median(list.map(gap));
  return list.filter((x) => gap(x) <= typical).sort((a, b) => about(first(b).text) - about(first(a).text) || gap(a) - gap(b))[0];
}

/** Turns measurements into junction boxes. A post belongs to one box only, the strongest evidence first. */
export function findRoots(posts: Post[], reaction: Reaction = REACTION, about: (text: string) => number = () => 0): { roots: Root[]; actors: Actor[]; tested: number } {
  const { groups, tested } = findSync(posts, reaction);
  const relays = findRelays(posts);
  const relayed = new Map<string, number>();
  for (const r of relays) relayed.set(r.source.author, (relayed.get(r.source.author) ?? 0) + 1);

  const roots: Root[] = [];
  const actors = new Map<string, Actor>();
  const taken = new Set<string>();
  const claim = (list: Post[]) => list.filter((p) => !taken.has(p.id) && taken.add(p.id)).map((p) => p.id);
  const documented = (e: Entry): string => {
    actors.set(e.id, { id: e.id, name: e.name, attribution: "documented", note: e.note, references: e.references });
    return e.id;
  };

  for (const g of groups) {
    const id = `sync-${roots.length + 1}`;
    const hits = g.links.flatMap((l) => l.hits);
    const gaps = hits.map((h) => h.gap);
    const show = example(hits, (h) => h.x, (h) => h.gap, about)!;
    const repeats = new Set(hits.map((h) => h.x.id)).size;
    roots.push({
      id,
      kind: "sync",
      postIds: claim(g.posts),
      outlets: g.outlets,
      copies: [],
      actorId: actorFor(g, id, relayed, documented, actors),
      evidence:
        `${g.outlets.length} ${g.posts[0].platform === "site" ? "websites" : g.posts[0].authorIsPublic ? "channels" : "accounts"} posted the same text ${times(repeats)}, ` +
        (median(gaps) < 1 ? "in the same second." : `usually ${duration(median(gaps))} apart.`),
      gapSeconds: Math.round(median(gaps)),
      repeats,
      luck: Math.min(...g.links.map((l) => l.luck)),
      exhibit: [show.x.id, show.y.id],
      reach: { views: null, viewed: 0, linkedBy: 0 },
    });
  }

  const byHost = new Map<string, Post[]>();
  for (const p of posts) if (p.platform === "site" || p.platform === "telegram" || p.platform === "press") {
    const e = ownerOf(p.author);
    if (e && !taken.has(p.id)) (byHost.get(e.id) ?? byHost.set(e.id, []).get(e.id)!).push(p);
  }
  for (const [entryId, list] of byHost) {
    const e = ENTRIES.find((x) => x.id === entryId)!;
    const mine = relays.filter((r) => list.includes(r.copy));
    const outlets = [...new Set(list.map((p) => p.author))].sort();
    const show = example(mine, (r) => r.source, (r) => r.gap, about);
    roots.push({
      id: `${e.id}-own`,
      kind: mine.length ? "relay" : e.kind === "state" ? "state" : "network",
      // Only the copies hang on this wire. A copied channel keeps its own roots, unless it is documented itself.
      postIds: claim(list),
      outlets,
      copies: [...new Set(mine.map((r) => r.source.author))].filter((a) => ownerOf(a)?.id !== e.id).sort(),
      actorId: documented(e),
      evidence: mine.length
        ? `${mine.length} ${mine.length === 1 ? "article repeats a Telegram post and links to it" : "articles repeat Telegram posts and link to them"}. Half were online within ${duration(median(mine.map((r) => r.gap)))}.`
        : `${list.length} ${list.length === 1 ? "post was" : "posts were"} published by ${outlets.length === 1 ? outlets[0] : `${outlets.length} outlets of the same publisher`}.`,
      gapSeconds: mine.length ? Math.round(median(mine.map((r) => r.gap))) : null,
      repeats: mine.length,
      luck: null,
      exhibit: show ? [show.source.id, show.copy.id] : null,
      reach: { views: null, viewed: 0, linkedBy: 0 },
    });
  }
  return { roots: roots.filter((r) => r.postIds.length > 0), actors: [...actors.values()], tested };
}

function actorFor(g: SyncGroup, id: string, relayed: Map<string, number>, documented: (e: Entry) => string, actors: Map<string, Actor>): string {
  const owners = g.outlets.map(ownerOf);
  // Every outlet has to be documented for the whole group to be.
  if (owners.every((o) => o && o.id === owners[0]?.id)) return documented(owners[0]!);

  const fed = g.outlets.filter((o) => relayed.has(o) || isWatched(o));
  if (fed.length || owners.some(Boolean)) {
    const known = owners.find(Boolean);
    actors.set(`near-${id}`, {
      id: `near-${id}`,
      name: "Channels that are often reposted",
      attribution: "behaviour",
      note:
        (fed.length ? `The Pravda websites often repost ${fed.join(", ")}.` : `These posts appear together with posts from ${known!.name}.`) +
        " We do not know who runs the channels.",
      references: [CHECKFIRST],
    });
    return `near-${id}`;
  }
  actors.set(`unknown-${id}`, {
    id: `unknown-${id}`,
    name: "Accounts with the same text",
    attribution: "unknown",
    note: "We do not know who runs these accounts. It can be a club, a shared tool, or one person with several accounts.",
    references: [],
  });
  return `unknown-${id}`;
}
