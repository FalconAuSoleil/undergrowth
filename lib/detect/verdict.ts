import type { Actor, Post, Root, Verdict } from "../types";

/** Below this, there are too few posts to say anything. */
const MIN = 40;
/**
 * Some publishers post about everything, fireworks included. Under this share, the headline does not mention them:
 * the connected posts are still counted and still shown.
 */
const NOTABLE = 0.06;

/**
 * Counts, never causes. The result says how many posts are connected. It does not say why, who started the story,
 * or that anyone is responsible. It also never becomes "x % of the internet": we look on purpose in some channels.
 */
export function judge(posts: Post[], roots: Root[], _actors: Actor[] = []): Verdict {
  const held = new Set(roots.flatMap((r) => r.postIds));
  const connected = held.size;
  const press = posts.filter((p) => p.platform === "press" && !held.has(p.id)).length;
  const separate = posts.length - connected - press;
  const all = separate + connected;
  const base = { separate, connected, press };

  if (all < MIN) return { ...base, kind: "thin", headline: "Too few posts to tell", sentence: `We found only ${all} posts. Try a bigger story.` };
  if (connected / all >= 0.5) return { ...base, kind: "connected", headline: "Many of these posts are connected", sentence: "Connected means the same text or the same publisher. That can be normal." };
  if (connected >= 5 && connected / all >= NOTABLE) return { ...base, kind: "mixed", headline: "Most posts are separate. Some are connected.", sentence: "Connected means the same text or the same publisher. It does not mean fake." };
  return { ...base, kind: "separate", headline: "Almost all posts are separate", sentence: "It looks like many different people, each with their own words." };
}
