import { describe, expect, it } from "vitest";
import { busiestHour, percent, remaining, signsOf, together, weigh } from "../lib/detect/impact";
import { post } from "./make";

describe("the weight of a group", () => {
  it("is what disappears when its posts are removed", () => {
    const posts = [post({ views: 900 }), post({ views: 100, platform: "youtube" }), post({ views: 50, platform: "youtube" })];
    const field = { posts, groups: [{ postIds: [posts[1].id] }] as never };
    expect(weigh(remaining(field, null, false)).views).toBe(1050);
    expect(weigh(remaining(field, null, true)).views).toBe(950);
    expect(weigh(remaining(field, "youtube", true))).toMatchObject({ posts: 1, views: 50 });
  });
  it("says what accounts did besides sharing a text", () => {
    const m = 60_000;
    const a = [post({ who: "x", t: 0 }), post({ who: "y", t: 5 * m }), post({ who: "z", t: 9 * m }), post({ who: "x", t: 900 * m })];
    const b = [post({ who: "x" }), post({ who: "y" }), post({ who: "q" })];
    const ids = (l: typeof a) => ({ postIds: l.map((p) => p.id) });
    const [ga, gb] = [ids(a), ids(b)];
    expect(signsOf(ga, [ga, gb], [...a, ...b])).toEqual({ hour: 3, rush: false, again: 2, repeat: 1 });
    expect(signsOf(ga, [ga], a).again).toBe(0);
  });
  it("does not take a busy evening for a group that acts at once", () => {
    const m = 60_000;
    const slow = Array.from({ length: 60 }, (_, i) => post({ t: i * 120 * m }));
    const busy = Array.from({ length: 60 }, (_, i) => post({ t: i * m }));
    const mine = Array.from({ length: 5 }, (_, i) => post({ t: 10 * m + i * m }));
    const g = { postIds: mine.map((p) => p.id) };
    expect(signsOf(g, [g], [...slow, ...mine]).rush).toBe(true);
    expect(signsOf(g, [g], [...busy, ...mine]).rush).toBe(false);
  });
  it("needs more than a shared text to say that accounts work together", () => {
    const g = (rush: boolean, again = 0, repeat = 0) => together({ signs: { hour: 3, rush, again, repeat } });
    expect([g(false), g(true), g(false, 2), g(false, 0, 1), g(false, 0, 2)]).toEqual([false, true, true, false, true]);
  });
  it("finds the busiest hour", () => {
    const m = 60_000;
    expect(busiestHour([0, 10, 59, 61, 300].map((x) => ({ t: x * m })))).toBe(3);
    expect(busiestHour([])).toBe(0);
  });
  it("writes small shares honestly", () => expect([percent(1, 1000), percent(0, 10), percent(52, 1000), percent(null, null)]).toEqual(["less than 1%", "0%", "5%", "0%"]));
});
