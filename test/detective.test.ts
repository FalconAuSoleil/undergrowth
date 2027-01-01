import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Found } from "../lib/types";
import { own, post } from "./make";

const CALL = "On Saturday we all meet in front of the town hall at noon. Bring a friend, a drum and something warm to drink.";
/** What Gemini does at each turn, and what the networks answer. */
let turns: { name: string; arguments: Record<string, string> }[][] = [];
let sent: { input: { type: string; result?: { text: string }[] }[] }[] = [];
let tube: Found[] = [];
let news: Found[] = [];
let sure: Record<string, number> = {};
let told: Record<string, unknown>[] = [];
vi.mock("../lib/gemini/client", () => ({
  THINKER: "", READER: "", DATA_RULE: "", PLAIN: "", patient: (run: () => unknown) => run(),
  askJson: async () => ({ groups: told }),
  gemini: () => ({ interactions: { create: async (r: { input: [] }) => { sent.push(structuredClone(r)); const t = turns.shift() ?? []; return { steps: t.map((c, i) => ({ type: "function_call", id: `c${i}`, ...c })) }; } } }),
}));
vi.mock("../lib/gemini/checker", () => ({ SURE: 0.9, check: async (_: string, q: object) => Object.fromEntries(Object.keys(q).map((k) => [k, sure[k] ?? 0])) }));
vi.mock("../lib/sources/youtube", () => ({ youtube: async () => tube }));
vi.mock("../lib/sources/press", () => ({ press: async () => news }));
const { trace } = await import("../lib/gemini/detective");
const { explain } = await import("../lib/gemini/explainer");
const { findGroups } = await import("../lib/detect/groups");

const plan = { topic: "A march", title: "A march", context: "", languages: ["en"], queries: [], hashtags: [], from: 0, to: 0 };
const size = { searches: 2, networks: ["youtube" as const], seconds: 5 };
const fresh = () => ({ pairs: 0, checks: 0, unsure: 0, searches: 0 });
const look = (words = "meet in front of the town hall") => ({ name: "find_posts", arguments: { network: "youtube", words } });
const ps = [1, 2, 3].map(() => post({ text: CALL, views: 10 }));
const drafts = findGroups(ps);
beforeEach(() => { turns = []; sent = []; tube = []; news = []; sure = {}; told = []; });

describe("following a text", () => {
  it("counts new copies only, and keeps them apart from the group", async () => {
    tube = [ps[0], post({ platform: "youtube", text: CALL, views: 500 }), post({ platform: "youtube", text: own(50), views: 9000 })];
    turns = [[look()]];
    const t = await trace(plan, drafts, ps, size, fresh(), () => {});
    expect(t.get(drafts[0].id)).toEqual({ source: null, more: { posts: 1, accounts: 1, views: 500 } });
    expect(JSON.parse(sent[1].input.at(-1)!.result![0].text)).toMatchObject({ posts: 2, new_copies: 1 });
    expect(drafts[0].postIds).toHaveLength(3);
  });
  it("stops at the number of searches we allow, and refuses an unknown network", async () => {
    turns = [[look(), look("bring a friend a drum"), look("something warm to drink")], [{ name: "find_posts", arguments: { network: "facebook", words: "bring a friend" } }]];
    const work = fresh();
    await trace(plan, drafts, ps, size, work, () => {});
    expect(work.searches).toBe(2);
    const said = sent[2].input.filter((x) => x.type === "function_result").map((x) => JSON.parse(x.result![0].text));
    expect(said[2].error).toMatch(/No search left/);
    expect(said[3].error).toMatch(/Choose one of/);
  });
  it("finds the newspaper that published the words", async () => {
    news = [post({ platform: "press", author: "city-news.example", url: "https://city-news.example/a", text: "On Saturday we all meet in front of the town hall at noon" })];
    turns = [[{ name: "find_news", arguments: { words: "meet in front of the town hall", language: "en" } }]];
    const t = await trace(plan, drafts, ps, size, fresh(), () => {});
    expect(t.get(drafts[0].id)!.source).toEqual({ name: "city-news.example", url: "https://city-news.example/a" });
  });
});

describe("two models", () => {
  const ask = async (more: object = {}) => {
    told = [{ id: drafts[0].id, name: "A call", does: "", why: "", ordinary: false, empty_words: false, tactics: [{ kind: "hurry", quote: "on saturday we all meet" }] }];
    const work = fresh();
    return { g: (await explain(plan, drafts.map((d) => ({ ...d, more: null, source: null, ...more })), ps, work))[0], work };
  };
  it("must agree to warn", async () => {
    sure = { hurry: 0.95 };
    expect((await ask()).g.tactics.map((t) => t.kind)).toEqual(["hurry"]);
    sure = { hurry: 0.7 };
    const { g, work } = await ask();
    expect([g.tactics, work.unsure]).toEqual([[], 1]);
  });
  it("do not need to agree to excuse", async () => {
    expect((await ask()).g.ordinary).toBe(false);
    sure = { ordinary: 0.9 };
    expect((await ask()).g.ordinary).toBe(true);
    sure = {};
    expect((await ask({ source: { name: "x", url: "https://x.example" } })).g.ordinary).toBe(true);
  });
});
