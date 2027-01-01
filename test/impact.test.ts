import { describe, expect, it } from "vitest";
import { busiestHour, levelOf, percent, signsOf, split, weigh } from "../lib/detect/impact";
import { proven } from "../lib/gemini/explainer";
import type { Signs, TacticKind } from "../lib/types";
import { post } from "./make";

const M = 60_000;
const T = Date.UTC(2026, 9, 17, 18, 0, 5);

describe("the weight of a group", () => {
  it("is counted apart from the people on their own, network by network", () => {
    const posts = [post({ views: 900 }), post({ views: 100, platform: "youtube" }), post({ views: 50, platform: "youtube" }), post({ platform: "press" })];
    const field = { posts, groups: [{ postIds: [posts[1].id] }] as never };
    const all = split(field);
    expect([weigh(all.own).views, weigh(all.groups).views]).toEqual([950, 100]);
    const one = split(field, "youtube");
    expect([one.own.length, one.groups.length]).toEqual([1, 1]);
  });
  it("says what accounts did besides sharing a text", () => {
    const a = [post({ who: "x", t: T }), post({ who: "y", t: T + 5 * M }), post({ who: "z", t: T + 9 * M }), post({ who: "x", t: T + 900 * M })];
    const b = [post({ who: "x" }), post({ who: "y" }), post({ who: "q" })];
    const ids = (l: typeof a) => ({ postIds: l.map((p) => p.id) });
    expect(signsOf(ids(a), [ids(a), ids(b)], [...a, ...b])).toMatchObject({ hour: 3, again: 2, repeat: 1, fresh: 0, hidden: 0, after: null });
    expect(signsOf(ids(a), [ids(a)], a).again).toBe(0);
  });
  it("does not take a busy evening for a group that acts at once", () => {
    const slow = Array.from({ length: 60 }, (_, i) => post({ t: T + i * 120 * M }));
    const busy = Array.from({ length: 60 }, (_, i) => post({ t: T + i * M }));
    const mine = Array.from({ length: 5 }, (_, i) => post({ t: T + (10 + i) * M }));
    const g = { postIds: mine.map((p) => p.id) };
    expect(signsOf(g, [g], [...slow, ...mine]).rush).toBe(true);
    expect(signsOf(g, [g], [...busy, ...mine]).rush).toBe(false);
  });
  it("sees new accounts, disguised words, and how many posts came later", () => {
    const day = 86_400_000;
    const mine = [1, 2, 3].map((i) => post({ t: T + i * M, born: T - i * 10 * day, text: i < 3 ? "the pоlice lied" : "the police lied" }));
    const later = Array.from({ length: 16 }, (_, i) => post({ t: T + (i < 4 ? -60 : 60) * M }));
    const g = { postIds: mine.map((p) => p.id) };
    const themes = [{ id: "1", title: "", postIds: [...mine, ...later].map((p) => p.id) }];
    expect(signsOf(g, [g], [...mine, ...later], themes)).toMatchObject({ fresh: 3, hidden: 2, after: 0.75 });
  });
  it("finds the busiest hour, and ignores dates without a time", () => {
    expect(busiestHour([0, 10, 59, 61, 300].map((x) => ({ t: T + x * M })))).toBe(3);
    expect(busiestHour(Array.from({ length: 9 }, () => ({ t: Date.UTC(2026, 9, 17) })))).toBe(0);
  });
  it("writes small shares honestly", () => expect([percent(1, 1000), percent(0, 10), percent(52, 1000), percent(null, null)]).toEqual(["less than 1%", "0%", "5%", "0%"]));
});

describe("the level of a group", () => {
  const calm = { hour: 1, rush: false, again: 0, repeat: 0, fresh: 0, hidden: 0, voices: 0, listed: 0, after: null };
  const level = (s: Partial<Signs>, ...kinds: TacticKind[]) => levelOf({ ...calm, ...s }, kinds.map((kind) => ({ kind, quote: "" })), 6, 6);
  it("is ordinary when accounts only share a text, whatever the text says", () => expect([level({}), level({}, "violence"), level({ repeat: 1 }, "hate"), level({ fresh: 2 })]).toEqual(["shared", "shared", "shared", "shared"]));
  it("looks organised when they also act together, like a union that calls to a march", () => expect([level({ rush: true }), level({ again: 2 }, "hurry"), level({ repeat: 2 }, "secret")]).toEqual(["organised", "organised", "organised"]));
  it("shows warning signs when something more is wrong", () => expect([level({ rush: true }, "violence"), level({ again: 2 }, "personal"), level({ fresh: 4 }), level({ hidden: 5 })]).toEqual(["warning", "warning", "warning", "warning"]));
});

describe("what Gemini says about a text", () => {
  const posts = [{ text: "Share this before they delete it, @someone!", heard: "I saw it with my own eyes" }];
  it("is thrown away without a quote that is really in the posts", () => {
    expect(proven([{ kind: "hurry", quote: "share this before they DELETE it" }, { kind: "violence", quote: "burn it all down" }, { kind: "personal", quote: "saw it with my own eyes" }, { kind: "fear", quote: "it" }], posts).map((t) => t.kind)).toEqual(["hurry", "personal"]);
  });
});
