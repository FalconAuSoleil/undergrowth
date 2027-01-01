/**
 * Collects a past story once, with the same readers and the same comparison as the live app,
 * and writes it to public/cases/<slug>.json so that it opens instantly.
 *   pnpm case paris-october-2026            collect, then read with Gemini (3.50 $ of Apify at most)
 *   pnpm case paris-october-2026 --reuse    read the same posts again. Gemini may still search for copies (1.30 $ of Apify at most)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { collect, PREPARED } from "../lib/collect";
import { finish } from "../lib/grow";
import type { Field, Found, Network, Plan, Platform } from "../lib/types";

const slug = process.argv[2];
const file = `data/cases/${slug}.json`;
if (!slug || !existsSync(file)) throw new Error("Give the name of a file in data/cases, without .json");
const given = JSON.parse(readFileSync(file, "utf8")) as Omit<Plan, "from" | "to"> & { from: string; to: string };
const plan: Plan = { ...given, from: Date.parse(given.from), to: Date.parse(given.to) };

type Missing = [Platform, NonNullable<Network["missing"]>][];
const rawFile = `.cache/${slug}-posts.json`;
mkdirSync(".cache", { recursive: true });
const say = (t: string) => console.log(" ", t);

let raw: { posts: Found[]; missing: Missing; collectedAt: number };
if (process.argv.includes("--reuse") && existsSync(rawFile)) raw = JSON.parse(readFileSync(rawFile, "utf8"));
else {
  const c = await collect(plan, PREPARED, say);
  raw = { posts: c.posts, missing: [...c.missing], collectedAt: Date.now() };
  writeFileSync(rawFile, JSON.stringify(raw));
}
const field: Field = { ...(await finish(slug, plan, raw.posts, new Map(raw.missing), PREPARED, say)), collectedAt: raw.collectedAt };

mkdirSync("public/cases", { recursive: true });
writeFileSync(`public/cases/${slug}.json`, JSON.stringify(field));
const indexFile = "public/cases/index.json";
type Entry = { slug: string; title: string; verdict: string };
const index = existsSync(indexFile) ? (JSON.parse(readFileSync(indexFile, "utf8")) as Entry[]) : [];
const entry: Entry = { slug, title: plan.title, verdict: field.verdict.kind };
writeFileSync(indexFile, `${JSON.stringify(index.some((e) => e.slug === slug) ? index.map((e) => (e.slug === slug ? entry : e)) : [...index, entry], null, 1)}\n`);

console.log(field.verdict, field.work);
console.table(field.networks);
for (const g of field.groups) {
  console.log(`\n${g.name}: ${g.postIds.length} posts, ${g.accounts} accounts, ${g.how.join("+")}, ${g.level}, ${g.networks.join("+")}, ${g.views} views\n  ${g.does}`);
  for (const id of g.exhibit) { const p = field.posts.find((x) => x.id === id)!; console.log("   ", (g.how[0] === "spoken" ? p.heard ?? "" : p.text).slice(0, 140).replace(/\s+/g, " ")); }
}
