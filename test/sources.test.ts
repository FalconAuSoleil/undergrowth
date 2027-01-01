import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collect, LIVE, LIVE_RUNS } from "../lib/collect";
import { enoughFor, Missing, runActor } from "../lib/sources/apify";
import { readFacebook } from "../lib/sources/facebook";
import { instagram, readInstagram } from "../lib/sources/instagram";
import { period, readTiktok } from "../lib/sources/tiktok";
import { readYoutube, seconds } from "../lib/sources/youtube";
import { safeVideo } from "../lib/gemini/listener";
import type { Plan } from "../lib/types";

const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } });

describe("each network", () => {
  it("TikTok: people get a code, big accounts keep their name", () => {
    const item = { id: "1", text: "hello", textLanguage: "en", createTimeISO: "2026-10-17T12:00:00.000Z", webVideoUrl: "https://www.tiktok.com/@jane/video/1", playCount: 5000, diggCount: 40, mediaUrls: ["https://api.apify.com/v2/x.mp4"], videoMeta: { duration: 12 }, authorMeta: { name: "jane", nickName: "Jane", fans: 200 } };
    const [small, big] = readTiktok([item, { ...item, id: "2", authorMeta: { name: "citynews", nickName: "City News", fans: 900_000 } }]);
    expect(small).toMatchObject({ views: 5000, likes: 40, url: null, authorIsPublic: false, seconds: 12, video: { file: "https://api.apify.com/v2/x.mp4" } });
    expect(JSON.stringify({ ...small, video: null })).not.toMatch(/jane/i);
    expect(big).toMatchObject({ author: "City News on TikTok", authorIsPublic: true, url: item.webVideoUrl });
    expect(readTiktok([{ ...item, isAd: true }, { ...item, authorMeta: { name: "x", privateAccount: true } }, {}])).toEqual([]);
  });
  it("Instagram: plays are the views, hidden likes stay hidden", () => {
    const [p] = readInstagram([{ shortCode: "a", caption: "hi", postedAt: "2026-10-17T12:00:00Z", plays: 900, views: 300, likes: 3, hasHiddenLikes: true, authorUsername: "jane", videoUrl: "https://x.cdninstagram.com/v.mp4" }]);
    expect(p).toMatchObject({ views: 900, likes: null, platform: "instagram" });
  });
  it("Facebook: pages are public, people are not, closed posts are ignored", () => {
    const item = { post_id: "1", url: "https://www.facebook.com/p/1", message: "hi", published_at: "2026-10-17T12:00:00Z", reactions_count: 9, privacy: "Public", author: { name: "Town Hall", url: "https://www.facebook.com/townhall", is_business_page: true } };
    const [page, person] = readFacebook([item, { ...item, post_id: "2", author: { name: "Jane Doe", url: "https://www.facebook.com/profile.php?id=1" } }]);
    expect(page).toMatchObject({ authorIsPublic: true, likes: 9, views: null });
    expect(JSON.stringify(person)).not.toMatch(/jane|facebook\.com/i);
    expect(readFacebook([{ ...item, privacy: "Friends" }])).toEqual([]);
  });
  it("YouTube: numbers arrive as text", () => {
    const [v] = readYoutube([{ id: "abc", snippet: { publishedAt: "2026-10-17T12:00:00Z", channelId: "c", title: "A &amp; B", description: "https://x.y\nWe walked through the city today.", channelTitle: "Jane" }, statistics: { viewCount: "1200" }, contentDetails: { duration: "PT1M5S" } }], [{ id: "c", statistics: { subscriberCount: "50" } }]);
    expect(v).toMatchObject({ views: 1200, likes: null, seconds: 65, text: "A & B. We walked through the city today.", url: null });
    expect([seconds("PT1H2M3S"), seconds("P0D"), seconds("?")]).toEqual([3723, 0, null]);
  });
  it("one handle on two networks is one person", () => {
    const [a] = readTiktok([{ id: "1", createTimeISO: "2026-10-17T12:00:00Z", authorMeta: { name: "jane.doe" } }]);
    const [b] = readInstagram([{ shortCode: "a", postedAt: "2026-10-17T12:00:00Z", authorUsername: "jane_doe" }]);
    expect(a.who).toBe(b.who);
  });
  it("TikTok periods cover the first day", () => {
    const now = Date.parse("2027-01-01");
    expect([0.5, 6, 20, 77, 150, 220].map((d) => period(now - d * 86_400_000, now))).toEqual(["PAST_24_HOURS", "PAST_WEEK", "PAST_MONTH", "LAST_3_MONTHS", "LAST_6_MONTHS", "ALL_TIME"]);
  });
});

