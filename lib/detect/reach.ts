import type { Field, Post, Root } from "../types";

/** "12.3K" as Telegram prints it. */
export const count = (s: string | undefined): number | undefined => {
  const m = s?.trim().match(/^([\d.]+)([KM]?)$/);
  return m ? Math.round(Number(m[1]) * (m[2] === "K" ? 1e3 : m[2] === "M" ? 1e6 : 1)) : undefined;
};

/** True when a link goes to this exact site (or one of its subdomains), or to this exact channel. */
export function goesTo(link: string, outlet: string): boolean {
  const [host, channel] = link.toLowerCase().split("/");
  const [site, name] = outlet.toLowerCase().split("/");
  return name !== undefined ? host === site && channel === name : host === site || host.endsWith(`.${site}`);
}

/**
 * How far did it go? Two public numbers, and nothing estimated: the views a channel shows, and the personal
 * posts of this field that link to these outlets. Must run before links are removed from the posts.
 */
export function measureReach(posts: Post[], roots: Root[]): { roots: Root[]; reach: Field["reach"] } {
  const held = new Set(roots.flatMap((r) => r.postIds));
  const byId = new Map(posts.map((p) => [p.id, p]));
  const people = posts.filter((p) => !p.authorIsPublic && !held.has(p.id));
  const sum = (list: Post[], k: "views" | "reactions") => {
    const known = list.map((p) => p.seen?.[k]).filter((v): v is number => v !== undefined);
    return known.length ? known.reduce((a, b) => a + b, 0) : null;
  };
  return {
    reach: { people: people.length, reactions: sum(people, "reactions") },
    roots: roots.map((r) => {
      const mine = r.postIds.map((id) => byId.get(id)).filter((p): p is Post => !!p);
      return { ...r, reach: { views: sum(mine, "views"), viewed: mine.filter((p) => p.seen?.views !== undefined).length, linkedBy: people.filter((p) => p.links.some((l) => r.outlets.some((o) => goesTo(l, o)))).length } };
    }),
  };
}
