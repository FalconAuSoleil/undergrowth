import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { height, HEIGHT_GLSL, layout, R, reachOf, signed } from "../world/layout";
import type { Field } from "../lib/types";
import { sample } from "./field";

const prepared = readdirSync("public/cases").filter((f) => f !== "index.json").map((f) => JSON.parse(readFileSync(`public/cases/${f}`, "utf8")) as Field);
describe.each([sample(), ...prepared].map((f) => [f.slug, f] as const))("island of %s", (_, field) => {
  const l = layout(field);
  const all = [...l.own, ...l.press, ...l.tulips];
  it("plants every post exactly once, inside the island", () => {
    expect(all.length).toBe(field.posts.length);
    expect(new Set(all.map((s) => s.post.id)).size).toBe(all.length);
    for (const s of all) expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(R * 1.02);
  });
  it("keeps tulips for posts with the same words only", () => {
    const same = new Set(field.groups.flatMap((g) => g.postIds));
    expect(l.tulips.every((t) => same.has(t.post.id))).toBe(true);
    expect([...l.own, ...l.press].some((t) => same.has(t.post.id))).toBe(false);
  });
  it("is the same island every time", () => expect(layout(field).tulips[1]).toEqual(l.tulips[1]));
  it("puts the name of each theme in its own garden", () => {
    for (const p of l.plots) {
      const near = [...all].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 5);
      expect(near.filter((s) => field.themes.find((t) => t.id === p.id)!.postIds.includes(s.post.id)).length, p.id).toBeGreaterThanOrEqual(3);
    }
  });
  it("keeps bulbs apart as seen from the front", () => {
    const u = l.bulbs.map((b) => ({ u: b.x * Math.cos(l.front) - b.z * Math.sin(l.front), y: b.y, r: b.size / 2 }));
    u.forEach((a, i) => u.slice(0, i).forEach((b) => expect(Math.hypot(a.u - b.u, a.y - b.y)).toBeGreaterThan(a.r + b.r)));
  });
});

describe("an island with many groups", () => {
  const base = sample();
  const crowd = (n: number) => ({ ...base, groups: Array.from({ length: n }, (_, i) => ({ ...base.groups[0], id: `g${i}`, views: i, postIds: base.posts.slice(i * 3, i * 3 + 3).map((p) => p.id), level: i % 7 === 1 ? "warning" as const : i % 7 === 2 ? "organised" as const : "shared" as const })) });
  it.each([2, 5, 9, 14, 24, 40])("keeps %i bulbs apart, and hangs the serious ones deeper", (n) => {
    const l = layout(crowd(n));
    const u = l.bulbs.map((b) => ({ u: b.x * Math.cos(l.front) - b.z * Math.sin(l.front), y: b.y, r: b.size / 2, level: b.group.level }));
    u.forEach((a, i) => { expect(a.r).toBeGreaterThanOrEqual(0.15); expect(Math.hypot(a.u, a.y)).toBeLessThan(R * 0.85); u.slice(0, i).forEach((b) => expect(Math.hypot(a.u - b.u, a.y - b.y), `${a.y} ${b.y}`).toBeGreaterThan(a.r + b.r)); });
    const y = (level: string) => u.filter((b) => b.level === level).map((b) => b.y);
    if (y("organised").length) { expect(Math.min(...y("shared"))).toBeGreaterThan(Math.max(...y("organised"))); expect(Math.min(...y("organised"))).toBeGreaterThan(Math.max(...y("warning"))); }
  });
  it("writes at most eleven names, the serious ones first", () => {
    const few = crowd(5).groups, many = crowd(40).groups;
    expect(signed(few).size).toBe(5);
    expect([...signed(many)].every((id) => many.find((g) => g.id === id)!.level !== "shared")).toBe(true);
    expect(signed(many).size).toBe(6);
    expect([signed(crowd(4).groups, true).size, signed(few, true).size]).toEqual([4, 0]);
  });
});

it("more views never make a smaller flower", () => {
  const v = [0, 100, 5000, 100_000, 3_000_000, 90_000_000].map((views) => reachOf({ views, likes: null }));
  expect([...v].sort((a, b) => a - b)).toEqual(v);
  expect(v.at(-1)).toBe(1);
  expect(reachOf({ views: null, likes: null })).toBe(0);
});
it("the shader ground uses the same numbers as the code", () => {
  for (const v of [".34", "1.3", ".29", ".71", ".52", ".55"]) expect(HEIGHT_GLSL).toContain(v);
  expect(Number.isFinite(height(3, 4))).toBe(true);
});
