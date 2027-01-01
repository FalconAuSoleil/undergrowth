import type { Field, Platform, Verdict } from "../types";
import { big, total } from "../words";
import { percent, split } from "./impact";

/** Below this, there are too few posts to say anything about groups. */
const MIN = 25;

type Told = Pick<Field, "posts" | "groups">;

/** The same result as numbers, for the bar on the page. `part` is the share of the groups, from 0 to 1. */
export function measure(field: Told, network: Platform | null = null) {
  const { own, groups: held } = split(field, network);
  const all = [...own, ...held];
  const views = total(all.map((p) => p.views));
  const mine = views ? total(held.map((p) => p.views)) ?? 0 : held.length;
  const ids = new Set(held.map((p) => p.id));
  return {
    posts: all.length, views, thin: !network && all.length < MIN,
    part: all.length ? mine / (views || all.length) : 0, percent: percent(mine, views || all.length),
    warned: field.groups.filter((g) => g.level === "warning" && g.postIds.some((id) => ids.has(id))).length,
  };
}

/** The result, one short sentence at a time: how big it is, how much comes from groups, and what these groups look like. */
export function tell(field: Told, network: Platform | null = null): string[] {
  const { own, groups: held } = split(field, network);
  const all = [...own, ...held];
  const count = `${all.length.toLocaleString("en-US")} ${all.length === 1 ? "post" : "posts"}`;
  if (!network && all.length < MIN) return [`We found only ${count}. That is too few to look for groups.`];

  const views = total(all.map((p) => p.views));
  const ids = new Set(held.map((p) => p.id));
  const k = field.groups.filter((g) => g.postIds.some((id) => ids.has(id))).length;
  const warned = field.groups.filter((g) => g.level === "warning" && g.postIds.some((id) => ids.has(id))).length;
  const organised = field.groups.filter((g) => g.level === "organised" && g.postIds.some((id) => ids.has(id))).length;
  const look = warned ? `${k === 1 ? "This group" : warned === k ? "All of them" : warned === 1 ? "One of them" : `${warned} of them`} ${warned === 1 ? "shows" : "show"} warning signs.`
    : organised ? `${k === 1 ? "This group" : organised === k ? "All of them" : organised === 1 ? "One of them" : `${organised} of them`} ${organised === 1 ? "looks" : "look"} organised.` : "";
  const share = views ? `${percent(total(held.map((p) => p.views)), views)} of these views` : `${percent(held.length, all.length)} of these posts`;
  return [
    views ? `${count}, ${big(views)} views.` : `${count}.`,
    k ? `${share[0].toUpperCase()}${share.slice(1)} come from ${k === 1 ? "one group" : `${k} groups`} of accounts that post the same thing.` : "We found no group of accounts that post the same thing.",
    look,
  ].filter(Boolean);
}

/** Counts, never causes: not who, and not why. */
export function judge(field: Told): Verdict {
  const { own, groups } = split(field);
  const all = own.length + groups.length;
  return { kind: all < MIN ? "thin" : field.groups.length ? "groups" : "none", sentence: tell(field).join(" "), own: own.length, same: groups.length, press: field.posts.length - all };
}
