import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { maskHandles, pseudonym } from "../lib/sources/privacy";
import type { Field } from "../lib/types";

describe("private people", () => {
  it("lose every handle, address and personal page in the text", () => {
    for (const t of [".@SomeOne said so", "hi @a.b.bsky.social!", "see substack.com/@someone/note", "@me@mastodon.social", "write to jane.doe@example.org", "jane.bsky.social", "https://x.com/jane/status/1", "jane.substack.com/p/x"]) {
      expect(maskHandles(t)).not.toMatch(/someone|a\.b|jane|@me|mastodon/i);
    }
    expect(maskHandles("17 octobre, 12 h 19, www.nytimes.com/athletic")).toBe("17 octobre, 12 h 19, www.nytimes.com/athletic");
  });
  it("keep the same code inside one run, never their name", () => {
    expect(pseudonym("Bluesky", "did:1")).toBe(pseudonym("Bluesky", "did:1"));
    expect(pseudonym("Bluesky", "did:1")).not.toContain("did:1");
  });
});

describe.each(readdirSync("public/cases").filter((f) => f !== "index.json"))("published file %s", (file) => {
  const field = JSON.parse(readFileSync(`public/cases/${file}`, "utf8")) as Field;
  const people = field.posts.filter((p) => !p.authorIsPublic);
  it("has no link, no account age, no handle for private people", () => {
    expect(people.length).toBeGreaterThan(0);
    for (const p of people) {
      expect(p.url).toBeNull();
      expect(p.authorSince).toBeNull();
      expect(p.seen).toBeUndefined();
      expect(p.author).toMatch(/^(Bluesky|Mastodon) · [0-9a-f]{6}$/);
      expect(maskHandles(p.text).slice(0, p.text.length - 8)).toBe(p.text.slice(0, p.text.length - 8));
    }
  });
  it("describes a publisher only with a public reference", () => {
    for (const a of field.actors) if (a.attribution === "documented") expect(a.references.length).toBeGreaterThan(0);
  });
  it("puts every post in one story", () => {
    const ids = field.stories.flatMap((s) => s.postIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(new Set(field.posts.map((p) => p.id)));
  });
});
