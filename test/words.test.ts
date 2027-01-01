import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import registry from "../data/actors.json" with { type: "json" };
import type { Field } from "../lib/types";

/** What a visitor can read: text between tags, and the quoted sentences of the interface. */
const ui = readdirSync("components").filter((f) => f.endsWith(".tsx")).flatMap((f) => {
  const src = readFileSync(`components/${f}`, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  return [...src.matchAll(/>([^<>{}]*[a-z][^<>{}]*)</g), ...src.matchAll(/"([A-Z][^"]{14,})"/g)].map((m) => m[1].trim()).filter((t) => /\s/.test(t) && !/[=;]|=>|^M?[\d. -]+[a-zA-Z]?\d/.test(t));
});
const fields = readdirSync("public/cases").filter((f) => f !== "index.json").map((f) => JSON.parse(readFileSync(`public/cases/${f}`, "utf8")) as Field);
const ours = [...ui, ...registry.actors.map((a) => a.note), ...fields.flatMap((f) => [f.verdict.headline, f.verdict.sentence, f.plan.context, ...f.stories.map((s) => s.title), ...f.roots.map((r) => r.evidence), ...f.actors.map((a) => `${a.name}. ${a.note}`)])];

describe("our own words", () => {
  it("are found at all", () => expect(ours.length).toBeGreaterThan(40));
  it("never accuse", () => {
    for (const t of ours) expect(t).not.toMatch(/\b(planted|astroturf|plastic|culprits?|guilty|blame|propaganda|manipulat\w+|trolls?|bots?|attack\w*|behind it|who did it|hostile|agents?)\b/i);
  });
  it("are short sentences", () => {
    for (const t of ours) for (const s of t.split(/(?<=[.?!:])\s+/)) expect(s.split(/\s+/).length, s).toBeLessThanOrEqual(22);
  });
  it("name a state only inside the sourced note of an outlet", () => {
    for (const t of [...ui, ...fields.flatMap((f) => [f.verdict.headline, f.verdict.sentence, ...f.actors.map((a) => a.name), ...f.roots.map((r) => r.evidence)])]) expect(t).not.toMatch(/\b(russia\w*|china|chinese|iran\w*|kremlin|moscow)\b/i);
  });
});
