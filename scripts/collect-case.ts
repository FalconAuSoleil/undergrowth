/**
 * Collects a past event once, with the same collectors and the same detector as the live app,
 * and writes it to public/cases/<slug>.json so that it opens instantly.
 *   pnpm case paris-october-2026            collect, then sort with Gemini
 *   pnpm case paris-october-2026 --reuse    sort again what was already collected
 * Without GEMINI_API_KEY the posts are grouped by the keywords of the case file, and the page says so.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import watchlist from "../data/watchlist.json" with { type: "json" };
import { bluesky } from "../lib/sources/bluesky";
import { mastodon } from "../lib/sources/mastodon";
import { press } from "../lib/sources/press";
import { telegram } from "../lib/sources/telegram";
import { parseArticle, toPost } from "../lib/sources/pravda";
import { pool } from "../lib/sources/http";
import { matcher, relevance } from "../lib/detect/text";
import { finish, trim } from "../lib/grow";
import { findRoots } from "../lib/detect/roots";
import { measureReach } from "../lib/detect/reach";
import { judge } from "../lib/detect/verdict";
import type { Field, Plan, Platform, Post } from "../lib/types";

interface Case { slug: string; plan: Plan; telegramTerms: string[]; watch: string[]; editions: string[]; blueskyBudget: number; byKeyword: { elsewhere: string[]; here: string[]; stories: { title: string; keywords: string[] }[] } }
const slug = process.argv[2];
const c = JSON.parse(readFileSync(`data/cases/${slug}.json`, "utf8")) as Case;
c.plan.from = Date.parse(c.plan.from as unknown as string);
c.plan.to = Date.parse(c.plan.to as unknown as string);
const { from, to } = c.plan;
const rawFile = `.cache/${slug}-raw.json`;
type Raw = { posts: Post[]; coverage: Field["coverage"]; collectedAt: number };

async function collect(): Promise<Raw> {
const onTopic = matcher(c.plan.keywords);
const coverage: Field["coverage"] = [];
async function step(platform: Platform, label: string, run: () => Promise<Post[]>): Promise<Post[]> {
  const t = Date.now();
  const posts = await run().catch((e: Error) => (console.log(`${label}: ${e.message}`), null));
  coverage.push({ platform, label, posts: posts?.length ?? 0, ok: posts !== null });
  console.log(`${label.padEnd(24)} ${String(posts?.length ?? "failed").padStart(5)}  ${((Date.now() - t) / 1000).toFixed(1)}s`);
  return posts ?? [];
}

const channels = [...new Set(c.watch.flatMap((l) => (watchlist.channels as Record<string, string[]>)[l] ?? []))];
const [sky, masto, news, tg] = await Promise.all([
  step("bluesky", "Bluesky", () => bluesky(c.plan.queries, from, to, c.blueskyBudget)),
  step("mastodon", "Mastodon", () => mastodon(c.plan.hashtags, from, to)),
  step("press", "News articles", () => press(c.plan.queries, from, to)),
  step("telegram", "Telegram channels", () => telegram(channels, c.telegramTerms, from, to, 8).then((l) => l.filter((p) => onTopic(p.text)))),
]);

/** Articles of the network published within ten minutes after a matching channel post. Pages are cached on disk. */
const sites = await step("site", "Pravda websites", async () => {
  mkdirSync(".cache", { recursive: true });
  const ua = { "user-agent": "Mozilla/5.0 (compatible; undergrowth/0.1; public-interest research)" };
  const pages: { url: string; t: number }[] = [];
  for (const sub of c.editions) {
    const file = `.cache/${slug}-${sub}-urls.json`;
    if (!existsSync(file)) {
      const index = await (await fetch(`https://${sub}.news-pravda.com/sitemap.xml`, { headers: ua, signal: AbortSignal.timeout(15000) })).text();
      const maps = [...index.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g)].map((m) => ({ url: m[1], t: Date.parse(m[2]) })).filter((m) => m.t >= from).sort((a, b) => a.t - b.t).slice(0, 2);
      const urls: [string, number][] = [];
      for (const m of maps) {
        try {
          const xml = gunzipSync(Buffer.from(await (await fetch(m.url, { headers: ua, signal: AbortSignal.timeout(25000) })).arrayBuffer())).toString();
          for (const u of xml.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)/g)) { const t = Date.parse(u[2]); if (t >= from && t <= to) urls.push([u[1], t]); }
        } catch (e) { console.log(`  ${m.url}: ${(e as Error).message}`); }
      }
      if (urls.length) writeFileSync(file, JSON.stringify(urls));
      else continue;
    }
    for (const [url, t] of JSON.parse(readFileSync(file, "utf8")) as [string, number][]) pages.push({ url, t });
  }
  console.log(`  ${pages.length} articles in the window`);
  pages.sort((a, b) => a.t - b.t);
  const near = new Set<string>();
  for (const p of tg) for (const a of pages) { if (a.t > p.t + 600_000) break; if (a.t >= p.t) near.add(a.url); }
  const cacheFile = `.cache/${slug}-pages.json`;
  const cache: Record<string, ReturnType<typeof parseArticle>> = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
  const todo = [...near].filter((u) => !(u in cache)).slice(0, 2500);
  console.log(`  ${near.size} candidates, ${todo.length} to read`);
  const deadline = Date.now() + 80_000;
  await pool(todo, 8, async (u) => {
    if (Date.now() > deadline) return;
    cache[u] = parseArticle(await (await fetch(u, { headers: ua, signal: AbortSignal.timeout(8000) })).text());
  });
  writeFileSync(cacheFile, JSON.stringify(cache));
  const left = [...near].filter((u) => !(u in cache)).length;
  if (left) console.log(`  ${left} pages still unread, run again to finish`);
  const cited = new Set(tg.map((p) => p.author.toLowerCase()));
  return [...near].flatMap((u) => {
    const a = cache[u];
    if (!a || !(a.t >= from && a.t <= to) || !a.links.some((l) => cited.has(l.toLowerCase().split("/").slice(0, 2).join("/"))) || !onTopic(`${a.title} ${a.body}`)) return [];
    return [toPost(new URL(u).host, u, a.t, a.title, a.body, a.links)];
  });
});

