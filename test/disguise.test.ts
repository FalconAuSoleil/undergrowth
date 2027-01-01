import { expect, it } from "vitest";
import { disguised, words } from "../lib/detect/text";

it("reads words that hide behind look-alike letters, and notices them", () => {
  expect(words("the pоlice liеd")).toEqual(["the", "police", "lied"]);
  expect([disguised("the pоlice"), disguised("the police"), disguised("полиция в Париже"), disguised("Paris и Москва"), disguised("𝗣𝗼𝗹𝗶𝗰𝗲 tonight")]).toEqual([true, false, false, false, false]);
});
