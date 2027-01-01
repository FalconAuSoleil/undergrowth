import { describe, expect, it } from "vitest";
import { judge } from "../lib/detect/verdict";
import { big, tiny } from "../lib/words";
import { post } from "./make";

const posts = (n: number, views: number | null = null) => Array.from({ length: n }, () => post({ views }));
const group = (ps: ReturnType<typeof posts>, hour = 1) => ({ postIds: ps.map((p) => p.id), signs: { hour, rush: hour > 2, again: 0, repeat: 0 } });

describe("the result", () => {
  it("does not conclude from a handful of posts", () => expect(judge(posts(10), []).kind).toBe("thin"));
  it("says when there is no group", () => expect(judge(posts(30), [])).toMatchObject({ kind: "none", headline: "We found no group here", sentence: "All 30 posts use their own words." }));
  it("gives the size of the groups, and tells a shared text from accounts that work together", () => {
    const ps = posts(100, 100_000);
    expect(judge(ps, [group(ps.slice(0, 4))])).toMatchObject({ own: 96, same: 4, headline: "One group shares the same text", sentence: "It has 400,000 views, 4% of the story." });
    expect(judge(ps, [group(ps.slice(0, 4), 4)]).sentence).toBe("It has 400,000 views, 4% of the story. Its accounts seem to work together.");
    expect(judge(ps, [group(ps.slice(0, 4), 4), group(ps.slice(10, 16))])).toMatchObject({ headline: "2 groups share the same texts", sentence: "They have 1 million views, 10% of the story. In one of them, the accounts seem to work together." });
  });
  it("counts posts when there are no views, and keeps news apart", () => {
    const ps = [...posts(40), post({ platform: "press" })];
    expect(judge(ps, [group(ps.slice(0, 5))])).toMatchObject({ own: 35, same: 5, press: 1, sentence: "It made 5 of 40 posts." });
  });
  it("writes big numbers as people say them", () => {
    expect([950, 12_400, 1_250_000, 48_213_004, 2_000_000_000].map(big)).toEqual(["950", "12,000", "1.3 million", "48 million", "2 billion"]);
    expect([950, 12_400, 1_250_000, 48_213_004].map(tiny)).toEqual(["950", "12K", "1.3M", "48M"]);
  });
});
