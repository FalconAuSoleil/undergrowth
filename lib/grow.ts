import { collect, LIVE, LIVE_USD, type Size } from "./collect";
import { findGroups } from "./detect/groups";
import { levelOf, signsOf } from "./detect/impact";
import { judge } from "./detect/verdict";
import { trace } from "./gemini/detective";
import { explain } from "./gemini/explainer";
import { hear } from "./gemini/listener";
import { footage, reworded } from "./gemini/matcher";
import { Refusal, scout } from "./gemini/scout";
import { sortPosts } from "./gemini/themes";
import { enoughFor } from "./sources/apify";
import { maskHandles, roundly } from "./sources/privacy";
import type { Field, Found, Group, GrowEvent, Network, Pair, Plan, Platform, Post, Work } from "./types";
import { total } from "./words";

const MINUTE = 60_000;
const BROKE = "We reached the search limit for now. Each search costs money. Open an example, or come back tomorrow.";
const ORDER: Platform[] = ["tiktok", "instagram", "youtube", "facebook", "press"];

/**
 * What leaves the server. Long texts are needed to compare, not to display.
 * A private person's post is a short excerpt, without handles or link, with a rounded time and rounded counters.
 */
export const trim = (posts: Found[], groups: Pick<Group, "postIds">[]): Post[] => {
  const held = new Set(groups.flatMap((g) => g.postIds));
  return posts.map((p) => {
    const max = held.has(p.id) ? 600 : 240;
    const cut = (s: string) => (p.authorIsPublic ? s : maskHandles(s)).slice(0, max);
    return {
      id: p.id, platform: p.platform, author: p.author, authorIsPublic: p.authorIsPublic, lang: p.lang,
      url: p.authorIsPublic ? p.url : null,
      t: p.authorIsPublic ? p.t : Math.floor(p.t / MINUTE) * MINUTE,
      listed: p.listed, text: cut(p.text), heard: p.heard === null ? null : cut(p.heard),
      views: p.authorIsPublic ? p.views : roundly(p.views), likes: p.authorIsPublic ? p.likes : roundly(p.likes),
    };
  });
};

/** From collected posts to a finished field. Shared by the live route and by the prepared examples. */
export async function finish(slug: string, plan: Plan, collected: Found[], missing: Map<Platform, NonNullable<Network["missing"]>>, size: Size, say: (text: string) => void = () => {}): Promise<Field> {
  const found = [...collected].sort((a, b) => a.t - b.t);
  const videos = Math.min(size.listen, found.filter((p) => p.video).length);
  if (videos) say(`Gemini is listening to ${videos} videos.`);
  const work: Work = { pairs: 0, checks: 0, unsure: 0, searches: 0 };
  const { posts: listened, reels } = await hear(found, size.listen, Math.min(size.seconds * 0.55, 300), plan.names);
  say(`Gemini is reading ${found.length.toLocaleString("en-US")} posts to find the themes.`);
  say("Gemini is comparing every post with the others.");
  // A comparison that fails is a comparison we do not have. The words are still compared by the code.
  const without = (what: string) => (e: unknown): Pair[] => { console.error(what, (e as { status?: number }).status ?? "", (e as Error).message?.slice(0, 160)); return []; };
  const [{ about, themes, kept: heard, dropped }, again, video] = await Promise.all([
    sortPosts(plan, listened, work),
    reworded(listened, work).catch(without("reworded")),
    footage(listened, reels, work).catch(without("footage")),
  ]);
  const seen = { reworded: again, video, searched: plan.hashtags };
  const drafts = findGroups(heard, seen);
  if (drafts.length) say(`${drafts.length === 1 ? "One group shares" : `${drafts.length} groups share`} a text or a video. Gemini is following them.`);
  const traced = await trace(plan, drafts, listened, size.follow, work, say);
  if (drafts.length) say("Gemini is looking for an ordinary reason.");
  const named = await explain(plan, drafts.map((d) => ({ ...d, ...traced.get(d.id)! })), heard, work);
  // Every number on the page comes from the posts that leave the server, so that anyone can add them up again.
  const posts = trim(heard, named);
  const viewsOf = new Map(posts.map((p) => [p.id, p.views]));
  // Accounts that work together often do it on more than one story: we look for their habits in everything we collected.
  const everywhere = findGroups(listened, seen);
  const groups = named.map(({ ordinary, ...g }): Group => {
    const signs = signsOf(g, everywhere, listened, themes);
    return { ...g, views: total(g.postIds.map((id) => viewsOf.get(id) ?? null)), signs, level: ordinary ? "shared" : levelOf(signs, g.tactics, g.accounts, g.postIds.length) };
  });
  const networks = ORDER.map((platform): Network => {
    const mine = posts.filter((p) => p.platform === platform);
    return { platform, posts: mine.length, views: total(mine.map((p) => p.views)), likes: total(mine.map((p) => p.likes)), heard: mine.filter((p) => p.heard !== null).length, missing: missing.get(platform) ?? null };
  });
  return { slug, plan, about, collectedAt: Date.now(), posts, themes, groups, networks, dropped, work, verdict: judge({ posts, groups }) };
}

export async function* grow(request: string): AsyncGenerator<GrowEvent> {
  const queue: GrowEvent[] = [];
  let wake = () => {};
  const push = (e: GrowEvent) => { queue.push(e); wake(); };
  const say = (text: string) => push({ type: "say", text });

  const work = (async () => {
    if (process.env.GEMINI_API_KEY && !(await enoughFor(LIVE_USD))) throw new Refusal(BROKE);
    say(/youtu/.test(request) ? "Gemini is watching the video." : "Gemini is choosing what to look for.");
    const plan = await scout(request);
    say(`Searching “${plan.title}” on TikTok, Instagram, YouTube and Facebook.`);
    const { posts, missing } = await collect(plan, LIVE, say);
    const social = posts.filter((p) => p.platform !== "press");
    if (!social.length && [...missing.values()].includes("daily limit")) throw new Refusal(BROKE);
    if (!social.length && missing.size) throw new Refusal("The social networks did not answer. Try again later, or open an example.");
    if (social.length < 12) throw new Refusal("We found very few public posts about that. Try other words, or a bigger story.");
    push({ type: "field", field: await finish(`live-${Date.now().toString(36)}`, plan, posts, missing, LIVE, say) });
  })();

  let failure: unknown = null;
  let over = false;
  work.catch((e) => { failure = e; }).finally(() => { over = true; wake(); });
  while (!over || queue.length) {
    while (queue.length) yield queue.shift()!;
    if (!over) await new Promise<void>((r) => { wake = r; if (queue.length || over) r(); });
  }
  if (failure) throw failure;
}