const posts = [...sky, ...masto, ...news, ...tg, ...sites].sort((a, b) => a.t - b.t);
return { posts, coverage, collectedAt: Date.now() };
}

/** Same rules as the live path, except that words from the case file replace Gemini. */
function finishByKeyword(raw: Raw): Field {
  const { elsewhere, here, stories: shelves } = c.byKeyword;
  const far = matcher(elsewhere);
  const near = matcher(here);
  const kept = raw.posts.filter((p) => !elsewhere.length || !far(p.text) || near(p.text));
  const used = new Set<string>();
  const stories = shelves
    .map(({ title, keywords }, i) => {
      const fits = keywords.length ? matcher(keywords) : () => true;
      return { id: `s${i}`, title, postIds: kept.filter((p) => !used.has(p.id) && fits(p.text)).map((p) => (used.add(p.id), p.id)) };
    })
    .filter((s) => s.postIds.length);
  const found = findRoots(kept, undefined, relevance(c.plan.keywords));
  // Nobody looked for an innocent explanation here, so only documented actors are shown.
  const { roots, reach } = measureReach(kept, found.roots.filter((r) => found.actors.find((a) => a.id === r.actorId)?.attribution === "documented"));
  const actors = found.actors.filter((a) => roots.some((r) => r.actorId === a.id));
  return { slug, plan: c.plan, collectedAt: raw.collectedAt, posts: trim(kept, roots), stories, roots, actors, cleared: [], sortedBy: "keywords", dropped: raw.posts.length - kept.length, reach, verdict: judge(kept, roots, actors), coverage: raw.coverage };
}

const reuse = process.argv.includes("--reuse") && existsSync(rawFile);
const raw = reuse ? (JSON.parse(readFileSync(rawFile, "utf8")) as Raw) : await collect();
if (!reuse) writeFileSync(rawFile, JSON.stringify(raw));
const field = process.env.GEMINI_API_KEY
  ? { ...(await finish(slug, c.plan, raw.posts, raw.coverage, (t) => console.log(" ", t))), collectedAt: raw.collectedAt }
  : finishByKeyword(raw);

mkdirSync("public/cases", { recursive: true });
writeFileSync(`public/cases/${slug}.json`, JSON.stringify(field));
const indexFile = "public/cases/index.json";
type Entry = { slug: string; title: string; verdict: string };
const index = existsSync(indexFile) ? (JSON.parse(readFileSync(indexFile, "utf8")) as Entry[]) : [];
const entry: Entry = { slug, title: c.plan.title, verdict: field.verdict.kind };
writeFileSync(indexFile, `${JSON.stringify(index.some((e) => e.slug === slug) ? index.map((e) => (e.slug === slug ? entry : e)) : [...index, entry], null, 1)}\n`);

console.log({ sortedBy: field.sortedBy, posts: field.posts.length, dropped: field.dropped, verdict: field.verdict, reach: field.reach });
for (const s of field.stories) console.log(" ", String(s.postIds.length).padStart(5), s.title);
for (const r of field.roots) {
  console.log(r.kind, r.postIds.length, r.outlets.slice(0, 5).join(", "), "|", r.evidence, r.luck ?? "", "|", r.actorId, r.reach);
  for (const id of r.exhibit ?? []) console.log("     ", field.posts.find((p) => p.id === id)?.text.slice(0, 130).replace(/\s+/g, " "));
}
