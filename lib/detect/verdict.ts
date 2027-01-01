import type { Actor, Post, Root, Verdict } from "../types";

const n = (v: number) => v.toLocaleString("en-US");

/** Below this, a field is too thin to say anything. */
const MIN = 40;
/**
 * Influence networks publish about everything, fireworks included. A few of their posts in a field are background
 * noise: under this share, the story is still said to have grown on its own, and the wires are still shown.
 */
const LAID_ON_TOP = 0.06;

/**
 * The verdict never turns into "x % of the internet is fake": we look on purpose inside channels that are
 * known to feed influence networks, so they weigh more here than they do in real life. Counts are exact, shares are not.
 */
export function judge(posts: Post[], roots: Root[], actors: Actor[]): Verdict {
  const wired = new Set(roots.flatMap((r) => r.postIds));
  const planted = wired.size;
  const press = posts.filter((p) => p.platform === "press" && !wired.has(p.id)).length;
  const wild = posts.length - planted - press;
  const people = wild + planted;
  const base = { wild, planted, press };

  if (people < MIN) return { ...base, kind: "thin", headline: "Too early to tell", sentence: `Only ${people} posts match. That is not enough to tell grass from plastic.` };
  if (planted / people >= 0.5) {
    return { ...base, kind: "planted", headline: "Mostly plastic", sentence: `${n(planted)} of the ${n(people)} posts we found hang on shared wires. ${n(wild)} grew on their own.` };
  }
  if (planted >= 5 && planted / people >= LAID_ON_TOP) {
    const names = [...new Set(roots.map((r) => actors.find((a) => a.id === r.actorId)).filter((a) => a?.attribution === "documented").map((a) => a!.name))];
    return {
      ...base,
      kind: "overlaid",
      headline: "Real grass, with plastic laid on top",
      sentence: `${n(wild)} posts grew on their own. ${n(planted)} hang on shared wires${names.length ? `, some of them leading to ${names.slice(0, 2).join(" and ")}` : ""}.`,
    };
  }
  return { ...base, kind: "wild", headline: "This grew on its own", sentence: planted ? `${n(wild)} posts have their own roots. Only ${n(planted)} ${planted === 1 ? "hangs" : "hang"} on a shared wire.` : `${n(wild)} posts, and not one shared wire.` };
}
