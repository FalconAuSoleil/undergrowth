import { Missing } from "./sources/apify";
import { facebook } from "./sources/facebook";
import { instagram } from "./sources/instagram";
import { press } from "./sources/press";
import type { Search } from "./sources/search";
import { tiktok } from "./sources/tiktok";
import { youtube } from "./sources/youtube";
import type { Found, Network, Plan, Platform } from "./types";
import { NAME } from "./words";

/** Posts asked from each network. Every post from Apify costs money, and the host stops a visit after five minutes. */
export type Size = Record<Platform, number> & { listen: number; seconds: number; /** Extra searches that Gemini may decide to run, and where. */ follow: { searches: number; networks: Platform[]; seconds: number } };
export const LIVE: Size = { tiktok: 250, instagram: 120, facebook: 40, youtube: 200, press: 60, listen: 150, seconds: 165, follow: { searches: 2, networks: ["youtube", "instagram"], seconds: 30 } };
/** The most that each Apify run of one visit can cost: TikTok twice, Facebook, Instagram, and two searches of Gemini. A test checks them. */
export const LIVE_RUNS = [0.81, 0.81, 0.19, 0.13, 0.03, 0.03];
/** The prepared examples are collected once, so they can go further. */
export const PREPARED: Size = { tiktok: 150, instagram: 150, facebook: 150, youtube: 140, press: 90, listen: 400, seconds: 600, follow: { searches: 10, networks: ["youtube", "instagram", "tiktok", "facebook"], seconds: 240 } };

const READERS: Record<Exclude<Platform, "press">, (s: Search) => Promise<Found[]>> = { tiktok, instagram, youtube, facebook };

/** Asks every network at the same time. One that fails is missing, and the page says so. */
export async function collect(plan: Plan, size: Size, say: (text: string) => void = () => {}): Promise<{ posts: Found[]; missing: Map<Platform, NonNullable<Network["missing"]>> }> {
  const missing = new Map<Platform, NonNullable<Network["missing"]>>();
  const step = async (platform: Platform, run: Promise<Found[]>) => {
    try {
      const posts = await run;
      say(`${NAME[platform]}: ${posts.length} ${platform === "press" ? "articles" : "posts"}.`);
      return posts;
    } catch (e) {
      if (!(e instanceof Missing)) console.error("collect", platform, (e as Error).message?.slice(0, 160));
      missing.set(platform, e instanceof Missing ? e.why : "no answer");
      say(`${NAME[platform]} did not answer.`);
      return [];
    }
  };
  const networks = (Object.keys(READERS) as (keyof typeof READERS)[]).map((p) => step(p, READERS[p]({ plan, max: size[p], seconds: size.seconds })));
  const posts = (await Promise.all([...networks, step("press", press(plan.queries, plan.from, plan.to, size.press))])).flat();
  return { posts, missing };
}
