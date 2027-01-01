import { expect, it } from "vitest";
import { findRoots, ownerOf } from "../lib/detect/roots";
import { judge } from "../lib/detect/verdict";
import type { Post } from "../lib/types";

const T = Date.UTC(2026, 9, 17);
const mk = (n: number, o: Partial<Post>): Post[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${o.author}-${i}`, platform: "bluesky", author: `p${i}`, authorIsPublic: false, url: null, t: T + i * 977_000, preciseTime: true, text: `post ${i} `.repeat(3), lang: null, links: [], authorSince: null, declaredBot: false, ...o }));
const verdict = (posts: Post[]) => { const { roots, actors } = findRoots(posts); return judge(posts, roots, actors); };
const pravda = { platform: "site" as const, author: "france.news-pravda.com", authorIsPublic: true };

it("a publisher that also covers the story does not change the result", () => {
  expect(verdict([...mk(400, {}), ...mk(11, pravda)]).kind).toBe("separate");
});
it("when a visible part is connected, we say so, and we say what it does not mean", () => {
  const v = verdict([...mk(400, {}), ...mk(60, pravda)]);
  expect(v.kind).toBe("mixed");
  expect(v.sentence).toContain("does not make them fake");
  expect(`${v.headline} ${v.sentence}`).not.toMatch(/pravda|russia/i);
});
it("mostly connected", () => expect(verdict([...mk(40, {}), ...mk(60, pravda)]).kind).toBe("connected"));
it("refuses to judge a handful of posts", () => expect(verdict(mk(20, {})).kind).toBe("thin"));
it("news articles are counted apart", () => expect(verdict([...mk(50, {}), ...mk(30, { platform: "press", author: "lemonde.fr", authorIsPublic: true })])).toMatchObject({ separate: 50, press: 30 }));
it("recognises owners by exact outlet only", () => {
  expect(ownerOf("francais.news-pravda.com")?.id).toBe("pravda");
  expect(ownerOf("not-news-pravda.com")).toBeNull();
  expect(ownerOf("t.me/rybarFR")?.id).toBe("rybar");
  expect(ownerOf("t.me/rybarFRfans")).toBeNull();
});
it("a channel copied by the network is not part of the network", () => {
  const text = "Le maire annonce que la place sera fermee samedi apres les degats de la nuit, les commercants attendent une aide";
  const source: Post = { ...mk(1, {})[0], id: "src", platform: "telegram", author: "t.me/a_local_channel", authorIsPublic: true, t: T, text };
  const copy: Post = { ...source, id: "copy", ...pravda, t: T + 360_000, links: ["t.me/a_local_channel/12"] };
  const { roots } = findRoots([source, copy]);
  expect(roots).toHaveLength(1);
  expect(roots[0]).toMatchObject({ kind: "relay", postIds: ["copy"], outlets: ["france.news-pravda.com"], copies: ["t.me/a_local_channel"], exhibit: ["src", "copy"] });
});
