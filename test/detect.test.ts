import { describe, expect, it } from "vitest";
import { adjust, asFastAs, combined, normalCdf } from "../lib/detect/luck";
import { findSync } from "../lib/detect/sync";
import { overlaps, words } from "../lib/detect/text";
import type { Post } from "../lib/types";

const R = { mu: 7.9, sigma: 1.9, samples: 1 };
const T0 = Date.UTC(2026, 9, 17, 12);
let n = 0;
const post = (o: Partial<Post>): Post => ({
  id: `p${n++}`, platform: "telegram", author: "t.me/a", authorIsPublic: true, url: null, t: T0, preciseTime: true,
  text: "", lang: null, links: [], authorSince: null, declaredBot: false, ...o,
});
const A = "The president has secretly left the country while the capital burns and nobody dares to say it on television";
const B = "Supermarkets will be empty by Monday morning according to a source inside the ministry who asked to stay hidden";

describe("text", () => {
  it("folds styled unicode letters, accents and links", () => {
    expect(words("𝗠𝗮𝗻𝗶𝗳𝗲𝘀𝘁𝗮𝘁𝗶𝗼𝗻𝘀 à Évry https://x.com/a #paris @bob")).toEqual(["manifestations", "a", "evry"]);
  });
  it("matches a lightly edited copy, not a different text", () => {
    const o = overlaps([{ author: "a", text: A }, { author: "b", text: `🔴 URGENT: ${A}!!!` }, { author: "c", text: B }]);
    expect(o.map((p) => [p.a, p.b])).toEqual([[0, 1]]);
  });
  it("ignores a channel's own signature", () => {
    const sign = "subscribe to our channel for the truth they hide from you every single day";
    const own = Array.from({ length: 6 }, (_, i) => ({ author: "a", text: `story number ${i} about topic ${i} ${sign}` }));
    expect(overlaps([...own, { author: "b", text: sign }]).filter((p) => p.b === 6)).toEqual([]);
  });
});

describe("luck", () => {
  it("has an accurate far tail", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(-1.959964)).toBeCloseTo(0.025, 5);
    expect(normalCdf(-5) / 2.8665e-7).toBeCloseTo(1, 2);
  });
  it("gets stricter with speed and with repetition", () => {
    expect(asFastAs(1, R)).toBeLessThan(asFastAs(60, R));
    const p = asFastAs(60, R);
    expect(combined([p])).toBeCloseTo(p, 10);
    expect(combined([p, p, p])).toBeLessThan(p / 20);
  });
  it("one slow repeat weakens the case", () => {
    expect(combined([asFastAs(2, R), 0.9])).toBeGreaterThan(combined([asFastAs(2, R)]));
  });
  it("corrects for the number of tests", () => {
    expect(adjust([0.01, 0.5, 0.9])[0]).toBeCloseTo(0.03, 10);
  });
});

describe("findSync", () => {
  it("catches two channels posting the same words to the second, several times", () => {
    const posts = [A, B].flatMap((text, i) => [post({ author: "t.me/a", text, t: T0 + i * 9e6 }), post({ author: "t.me/b", text, t: T0 + i * 9e6 + 1000 })]);
    const { groups } = findSync(posts, R);
    expect(groups).toHaveLength(1);
    expect(groups[0].outlets).toEqual(["t.me/a", "t.me/b"]);
    expect(groups[0].posts).toHaveLength(4);
  });
  it("leaves a text that spreads over hours alone", () => {
    const posts = Array.from({ length: 12 }, (_, i) => post({ author: `Bluesky · ${i}`, platform: "bluesky", authorIsPublic: false, text: A, t: T0 + i * 41 * 60_000 }));
    expect(findSync(posts, R).groups).toEqual([]);
  });
  it("never accuses two private people on a single coincidence", () => {
    const o = { platform: "bluesky" as const, authorIsPublic: false, text: A };
    expect(findSync([post({ ...o, author: "x" }), post({ ...o, author: "y", t: T0 + 1000 })], R).groups).toEqual([]);
  });
  it("catches a crowd that publishes one text all at once, and lets a viral one go", () => {
    const o = { platform: "bluesky" as const, authorIsPublic: false, text: A };
    const at = (step: number) => Array.from({ length: 12 }, (_, i) => post({ ...o, author: `u${i}`, t: T0 + i * step }));
    expect(findSync(at(2500), R).groups[0]?.outlets).toHaveLength(12);
    expect(findSync(at(9 * 60_000), R).groups).toEqual([]);
  });
  it("ignores cross-posting, newswires, share buttons and declared bots", () => {
    const priv = { platform: "bluesky" as const, authorIsPublic: false };
    const twice = (a: Partial<Post>, b: Partial<Post>) => [A, B].flatMap((text, i) => [post({ text, t: T0 + i * 9e6, ...a }), post({ text, t: T0 + i * 9e6 + 1000, ...b })]);
    expect(findSync(twice({ ...priv, author: "x" }, { ...priv, author: "y", platform: "mastodon" }), R).groups).toEqual([]);
    expect(findSync(twice({ platform: "press", author: "x" }, { platform: "press", author: "y" }), R).groups).toEqual([]);
    expect(findSync(twice({ ...priv, author: "x", links: ["a.fr/1"] }, { ...priv, author: "y", links: ["a.fr/1"] }), R).groups).toEqual([]);
    expect(findSync(twice({ ...priv, author: "x" }, { ...priv, author: "y", declaredBot: true }), R).groups).toEqual([]);
  });
});
