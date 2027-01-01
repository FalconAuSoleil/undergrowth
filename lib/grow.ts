import watchlist from "../data/watchlist.json" with { type: "json" };
import { findRoots } from "./detect/roots";
import { matcher, relevance } from "./detect/text";
import { measureReach } from "./detect/reach";
import { judge } from "./detect/verdict";
import { challenge } from "./gemini/skeptic";
import { Refusal, scout } from "./gemini/scout";
import { sortPosts } from "./gemini/sorter";
import { bluesky } from "./sources/bluesky";
import { mastodon } from "./sources/mastodon";
import { pravdaNow } from "./sources/pravda";
import { press } from "./sources/press";
import { maskHandles } from "./sources/privacy";
import { telegram } from "./sources/telegram";
import type { Field, GrowEvent, Plan, Platform, Post } from "./types";

const MINUTE = 60_000;

/**
 * What leaves the server. Long texts are needed to compare, not to display.
 * A private person's post is a short excerpt, without handles, without the age of the account,
 * and with its time rounded to the minute unless that time is the evidence.
 */
export const trim = (posts: Post[], roots: Field["roots"]): Post[] => {
  const wired = new Set(roots.flatMap((r) => r.postIds));
  return posts.map((p) => {
    const held = wired.has(p.id);
    if (p.authorIsPublic) return { ...p, links: [], text: p.text.slice(0, held ? 600 : 300) };
    return { ...p, links: [], authorSince: null, url: null, seen: undefined, t: held ? p.t : Math.floor(p.t / MINUTE) * MINUTE, text: maskHandles(p.text).slice(0, held ? 600 : 240) };
  });
};

/** From collected posts to a finished field. Shared by the live route and by the prepared cases. */
export async function finish(slug: string, plan: Plan, collected: Post[], coverage: Field["coverage"], say: (text: string) => void = () => {}): Promise<Field> {
  const posts = [...collected].sort((a, b) => a.t - b.t);
  say(`Gemini is reading ${posts.length.toLocaleString("en-US")} posts.`);
  const { stories, kept, dropped } = await sortPosts(plan, posts);
  say("Looking for posts that share the same text.");
  const found = findRoots(kept, undefined, relevance(plan.keywords));
  const open = found.roots.filter((r) => r.kind === "sync").length;
  if (open) say("Gemini is looking for a normal reason.");
  // If the challenge cannot run, nothing unproven is shown: silence must not count as guilt.
  const checked = await challenge(found.roots, found.actors, kept).catch(() => ({
    roots: found.roots.filter((r) => found.actors.find((a) => a.id === r.actorId)?.attribution === "documented"),
    cleared: [],
  }));
  const { cleared } = checked;
  const { roots, reach } = measureReach(kept, checked.roots);
  const actors = found.actors.filter((a) => roots.some((r) => r.actorId === a.id));
  return { slug, plan, collectedAt: Date.now(), posts: trim(kept, roots), stories, roots, actors, cleared, sortedBy: "gemini", dropped, reach, verdict: judge(kept, roots, actors), coverage };
}

export async function* grow(request: string): AsyncGenerator<GrowEvent> {
  const queue: GrowEvent[] = [];
  let wake = () => {};
  const push = (e: GrowEvent) => { queue.push(e); wake(); };
  const say = (text: string) => push({ type: "say", text });

  const work = (async () => {
    say(/youtu/.test(request) ? "Gemini is watching the video." : "Gemini is choosing what to look for.");
    const { plan, channelTerms, watch } = await scout(request);
    push({ type: "plan", plan });
    say(`Searching “${plan.title}” in ${plan.languages.length === 1 ? "one language" : `${plan.languages.length} languages`}.`);
    const { from, to } = plan;
    const onTopic = matcher(plan.keywords);
    const coverage: Field["coverage"] = [];
    const channels = [...new Set(watch.flatMap((l) => (watchlist.channels as Record<string, string[]>)[l].slice(0, 30)))];
    const step = async (platform: Platform, label: string, run: Promise<Post[]>) => {
      const posts = await run.catch(() => null);
      coverage.push({ platform, label, posts: posts?.length ?? 0, ok: posts !== null });
      say(posts ? `${label}: ${posts.length.toLocaleString("en-US")} ${posts.length === 1 ? "post" : "posts"}.` : `${label} did not answer.`);
      return posts ?? [];
    };
    const all = (await Promise.all([
      step("bluesky", "Bluesky", bluesky(plan.queries, from, to, 1300)),
      step("mastodon", "Mastodon", mastodon(plan.hashtags, from, to)),
      step("press", "News articles", press(plan.queries, from, to)),
      step("telegram", "Telegram channels", telegram(channels, channelTerms, from, to, 2).then((l) => l.filter((p) => onTopic(p.text)))),
      step("site", "Pravda websites, latest articles", to > Date.now() - 2 * 86_400_000 ? pravdaNow(plan.languages, onTopic, from, to) : Promise.resolve([])),
    ])).flat();
    if (all.length < 12) throw new Refusal("We found very few public posts about that. Try other words, or a bigger story.");
    push({ type: "field", field: await finish(`live-${Date.now().toString(36)}`, plan, all, coverage, say) });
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
