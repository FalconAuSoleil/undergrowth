import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { findGroups } from "../lib/detect/groups";
import { levelOf } from "../lib/detect/impact";
import { knownList } from "../lib/detect/known";
import { rows } from "../lib/detect/text";
import { unpack } from "../lib/media";
import { own, post } from "./make";

describe("the same video or the same text in other words", () => {
  const ps = Array.from({ length: 5 }, (_, i) => post({ text: own(900 + i) }));
  const pair = (a: number, b: number) => ({ a: ps[a].id, b: ps[b].id, p: 0.97 });
  it("makes a group from the pairs that Gemini confirmed", () => {
    expect(findGroups(ps, { video: [pair(0, 1), pair(0, 2), pair(0, 3)] })[0]).toMatchObject({ accounts: 4, how: ["video"] });
    expect(findGroups(ps, { reworded: [pair(0, 1), pair(0, 2)] })[0]).toMatchObject({ accounts: 3, how: ["reworded"] });
    expect(findGroups(ps, { video: [pair(0, 1)] })).toEqual([]);
  });
  it("does not walk from one pair to the next", () => expect(findGroups(ps, { video: [pair(0, 1), pair(1, 2), pair(2, 3), pair(3, 4)] })[0].postIds).toHaveLength(3));
});

describe("the same row of hashtags", () => {
  const ROW = "#nightmarch #bridge18 #openthedoors #ourstreets";
  const many = Array.from({ length: 40 }, (_, i) => post({ text: `${own(i)} #paris #march #fyp` }));
  it("needs four rare tags in the same order", () => {
    const g = findGroups([...many, ...[1, 2, 3].map((i) => post({ text: `${own(700 + i)} ${ROW} #fyp` })), post({ text: `${own(710)} #ourstreets #openthedoors #bridge18 #nightmarch` })]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ accounts: 3, how: ["tags"] });
  });
  it("forgets the tags that everybody uses, and the ones we searched", () => {
    expect(rows(many.map((p) => p.text)).every((r) => r === null)).toBe(true);
    expect(rows([`x ${ROW}`], ["bridge18"])).toEqual([null]);
  });
});

describe("public lists", () => {
  it("find a website, and the sites that belong to it", () => {
    expect(knownList("look https://www.pravda-fr.com/x")).toBe("VIGINUM report, 2024");
    expect(knownList("francais.news-pravda.com")).toBe("CheckFirst list");
    expect(knownList(null, "https://notpravda-fr.com and lemonde.fr")).toBeNull();
  });
  it("never name a large site that everybody uses, and give the source of each list", () => {
    const lists = JSON.parse(readFileSync("data/known-sites.json", "utf8")) as { list: string; ref: string; sites: string[] }[];
    for (const l of lists) expect(l.ref).toMatch(/^https:/);
    for (const s of ["youtube.com", "facebook.com", "t.me", "lemonde.fr", "bbc.com", "wordpress.com", "google.com", "spiegel.de", "nytimes.com"]) expect(knownList(s), s).toBeNull();
  });
  it("warn only when the group also looks organised", () => {
    const none = { hour: 1, rush: false, again: 0, repeat: 0, fresh: 0, hidden: 0, voices: 0, listed: 3, after: null };
    expect([levelOf(none, [], 5, 5), levelOf({ ...none, again: 2 }, [], 5, 5)]).toEqual(["shared", "warning"]);
  });
});

describe("a video file", () => {
  it("is split into its sound and a tiny film, without the rest", async () => {
    const { sound, reel } = await unpack(readFileSync("test/fixtures/film.mp4"));
    for (const b64 of [sound, reel]) expect(Buffer.from(b64!, "base64").subarray(4, 8).toString()).toBe("ftyp");
    expect(Buffer.from(reel!, "base64").length).toBeLessThan(40_000);
  });
});
