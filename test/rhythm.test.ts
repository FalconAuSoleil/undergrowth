import { describe, expect, it } from "vitest";
import { findGroups } from "../lib/detect/groups";
import { levelOf, voicesOf } from "../lib/detect/impact";
import { sameRecording } from "../lib/detect/rhythm";
import { post } from "./make";

const TEXT = "my neighbour works at the hospital and what she told me is not on the news the doors were closed for two hours and the families waited outside in the cold ask yourself who decided this and why nobody will answer".split(" ");
/** One person who reads the text, with pauses of their own. */
const read = (voice: number, o: { from?: number; speed?: number; jitter?: number } = {}) => {
  let t = 1;
  return TEXT.map((w, i) => { t += 0.18 + 0.5 * Math.abs(Math.sin((i + 1) * (voice + 1.7) * 1.3)); return { w, s: t / (o.speed ?? 1) - (o.from ?? 0) + (o.jitter ?? 0) * Math.sin(i * 7) }; }).filter((b) => b.s >= 0);
};
const spoken = (voice: number, o = {}) => post({ heard: TEXT.join(" "), beats: read(voice, o) });

describe("the seconds of the words", () => {
  it("recognise one recording, even cut, faster, or heard a little differently", () => {
    expect(sameRecording(read(1), read(1))).toBe(true);
    expect(sameRecording(read(1), read(1, { from: 5 }))).toBe(true);
    expect(sameRecording(read(1), read(1, { speed: 1.25, jitter: 0.06 }))).toBe(true);
  });
  it("tell two people apart when they read the same text", () => {
    for (const [a, b] of [[1, 2], [2, 3], [1, 4], [3, 5]]) expect(sameRecording(read(a), read(b))).toBe(false);
  });
  it("say nothing when there are too few words, or no time", () => {
    expect(sameRecording(read(1).slice(0, 8), read(1))).toBeNull();
    expect(sameRecording(null, read(1))).toBeNull();
  });
  it("leave a popular sound alone, and keep several people who read one text", () => {
    expect(findGroups([1, 1, 1, 1].map((v) => spoken(v)))).toEqual([]);
    const g = findGroups([1, 2, 3, 4].map((v) => spoken(v)));
    expect(g[0]).toMatchObject({ accounts: 4, how: ["spoken"] });
  });
  it("count voices, not posts", () => {
    expect(voicesOf([1, 2, 3, 3, 3].map((v) => spoken(v)))).toBe(3);
    expect(voicesOf([1, 1, 1].map((v) => spoken(v)))).toBe(0);
    expect(voicesOf([post({ heard: TEXT.join(" ") }), post({ heard: TEXT.join(" ") })])).toBe(0);
    const none = { hour: 1, rush: false, again: 0, repeat: 0, fresh: 0, hidden: 0, voices: 0, listed: 0, after: null };
    expect([levelOf({ ...none, voices: 2 }, [], 4, 4), levelOf({ ...none, voices: 3 }, [], 4, 4)]).toEqual(["shared", "organised"]);
  });
});
