import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { trim } from "../lib/grow";
import { maskHandles, pseudonym, roundly } from "../lib/sources/privacy";
import type { Field } from "../lib/types";
import { sample } from "./field";
import { post } from "./make";

describe("private people", () => {
  it("lose every handle, address and personal page in the text", () => {
    for (const t of [".@SomeOne said so", "hi @a.b.bsky.social!", "see substack.com/@someone/note", "@me@mastodon.social", "write to jane.doe@example.org", "jane.bsky.social", "https://x.com/jane/status/1", "jane.substack.com/p/x", "https://www.tiktok.com/@jane/video/1", "instagram.com/jane", "facebook.com/jane.doe"]) {
      expect(maskHandles(t)).not.toMatch(/someone|a\.b|jane|@me|mastodon/i);
    }
    expect(maskHandles("17 octobre, 12 h 19, www.nytimes.com/athletic")).toBe("17 octobre, 12 h 19, www.nytimes.com/athletic");
  });
  it("keep the same code inside one run, never their name", () => {
    expect(pseudonym("TikTok", "jane")).toBe(pseudonym("TikTok", "jane"));
    expect(pseudonym("TikTok", "jane")).not.toContain("jane");
  });
  it("leave the server with rounded numbers and nothing else", () => {
    const [p] = trim([post({ t: 1_790_000_012_345, views: 48_213, likes: 1234, url: "https://x", text: "ask @jane", heard: "write to jane@example.org", video: { file: "https://api.apify.com/x" } })], []);
    expect(p).toMatchObject({ views: 48_000, likes: 1200, url: null, t: 1_789_999_980_000 });
    expect(Object.keys(p)).not.toEqual(expect.arrayContaining(["who"]));
    expect("video" in p || "who" in p || "seconds" in p).toBe(false);
    expect(JSON.stringify(p)).not.toContain("jane");
    expect(roundly(77)).toBe(77);
  });
});

const prepared = readdirSync("public/cases").filter((f) => f !== "index.json").map((f) => JSON.parse(readFileSync(`public/cases/${f}`, "utf8")) as Field);
describe.each([sample(), ...prepared].map((f) => [f.slug, f] as const))("published file %s", (_, field) => {
  it("has no link, no handle, no exact number for private people", () => {
    const people = field.posts.filter((p) => !p.authorIsPublic);
    expect(people.length).toBeGreaterThan(0);
    for (const p of people) {
      expect(p.url).toBeNull();
      expect(p.author).toMatch(/^(TikTok|Instagram|YouTube|Facebook), account [0-9a-f]{5}$/);
      expect(p.t % 60_000).toBe(0);
      expect(p.views).toBe(roundly(p.views));
      for (const t of [p.text, p.heard ?? ""]) expect(maskHandles(t).slice(0, Math.max(0, t.length - 8))).toBe(t.slice(0, Math.max(0, t.length - 8)));
    }
  });
});
