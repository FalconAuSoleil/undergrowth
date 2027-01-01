import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { height, HEIGHT_GLSL, layout, R } from "../world/layout";
import type { Field } from "../lib/types";

const field = JSON.parse(readFileSync("public/cases/paris-october-2026.json", "utf8")) as Field;
const l = layout(field);

it("plants every post exactly once, inside the island", () => {
  const all = [...l.wild, ...l.press, ...l.tiles];
  expect(all.length).toBe(field.posts.length);
  expect(new Set(all.map((s) => s.post.id)).size).toBe(all.length);
  for (const s of all) expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(R * 1.05);
});
it("keeps tulips for connected posts only", () => {
  const connected = new Set(field.roots.flatMap((r) => r.postIds));
  expect(l.tiles.every((t) => connected.has(t.post.id))).toBe(true);
  expect([...l.wild, ...l.press].some((t) => connected.has(t.post.id))).toBe(false);
});
it("is the same island every time", () => expect(layout(field).tiles[5]).toEqual(l.tiles[5]));
it("keeps bulbs apart as seen from the front", () => {
  const u = l.actors.map((a) => a.x * Math.cos(l.front) - a.z * Math.sin(l.front)).sort((a, b) => a - b);
  for (let i = 1; i < u.length; i++) expect(u[i] - u[i - 1]).toBeGreaterThan(2);
});
it("the shader ground uses the same numbers as the code", () => {
  for (const v of [".34", "1.3", ".29", ".71", ".52", ".55"]) expect(HEIGHT_GLSL).toContain(v);
  expect(Number.isFinite(height(3, 4))).toBe(true);
});
it("names each story at one of its own plants", () => {
  for (const [i, s] of l.stories.entries()) {
    const near = [...l.wild, ...l.press, ...l.tiles].reduce((a, b) => (Math.hypot(b.x - s.x, b.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z) ? b : a));
    expect(near.story, s.title).toBe(i);
  }
});
