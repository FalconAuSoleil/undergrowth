import { describe, expect, it } from "vitest";
import { findGroups } from "../lib/detect/groups";
import { own, post } from "./make";

const CALL = "On Saturday we all meet in front of the town hall at noon, bring a friend and a drum";
const SPEECH = "My friends, I am talking to you tonight because nobody else will say it. The price of bread went up again this week, and the price of the bus too. We asked for a meeting and we got no answer. So on Saturday we walk, together, in silence, from the station to the town hall.";

describe("posts with the same words", () => {
  it("make a group from three accounts, across networks", () => {
    const g = findGroups([post({ text: CALL }), post({ text: `${CALL} 🔥 #saturday`, platform: "facebook" }), post({ text: CALL.toUpperCase(), platform: "instagram" }), post({ text: own(1) })]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ accounts: 3, how: ["written"] });
    expect(new Set(g[0].networks)).toEqual(new Set(["tiktok", "facebook", "instagram"]));
  });
  it("need three accounts: two are not enough", () => expect(findGroups([post({ text: CALL }), post({ text: CALL })])).toEqual([]));
  it("do not count one person several times", () => {
    expect(findGroups([post({ text: CALL, who: "a" }), post({ text: CALL, who: "a", platform: "youtube" }), post({ text: CALL, who: "b" })])).toEqual([]);
  });
  it("are found in what people say, even when the captions differ and words are missed", () => {
    const g = findGroups([
      post({ text: own(1), heard: SPEECH }),
      post({ text: own(2), heard: SPEECH.replace("tonight ", "").replace(" again this week", "") }),
      post({ text: "", heard: `Hello everyone. ${SPEECH} Thank you.`, platform: "youtube" }),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].how).toEqual(["spoken"]);
  });
  it("are not made by newspapers, short words or hashtags", () => {
    const three = (p: Parameters<typeof post>[0]) => [post(p), post(p), post(p)];
    expect(findGroups(three({ text: CALL, platform: "press" }))).toEqual([]);
    expect(findGroups(three({ text: "So true" }))).toEqual([]);
    expect(findGroups(three({ text: "#paris #france #protest #fyp #viral #news #today #live #share" }))).toEqual([]);
  });
  it("are not made by people who talk about the same thing in their own way", () => {
    expect(findGroups([
      post({ text: "The march was calm today, we sang all the way to the river with my kids" }),
      post({ text: "I was at the march today with my sister and honestly it was very calm" }),
      post({ text: "Calm march today in the city, but the shops closed early near the river" }),
    ])).toEqual([]);
  });
  it("do not drift from one text to another", () => {
    const a = own(1).split(" ");
    const b = own(2).split(" ");
    const mixed = [...a.slice(0, 12), ...b.slice(0, 12)].join(" ");
    const g = findGroups([post({ text: a.join(" ") }), post({ text: a.join(" ") }), post({ text: a.join(" ") }), post({ text: mixed }), post({ text: b.join(" ") }), post({ text: b.join(" ") }), post({ text: b.join(" ") })]);
    expect(g).toHaveLength(2);
    expect(new Set(g.flatMap((x) => x.postIds)).size).toBe(g.reduce((v, x) => v + x.postIds.length, 0));
  });
  it("add up the views we know", () => expect(findGroups([post({ text: CALL, views: 1000 }), post({ text: CALL, views: null }), post({ text: CALL, views: 500 })])[0].views).toBe(1500));
});
