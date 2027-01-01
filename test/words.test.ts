import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { judge } from "../lib/detect/verdict";
import type { Field } from "../lib/types";
import { post } from "./make";

/** What a visitor can read: text between tags, and the quoted sentences of the interface. */
const ui = readdirSync("components").filter((f) => f.endsWith(".tsx")).flatMap((f) => {
  const src = readFileSync(`components/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  return [...src.matchAll(/>([^<>{}]*[a-z][^<>{}]*)</g), ...src.matchAll(/"([A-Z][^"]{14,})"/g)].map((m) => m[1].trim()).filter((t) => /\s/.test(t) && !/[=;]|=>|^M?[\d. -]+[a-zA-Z]?\d/.test(t));
});
const fields = readdirSync("public/cases").filter((f) => f !== "index.json").map((f) => JSON.parse(readFileSync(`public/cases/${f}`, "utf8")) as Field);
const ps = Array.from({ length: 200 }, () => post({ views: 1_234_567 }));
const some = (a: number, b: number, hour: number) => ({ postIds: ps.slice(a, b).map((p) => p.id), signs: { hour, rush: hour > 2, again: 0, repeat: 0 } });
const results = [judge(ps.slice(0, 5), []), judge(ps, []), judge(ps, [some(0, 20, 1)]), judge(ps, [some(0, 20, 20)]), judge(ps, [some(0, 20, 20), some(20, 30, 1)]), judge(ps, [some(0, 20, 20), some(20, 30, 10)])];
const ours = [...ui, ...results.flatMap((v) => [v.headline, v.sentence]), ...fields.flatMap((f) => [f.plan.context, ...f.themes.map((s) => s.title), ...f.groups.flatMap((g) => [g.name, g.does, g.why])])];

describe("our own words", () => {
  it("are found at all", () => expect(ours.length).toBeGreaterThan(40));
  it("never accuse", () => {
    for (const t of ours) expect(t).not.toMatch(/\b(planted|astroturf|plastic|culprits?|guilty|blame|propaganda|manipulat\w+|trolls?|bots?|attack\w*|behind it|who did it|hostile|agents?)\b/i);
  });
  it("are short sentences", () => {
    for (const t of ours) for (const s of t.split(/(?<=[.?!:])\s+/)) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(22);
  });
  it("name no state", () => {
    for (const t of [...ui, ...results.flatMap((v) => [v.headline, v.sentence]), ...fields.flatMap((f) => f.groups.flatMap((g) => [g.name, g.why]))]) expect(t).not.toMatch(/\b(russia\w*|china|chinese|iran\w*|kremlin|moscow)\b/i);
  });
});
