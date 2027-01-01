/**
 * Two questions, both answered on real background posts:
 *  1. False alarms: on everyday topics, never used for calibration, how many accounts does the detector connect?
 *  2. Blind spots: when we hide a swarm among real posts, how slow or how small must it be to escape?
 * Output: data/eval.json. `checked` is written by hand, after a look at the groups printed here.
 */
import { writeFileSync } from "node:fs";
import { bluesky } from "../lib/sources/bluesky";
import { findSync } from "../lib/detect/sync";
import { random } from "../world/layout";
import type { Post } from "../lib/types";

const TOPICS = ["pizza", "rainbow", "train delay", "homework", "wedding", "karaoke", "vaccine", "tomato", "lego", "guitar", "sunset", "dentist", "election", "inflation", "strike", "jazz", "penguin", "marmalade", "crossword", "eclipse", "sourdough", "bus", "library", "heat pump"];
const to = Date.now() - 86_400_000;
const from = to - 6 * 86_400_000;

const fields: { topic: string; posts: Post[] }[] = [];
for (let i = 0; i < TOPICS.length; i += 6) fields.push(...(await Promise.all(TOPICS.slice(i, i + 6).map(async (topic) => ({ topic, posts: await bluesky([{ lang: "en", q: topic }], from, to, 600).catch(() => []) })))));

let posts = 0;
let accounts = 0;
let tested = 0;
const alarms: { topic: string; accounts: number; gap: string; text: string }[] = [];
for (const f of fields) {
  posts += f.posts.length;
  accounts += new Set(f.posts.map((p) => p.author)).size;
  const r = findSync(f.posts);
  tested += r.tested;
  for (const g of r.groups) alarms.push({ topic: f.topic, accounts: g.outlets.length, gap: g.links.flatMap((l) => l.hits.map((h) => Math.round(h.gap))).slice(0, 6).join("/"), text: g.posts[0].text.replace(/\s+/g, " ").slice(0, 110) });
}
const flagged = alarms.reduce((s, a) => s + a.accounts, 0);
console.log({ topics: fields.length, posts, accounts, pairsTested: tested, groups: alarms.length, accountsFlagged: flagged });
for (const a of alarms) console.log(" ", a.topic, a.accounts, a.gap, "|", a.text);

// Swarms: real sentences taken from another topic, so that only the coordination is artificial.
const rnd = random(2027);
const lines = fields.flatMap((f) => f.posts).filter((p) => p.text.length > 90 && !p.links.length).map((p) => p.text);
const ACCOUNTS = [2, 5, 12];
const TEXTS = [1, 2, 4];
const JITTER = [5, 30, 120, 600, 3600];
const RUNS = 25;
const grid: { accounts: number; texts: number; jitter: number; found: number }[] = [];
for (const k of ACCOUNTS) for (const m of TEXTS) for (const jitter of JITTER) {
  let found = 0;
  for (let run = 0; run < RUNS; run++) {
    const bg = fields[Math.floor(rnd() * fields.length)].posts;
    const swarm: Post[] = [];
    for (let t = 0; t < m; t++) {
      const text = lines[Math.floor(rnd() * lines.length)];
      const at = from + rnd() * (to - from);
      for (let a = 0; a < k; a++) swarm.push({ id: `s${t}-${a}`, platform: "bluesky", author: `swarm-${a}`, authorIsPublic: false, url: null, t: at + rnd() * jitter * 1000, preciseTime: true, text, lang: "en", links: [], authorSince: null, declaredBot: false });
    }
    const caught = new Set(findSync([...bg, ...swarm]).groups.flatMap((g) => g.outlets).filter((o) => o.startsWith("swarm-")));
    found += caught.size / k;
  }
  grid.push({ accounts: k, texts: m, jitter, found: +(found / RUNS).toFixed(2) });
}
console.log("\nShare of the swarm caught. Columns: copies spread over", JITTER.map((j) => (j < 60 ? `${j}s` : `${j / 60}min`)).join(", "));
for (const k of ACCOUNTS) for (const m of TEXTS) console.log(`${String(k).padStart(3)} accounts, ${m} text${m > 1 ? "s" : " "}:`, grid.filter((g) => g.accounts === k && g.texts === m).map((g) => `${Math.round(g.found * 100)}%`.padStart(5)).join(" "));
writeFileSync("data/eval.json", `${JSON.stringify({ measuredAt: new Date().toISOString().slice(0, 10), falseAlarms: { topics: fields.length, posts, accounts, pairsTested: tested, groups: alarms.length, accountsFlagged: flagged, checked: null }, swarms: grid }, null, 1)}\n`);
