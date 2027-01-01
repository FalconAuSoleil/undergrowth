import type { Draft } from "../detect/groups";
import { overlaps } from "../detect/text";
import { maskHandles } from "../sources/privacy";
import { pool } from "../sources/http";
import { press } from "../sources/press";
import { facebook } from "../sources/facebook";
import { instagram } from "../sources/instagram";
import type { Search } from "../sources/search";
import { tiktok } from "../sources/tiktok";
import { youtube } from "../sources/youtube";
import type { Found, Group, Plan, Platform, Work } from "../types";
import { NAME, total } from "../words";
import { DATA_RULE, gemini, patient, THINKER } from "./client";

export type Traced = Pick<Group, "more" | "source">;
const NOTHING: Traced = { more: null, source: null };
const SEARCH: Partial<Record<Platform, (s: Search) => Promise<Found[]>>> = { youtube, instagram, tiktok, facebook };
const DAY = 86_400_000;
const ROUNDS = 4;

/** Which of these posts carry the text of the group? The same rule as everywhere else: eight words, four fifths in common. */
const copies = (text: string, found: Found[]) => {
  const same = new Set(overlaps([{ author: "", text }, ...found.map((p) => ({ author: p.who, text: p.text }))]).filter((o) => o.a === 0).map((o) => o.b - 1));
  return found.filter((_, i) => same.has(i));
};
/** A headline is short: it counts when most of it is inside the text. */
const printed = (text: string, news: Found[]) => {
  const o = overlaps([{ author: "", text }, ...news.map((p) => ({ author: p.who, text: p.text }))], 6, 0.8, 0.1).filter((x) => x.a === 0)[0];
  return o ? news[o.b - 1] : null;
};

interface Call { id: string; name: string; arguments?: Record<string, unknown> }

/**
 * Follows a text. Gemini picks the rarest words, the language and the network, reads what comes back, and tries again or stops.
 * It only decides where to look. The code compares the texts, and keeps the count.
 */
async function follow(plan: Plan, draft: Draft, posts: Map<string, Found>, networks: Platform[], left: { n: number }, seconds: number, work: Work, say: (t: string) => void): Promise<Traced> {
  const text = posts.get(draft.exhibit[0])!.text;
  const more = new Map<string, Found>();
  let source: Traced["source"] = null;

  const run = async ({ name, arguments: a = {} }: Call): Promise<unknown> => {
    const words = String(a.words ?? "").replace(/["#@]/g, " ").trim().slice(0, 90);
    if (words.split(/\s+/).length < 2) return { error: "Give at least two words." };
    if (name === "find_news") {
      work.searches++;
      const lang = plan.languages.includes(String(a.language)) ? String(a.language) : plan.languages[0] ?? "en";
      const news = await press([{ lang, q: words }], plan.from - 7 * DAY, plan.to + DAY, 30);
      const hit = printed(text, news);
      if (hit?.url) source = { name: hit.author, url: hit.url };
      return { articles: news.length, same_words: !!hit, headlines: news.slice(0, 8).map((p) => p.text.slice(0, 140)) };
    }
    const network = networks.find((n) => n === a.network);
    if (!network) return { error: `Choose one of: ${networks.join(", ")}.` };
    if (left.n <= 0) return { error: "No search left. Stop here." };
    left.n--;
    work.searches++;
    say(`Gemini is looking for more copies on ${NAME[network]}.`);
    const found = (await SEARCH[network]!({ plan: { ...plan, queries: [{ lang: plan.languages[0] ?? "en", q: words }], hashtags: [] }, max: 15, seconds, light: true })).filter((p) => !posts.has(p.id));
    const same = copies(text, found);
    same.forEach((p) => more.set(p.id, p));
    return { posts: found.length, new_copies: same.length, examples: found.slice(0, 5).map((p) => maskHandles(p.text).slice(0, 120)) };
  };

  const history: unknown[] = [{ type: "user_input", content: [{ type: "text", text: `Story: ${plan.topic}\nAlready seen: ${draft.postIds.length} posts from ${draft.accounts} accounts on ${draft.networks.map((n) => NAME[n]).join(", ")}.\n<text>${maskHandles(text).slice(0, 700)}</text>` }] }];
  for (let round = 0; round < ROUNDS; round++) {
    const r = await patient(() => gemini().interactions.create({
      model: THINKER,
      store: false,
      system_instruction: `Several accounts posted the same text. You follow this text: where else is it, and did a newspaper publish it first? ${DATA_RULE}
- find_news first, once. If the text comes from the news, copying it is ordinary, and you can stop.
- Then find_posts, on the networks where this text may also live. Use three to six words in a row that only this text has. Never use common words alone.
- If a search brings nothing, try other words from the text, or another network, once. If it brings copies, try another network.
- Stop as soon as more searches would not help. Then answer with the word "done".`,
      input: history as never,
      tools: [
        { type: "function", name: "find_news", description: "Searches news articles of these days. Says if a headline has the same words.", parameters: { type: "object", properties: { words: { type: "string", description: "Three to six words from the text" }, language: { type: "string", enum: plan.languages } }, required: ["words", "language"] } },
        { type: "function", name: "find_posts", description: "Searches public posts on one network. Says how many new posts carry the same text.", parameters: { type: "object", properties: { network: { type: "string", enum: networks }, words: { type: "string", description: "Three to six rare words, in the order of the text" } }, required: ["network", "words"] } },
      ],
      generation_config: { thinking_level: "low" },
    }, { timeout: 30_000 }));
    const steps = r.steps ?? [];
    const calls = steps.filter((x) => x.type === "function_call") as unknown as Call[];
    if (!calls.length) break;
    history.push(...steps);
    for (const c of calls) {
      const result = await run(c).catch(() => ({ error: "This network did not answer." }));
      history.push({ type: "function_result", name: c.name, call_id: c.id, result: [{ type: "text", text: JSON.stringify(result) }] });
    }
  }
  const list = [...more.values()];
  return { source, more: list.length ? { posts: list.length, accounts: new Set(list.map((p) => p.who)).size, views: total(list.map((p) => p.views)) } : null };
}

/**
 * Gemini follows the most seen texts. What it finds stays apart from the first search:
 * if we look harder for copies than for anything else, they cannot count in "a part of the views".
 */
export async function trace(plan: Plan, drafts: Draft[], posts: Found[], o: { searches: number; networks: Platform[]; seconds: number }, work: Work, say: (t: string) => void): Promise<Map<string, Traced>> {
  const of = new Map(posts.map((p) => [p.id, p]));
  const out = new Map<string, Traced>(drafts.map((d) => [d.id, NOTHING]));
  const left = { n: o.searches };
  const top = drafts.filter((d) => d.how.includes("written")).sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, Math.max(3, Math.ceil(o.searches / 2)));
  const job = pool(top, 3, async (d) => { out.set(d.id, await follow(plan, d, of, o.networks, left, Math.min(35, o.seconds), work, say)); });
  await Promise.race([job, new Promise((r) => setTimeout(r, o.seconds * 1000))]);
  return new Map(out);
}
