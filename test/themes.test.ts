import { describe, expect, it, vi } from "vitest";
import { post } from "./make";

/** Stands in for Gemini: the first call tells the story, the next ones file the posts. */
const asked: { system: string; input: string }[] = [];
vi.mock("../lib/gemini/client", () => ({
  DATA_RULE: "", PLAIN: "", READER: "reader", THINKER: "thinker",
  askJson: async (r: { system: string; input: string }) => {
    asked.push(r);
    if (/headlines/.test(r.system)) return { about: "People marched on Saturday.", themes: [{ title: "Anger", what: "" }, { title: "Jokes", what: "" }] };
    const lines = r.input.split(/Posts \(\d+\):\n/)[1].split("\n");
    if (lines.some((l) => l.includes("broken"))) throw new Error("no answer");
    return { labels: lines.map((l) => (l.includes("dog") ? -1 : l.includes("joke") ? 1 : 0)) };
  },
}));
/** And for the model that files one post at a time. */
vi.mock("../lib/gemini/checker", () => ({
  ABOUT: 0.15,
  file: async (p: string) => {
    if (p.includes("broken") || p.includes("late")) throw new Error("no answer");
    return { about: p.includes("dog") ? 0.1 : 0.95, theme: p.includes("odd") ? null : p.includes("joke") ? 1 : 0 };
  },
}));
const work = { pairs: 0, checks: 0, unsure: 0, searches: 0 };
const { sortPosts } = await import("../lib/gemini/themes");
const plan = { topic: "A march", title: "A march", context: "", languages: ["en"], queries: [], hashtags: [], from: 0, to: 0 };

describe("themes", () => {
  it("files each post, drops what is about something else, and tells what happened from the news", async () => {
    const posts = [post({ text: "so angry" }), post({ text: "a joke" }), post({ text: "my dog" }), post({ text: "March in the city", platform: "press" })];
    const r = await sortPosts(plan, posts, work);
    expect(r.about).toBe("People marched on Saturday.");
    expect(r.dropped).toBe(1);
    expect(r.themes.map((t) => [t.title, t.postIds.length])).toEqual([["Anger", 2], ["Jokes", 1]]);
    expect(asked[0].input).toMatch(/News headlines:\n0\. March in the city\n\nPosts:\n0\. so angry/);
  });
  it("asks another way for a post that got no answer, and keeps a post that fits nowhere", async () => {
    const r = await sortPosts(plan, [post({ text: "late joke" }), post({ text: "odd" })], work);
    expect(r.themes.map((t) => [t.title, t.postIds.length])).toEqual([["Jokes", 1], ["Other posts", 1]]);
  });
  it("keeps the posts of a batch that got no answer", async () => {
    const r = await sortPosts(plan, [post({ text: "broken" })], work);
    expect(r.themes.map((t) => t.title)).toEqual(["Other posts"]);
    expect(r.kept).toHaveLength(1);
  });
});