it("only video hosts we know are ever downloaded", () => {
  for (const u of ["https://api.apify.com/v2/key-value-stores/a/records/v.mp4", "https://scontent.cdninstagram.com/v.mp4", "https://video.xx.fbcdn.net/v.mp4"]) expect(safeVideo(u)).toBe(true);
  for (const u of ["http://api.apify.com/v", "https://apify.com.evil.org/v", "https://evilfbcdn.net/v", "https://169.254.169.254/latest", "file:///etc/passwd", "nope"]) expect(safeVideo(u)).toBe(false);
});

describe("spending", () => {
  const plan: Plan = { topic: "", title: "", context: "", languages: ["fr"], queries: [{ lang: "fr", q: "a" }], hashtags: [], names: [], from: Date.now() - 86_400_000 * 7, to: Date.now() };
  const calls: string[] = [];
  let spent = 0;
  beforeEach(() => {
    calls.length = 0;
    vi.stubEnv("APIFY_TOKEN", "test");
    vi.stubEnv("APIFY_DAILY_USD", "1");
    vi.stubGlobal("fetch", async (u: string, o?: RequestInit) => {
      calls.push(u);
      if (u.includes("usage/monthly")) return json({ data: { dailyServiceUsages: [{ date: `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`, totalUsageCreditsUsd: spent }] } });
      if (o?.method === "POST") return json({ data: { id: "r", status: "SUCCEEDED", defaultDatasetId: "d", usageTotalUsd: 0.1 } });
      return json([{ ok: true }]);
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

  it("every run carries its own ceiling, and the token is not in the address", async () => {
    expect(await runActor("a/b", {}, { usd: 0.4, seconds: 60 })).toEqual([{ ok: true }]);
    const run = calls.find((c) => c.includes("/runs"))!;
    expect(run).toContain("maxTotalChargeUsd=0.4");
    expect(run).toContain("a~b");
    expect(calls.join()).not.toContain("token");
  });
  it("stops before the daily limit, counting runs that start together", async () => {
    vi.useFakeTimers({ now: Date.now() + 86_400_000 * 2, toFake: ["Date"] });
    spent = 0.3;
    const r = await Promise.allSettled([0, 1, 2].map(() => runActor("a/b", {}, { usd: 0.4, seconds: 60 })));
    expect(r.filter((x) => x.status === "fulfilled").length).toBeLessThanOrEqual(1);
    expect(r.filter((x) => x.status === "rejected").every((x) => (x as PromiseRejectedResult).reason instanceof Missing)).toBe(true);
  });
  it("never costs more for one visit than we say", async () => {
    vi.useFakeTimers({ now: Date.now() + 86_400_000 * 4, toFake: ["Date"] });
    vi.stubEnv("APIFY_DAILY_USD", "9");
    spent = 0;
    await collect({ ...plan, queries: ["a", "b", "c", "d", "e", "f"].map((q) => ({ lang: "fr", q })), hashtags: ["x", "y", "z"] }, LIVE);
    const ceilings = () => calls.flatMap((c) => c.match(/maxTotalChargeUsd=([\d.]+)/)?.[1] ?? []).map(Number);
    const first = ceilings();
    calls.length = 0;
    await instagram({ plan, max: 15, seconds: 10, light: true });
    const again = ceilings();
    expect(again).toHaveLength(1);
    const runs = [...first, ...Array(LIVE.follow.searches).fill(again[0])].sort((a, b) => b - a);
    expect(runs).toEqual([...LIVE_RUNS].sort((a, b) => b - a));
    expect(runs.reduce((a, b) => a + b)).toBeLessThanOrEqual(2);
  });
  it("refuses a search before it starts when the day or the month is almost empty", async () => {
    vi.useFakeTimers({ now: Date.now() + 86_400_000 * 6, toFake: ["Date"] });
    spent = 0.7;
    expect([await enoughFor([0.25]), await enoughFor([0.4])]).toEqual([true, false]);
    vi.stubEnv("APIFY_DAILY_USD", "9");
    vi.stubEnv("APIFY_MONTHLY_USD", "0.8");
    expect(await enoughFor([0.35])).toBe(false);
  });
  describe("with a second account", () => {
    const used: string[] = [];
    let bill: Record<string, number> = {};
    let refuse: string[] = [];
    const DAY = 86_400_000;
    const open = (days: number) => {
      vi.useFakeTimers({ now: Date.now() + DAY * days, toFake: ["Date"] });
      used.length = 0; bill = { one: 0, two: 0 }; refuse = [];
      vi.stubEnv("APIFY_TOKEN", "one"); vi.stubEnv("APIFY_TOKEN_2", "two"); vi.stubEnv("APIFY_DAILY_USD", "5"); vi.stubEnv("APIFY_MONTHLY_USD", "5");
      vi.stubGlobal("fetch", async (u: string, o?: RequestInit) => {
        const key = (o?.headers as Record<string, string>).authorization.replace("Bearer ", "");
        if (u.includes("usage/monthly")) return json({ data: { dailyServiceUsages: [{ date: `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`, totalUsageCreditsUsd: bill[key] }] } });
        if (o?.method === "POST" && refuse.includes(key)) return new Response("{}", { status: 402 });
        used.push(key);
        return o?.method === "POST" ? json({ data: { id: "r", status: "SUCCEEDED", defaultDatasetId: "d", usageTotalUsd: 0.1 } }) : json([{ ok: true }]);
      });
    };
    const run = () => runActor("a/b", {}, { usd: 0.4, seconds: 60 });
    it("uses the first one while it has credit, and reads the posts with the same key", async () => {
      open(10); await run();
      expect(used).toEqual(["one", "one"]);
    });
    it("goes on with the second one when the first is empty", async () => {
      open(12); bill = { one: 4.8, two: 1 };
      expect(await enoughFor([1.5])).toBe(true);
      await run();
      expect(used).toEqual(["two", "two"]);
    });
    it("goes on with the second one when Apify refuses the first", async () => {
      open(14); refuse = ["one"]; await run();
      expect(used).toEqual(["two", "two"]);
    });
    it("adds up what is left on both, run by run", async () => {
      open(18); bill = { one: 4.1, two: 3.9 };
      expect(await enoughFor([1.9])).toBe(false);
      expect(await enoughFor([0.8, 0.8, 0.2])).toBe(true);
      await Promise.all([0.8, 0.8, 0.2].map((usd) => runActor("a/b", {}, { usd, seconds: 60 })));
      expect([used.filter((k) => k === "one").length, used.filter((k) => k === "two").length]).toEqual([2, 4]);
    });
    it("stops when both are empty", async () => {
      open(16); bill = { one: 4.8, two: 4.9 };
      expect(await enoughFor([1.5])).toBe(false);
      await expect(run()).rejects.toThrow("daily limit");
      expect(used).toEqual([]);
    });
  });
  it("says so when there is no key", async () => {
    vi.stubEnv("APIFY_TOKEN", "");
    await expect(runActor("a/b", {}, { usd: 0.1, seconds: 10 })).rejects.toThrow("not connected");
    expect(calls).toEqual([]);
  });
});
