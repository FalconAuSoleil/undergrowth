import { expect, it } from "vitest";
import * as THREE from "three";
import type { Field } from "../lib/types";
import { layout } from "../world/layout";
import { daisies, grass, sunflowers, tulips } from "../world/meadow";
import { roots, sharedRoots } from "../world/wires";
import { sample } from "./field";

const full = sample();
const keep = (test: (f: Field) => boolean[]): Field => { const on = test(full); return { ...full, groups: [], posts: full.posts.filter((_, i) => on[i]) }; };
const cases: [string, Field][] = [
  ["a full field", full],
  ["no group", { ...full, groups: [] }],
  ["news only", keep((f) => f.posts.map((p) => p.platform === "press"))],
  ["one post", keep((f) => f.posts.map((_, i) => i === 0))],
  ["nothing at all", keep((f) => f.posts.map(() => false))],
];
it.each(cases)("the island can be built with %s", (_, field) => {
  const l = layout(field);
  const g = new THREE.Group().add(grass(l, {}, 50), sunflowers(l, {}), daisies(l, {}), tulips(l, {}), roots(l, {}), sharedRoots(l, {}));
  g.traverse((o) => {
    const p = (o as THREE.Mesh).geometry?.getAttribute("position");
    if (p) expect([...p.array].every(Number.isFinite)).toBe(true);
    for (const a of Object.values((o as THREE.Mesh).geometry?.attributes ?? {})) expect([...a.array].some(Number.isNaN)).toBe(false);
  });
});
