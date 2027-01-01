import { describe, expect, it } from "vitest";
import { judge, measure, tell } from "../lib/detect/verdict";
import type { Group, Level } from "../lib/types";
import { big, tiny } from "../lib/words";
import { post } from "./make";

const posts = (n: number, views: number | null = null) => Array.from({ length: n }, () => post({ views }));
const group = (ps: ReturnType<typeof posts>, level: Level = "shared") => ({ postIds: ps.map((p) => p.id), level }) as Group;

describe("the result", () => {
  it("does not conclude from a handful of posts", () => expect(judge({ posts: posts(10), groups: [] })).toMatchObject({ kind: "thin", sentence: "We found only 10 posts. That is too few to look for groups." }));
  it("says how big it is, and how much comes from groups", () => {
    const ps = posts(100, 100_000);
    expect(judge({ posts: ps, groups: [] })).toMatchObject({ kind: "none", own: 100, same: 0, sentence: "100 posts, 10 million views. We found no group of accounts that post the same thing." });
    expect(judge({ posts: ps, groups: [group(ps.slice(0, 4))] })).toMatchObject({ kind: "groups", own: 96, same: 4, sentence: "100 posts, 10 million views. 4% of these views come from one group of accounts that post the same thing." });
    expect(tell({ posts: ps, groups: [group(ps.slice(0, 4)), group(ps.slice(10, 16))] })[1]).toContain("10% of these views come from 2 groups of accounts");
  });
  it("counts posts when there are no views, and keeps news apart", () => {
    const ps = [...posts(40), post({ platform: "press" })];
    expect(judge({ posts: ps, groups: [group(ps.slice(0, 5))] })).toMatchObject({ own: 35, same: 5, press: 1, sentence: "40 posts. 13% of these posts come from one group of accounts that post the same thing." });
  });
  it("ends with the most serious level it found", () => {
    const ps = posts(100, 1000);
    const end = (...l: Level[]) => tell({ posts: ps, groups: l.map((v, i) => group(ps.slice(i * 5, i * 5 + 5), v)) })[2] ?? "";
    expect([end("shared"), end("organised"), end("shared", "organised"), end("organised", "warning"), end("warning", "warning", "shared"), end("warning", "warning"), end("warning")])
      .toEqual(["", "This group looks organised.", "One of them looks organised.", "One of them shows warning signs.", "2 of them show warning signs.", "All of them show warning signs.", "This group shows warning signs."]);
  });
  it("counts one network alone", () => {
    const ps = [...posts(30, 1000), post({ platform: "youtube", views: 500 })];
    expect(tell({ posts: ps, groups: [group(ps.slice(0, 5))] }, "youtube").join(" ")).toBe("1 post, 500 views. We found no group of accounts that post the same thing.");
  });
  it("writes big numbers as people say them", () => {
    expect([950, 12_400, 1_250_000, 48_213_004, 2_000_000_000].map(big)).toEqual(["950", "12,000", "1.3 million", "48 million", "2 billion"]);
    expect([950, 12_400, 1_250_000, 48_213_004].map(tiny)).toEqual(["950", "12K", "1.3M", "48M"]);
  });
  it("gives the bar the same numbers as the sentence", () => {
    const ps = posts(100, 100_000);
    const f = { posts: ps, groups: [group(ps.slice(0, 4), "warning"), group(ps.slice(10, 16))] };
    expect(measure(f).slices.map((x) => [x.kind, x.percent])).toEqual([["warning", "4%"], ["groups", "6%"], ["own", "90%"]]);
    expect(measure(f).slices.reduce((v, x) => v + x.part, 0)).toBeCloseTo(1);
    expect(tell(f)[1]).toContain("10%");
    expect(measure({ posts: [], groups: [] })).toMatchObject({ slices: [], thin: true });
  });
});
