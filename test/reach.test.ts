import { expect, it } from "vitest";
import { count, goesTo } from "../lib/detect/reach";
import { canonical } from "../lib/sources/http";

it("matches the exact website or channel, not a part of its name", () => {
  expect(goesTo("rt.com/news/1", "rt.com")).toBe(true);
  expect(goesTo("francais.rt.com/a", "rt.com")).toBe(true);
  expect(goesTo("breitbart.com/a", "rt.com")).toBe(false);
  expect(goesTo("example.org/rt.com", "rt.com")).toBe(false);
  expect(goesTo("t.me/rtnews/12", "t.me/rtnews")).toBe(true);
  expect(goesTo("t.me/rtnewsfans/12", "t.me/rtnews")).toBe(false);
});
it("gets links in the form it expects, without https:// or www", () => {
  expect(goesTo(canonical("https://www.rt.com/news/1?utm_source=x")!, "rt.com")).toBe(true);
});
it("reads the short numbers that Telegram shows", () => {
  expect(count("12.3K")).toBe(12300);
  expect(count("1.2M")).toBe(1200000);
  expect(count("787")).toBe(787);
});
