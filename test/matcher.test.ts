import { describe, expect, it, vi } from "vitest";
import { own, post } from "./make";

/** Posts about the same letter sit close together. The checker says yes for the same letter. */
const letter = (t: string) => t.match(/letter(\w)/)?.[1] ?? null;
const asked: [string, string][] = [];
vi.mock("../lib/gemini/client", () => ({
  MATCHER: "matcher", READER: "", LISTENER: "", DATA_RULE: "", askJson: null,
  patient: (run: () => unknown) => run(),
  gemini: () => ({ models: { embedContent: async ({ contents }: { contents: { parts: { text: string }[] }[] }) => ({ embeddings: contents.map((c) => { const k = letter(c.parts[0].text); return { values: k ? [1, 0] : [0, 1] }; }) }) } }),
}));
vi.mock("../lib/gemini/checker", () => ({
  SURE: 0.9,
  check: async (input: string) => { const { text_a, text_b } = JSON.parse(input) as { text_a: string; text_b: string }; asked.push([text_a, text_b]); return { same: letter(text_a) === letter(text_b) && letter(text_a) ? 0.97 : 0.7 }; },
}));
const { reworded } = await import("../lib/gemini/matcher");
const { findGroups } = await import("../lib/detect/groups");
const { queueOf } = await import("../lib/gemini/listener");

describe("close posts", () => {
  it("become one group, even when each one only met a few of the others", async () => {
    asked.length = 0;
    const work = { pairs: 0, checks: 0, unsure: 0, searches: 0 };
    const ps = Array.from({ length: 9 }, (_, i) => post({ text: `${own(300 + i)} letterA` }));
    const pairs = await reworded(ps, work);
    const g = findGroups(ps, { reworded: pairs });
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ accounts: 9, how: ["reworded"] });
    expect(asked.length).toBeLessThan(36);
  });
  it("are not a group when Gemini is not sure", async () => {
    const work = { pairs: 0, checks: 0, unsure: 0, searches: 0 };
    const ps = ["A", "B", "C", "D"].map((k, i) => post({ text: `${own(400 + i)} letter${k}` }));
    expect(await reworded(ps, work)).toEqual([]);
    expect(work.unsure).toBeGreaterThan(2);
  });
});

describe("the videos we listen to", () => {
  it("come from every network, the most seen first", () => {
    const v = (platform: "youtube" | "tiktok", views: number) => post({ platform, views, seconds: 30, video: { page: "x" } });
    expect(queueOf([v("youtube", 900), v("youtube", 800), v("youtube", 700), v("tiktok", 5), v("tiktok", 9)], 4).map((p) => p.views)).toEqual([900, 9, 800, 5]);
  });
});
