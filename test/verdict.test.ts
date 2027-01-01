import { describe, expect, it } from "vitest";
import { judge } from "../lib/detect/verdict";
import { big, tiny } from "../lib/words";
import { post } from "./make";

const posts = (n: number, views: number | null = null) => Array.from({ length: n }, () => post({ views }));
const group = (ps: ReturnType<typeof posts>, n: number) => [{ postIds: ps.slice(0, n).map((p) => p.id) }];

describe("the result", () => {
  it("does not conclude from a handful of posts", () => expect(judge(posts(10), []).kind).toBe("thin"));
  it("follows the share of posts with the same words", () => {
    const ps = posts(100);
    expect(judge(ps, []).kind).toBe("own");
    expect(judge(ps, group(ps, 3)).kind).toBe("own");
    expect(judge(ps, group(ps, 12)).kind).toBe("mixed");
    expect(judge(ps, group(ps, 60)).kind).toBe("same");
  });
  it("counts every post once, and news apart", () => {
    const ps = [...posts(40), post({ platform: "press" })];
    expect(judge(ps, group(ps, 5))).toMatchObject({ own: 35, same: 5, press: 1 });
  });
  it("says how many times people watched", () => {
    expect(judge(posts(30, 100_000), []).sentence).toBe("We found 30 posts on social networks. People watched them 3 million times.");
    expect(judge(posts(30), []).sentence).toBe("We found 30 posts on social networks.");
  });
  it("writes big numbers as people say them", () => {
    expect([950, 12_400, 1_250_000, 48_213_004, 2_000_000_000].map(big)).toEqual(["950", "12,000", "1.3 million", "48 million", "2 billion"]);
    expect([950, 12_400, 1_250_000, 48_213_004].map(tiny)).toEqual(["950", "12K", "1.3M", "48M"]);
  });
});
