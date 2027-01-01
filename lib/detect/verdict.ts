import type { Field, Verdict } from "../types";
import { big, total } from "../words";

/** Below this, there are too few posts to say anything. */
const MIN = 25;
/** Under this share, the headline does not mention the groups. They are still counted and still shown. */
const NOTABLE = 0.05;

/** Counts, never causes. It says how many posts share their words. It does not say why, or that anyone is responsible. */
export function judge(posts: Field["posts"], groups: Pick<Field["groups"][number], "postIds">[]): Verdict {
  const held = new Set(groups.flatMap((g) => g.postIds));
  const press = posts.filter((p) => p.platform === "press").length;
  const all = posts.length - press;
  const same = held.size;
  const base = { own: all - same, same, press };
  const views = total(posts.map((p) => p.views));
  const sentence = `We found ${all.toLocaleString("en-US")} ${all === 1 ? "post" : "posts"} on social networks.${views ? ` People watched them ${big(views)} times.` : ""}`;

  if (all < MIN) return { ...base, kind: "thin", headline: "Too few posts to tell", sentence };
  if (same / all >= 0.5) return { ...base, kind: "same", headline: "Many posts use the same words", sentence };
  if (same / all >= NOTABLE) return { ...base, kind: "mixed", headline: "Most people use their own words. Some share the same text.", sentence };
  return { ...base, kind: "own", headline: "People use their own words", sentence };
}
