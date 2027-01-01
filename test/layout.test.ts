import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { height, HEIGHT_GLSL, layout, R, reachOf } from "../world/layout";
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
