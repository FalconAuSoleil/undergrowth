import type { Field, Group, Verdict } from "../types";
import { big, total } from "../words";
import { percent, together } from "./impact";

/** Below this, there are too few posts to say anything. */
const MIN = 25;

/** Counts, never causes. Are there groups, how large are they, and how much of the story is theirs? Not who, and not why. */
export function judge(posts: Field["posts"], groups: Pick<Group, "postIds" | "signs">[]): Verdict {
  const held = new Set(groups.flatMap((g) => g.postIds));
  const social = posts.filter((p) => p.platform !== "press");
  const all = social.length;
  const same = held.size;
  const base = { own: all - same, same, press: posts.length - all };
  if (all < MIN) return { ...base, kind: "thin", headline: "Too few posts to tell", sentence: `We found only ${all} ${all === 1 ? "post" : "posts"}. Try a bigger story.` };
  if (!groups.length) return { ...base, kind: "none", headline: "We found no group here", sentence: `All ${all} posts use their own words.` };

  const views = total(social.filter((p) => held.has(p.id)).map((p) => p.views));
  const k = groups.length;
  const close = groups.filter(together).length;
  const size = views ? `They have ${big(views)} views, ${percent(views, total(social.map((p) => p.views)))} of the story.` : `They made ${same} of ${all} posts.`;
  const signs = !close ? "" : close === k ? (k === 1 ? " Its accounts seem to work together." : " Their accounts seem to work together.") : ` In ${close === 1 ? "one" : close} of them, the accounts seem to work together.`;
  return { ...base, kind: "groups", headline: k === 1 ? "One group shares the same text" : `${k} groups share the same texts`, sentence: `${k === 1 ? size.replace("They have", "It has").replace("They made", "It made") : size}${signs}` };
}
