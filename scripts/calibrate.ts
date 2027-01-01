/**
 * Measures how fast ordinary people repeat each other, on topics nobody has a reason to manipulate.
 * Output: data/reaction.json, the only reference the detector uses to call a delay "too fast".
 */
import { writeFileSync } from "node:fs";
import { bluesky } from "../lib/sources/bluesky";
import { median } from "../lib/detect/sync";

const TOPICS = [
  "recipe", "birdwatching", "knitting", "astronomy", "chess", "museum", "marathon", "gardening", "film review", "new album",
  "football", "board games", "bakery", "hiking", "photography", "cycling", "book review", "concert", "aurora", "dinosaur",
  "theatre", "basketball", "tennis", "podcast", "video game", "wildlife", "architecture", "cheese", "coffee", "comics",
  "anime", "volcano", "telescope", "orchestra", "poetry", "ski",
];
const to = Date.now() - 86_400_000;
const from = to - 10 * 86_400_000;

/** Delays by pair of accounts: two feeds wired to the same source repeat each other all week, and still count once. */
const byPair = new Map<string, number[]>();
let posts = 0;
for (let i = 0; i < TOPICS.length; i += 6) {
  const batch = await Promise.all(TOPICS.slice(i, i + 6).map((q) => bluesky([{ lang: "en", q }], from, to, 620).catch(() => [])));
  for (const list of batch) {
    posts += list.length;
    const byLink = new Map<string, { a: string; t: number }[]>();
    for (const p of list) if (!p.declaredBot) for (const l of p.links) (byLink.get(l) ?? byLink.set(l, []).get(l)!).push({ a: p.author, t: p.t });
    for (const shares of byLink.values()) {
      const pairs: { key: string; s: number }[] = [];
      for (let x = 0; x < shares.length; x++) for (let y = x + 1; y < shares.length; y++) {
        const s = Math.abs(shares[x].t - shares[y].t) / 1000;
        if (shares[x].a !== shares[y].a && s <= 86_400) pairs.push({ key: [shares[x].a, shares[y].a].sort().join("|"), s });
      }
      // A link shared a hundred times must not outweigh all the others.
      pairs.sort((a, b) => a.s - b.s);
      const stride = Math.max(1, pairs.length / 20);
      for (let k = 0; k < pairs.length; k += stride) {
        const p = pairs[Math.floor(k)];
        (byPair.get(p.key) ?? byPair.set(p.key, []).get(p.key)!).push(p.s);
      }
    }
  }
}
const delays = [...byPair.values()].map(median);

const logs = delays.map((d) => Math.log(Math.max(1, d)));
const mu = median(logs);
const mad = 1.4826 * median(logs.map((l) => Math.abs(l - mu)));
// Stay on the safe side: widen the curve until it predicts at least as many fast repeats as we really saw.
const seen = (s: number) => logs.filter((l) => l <= Math.log(s)).length / logs.length;
const { normalCdf } = await import("../lib/detect/luck");
let sigma = mad;
while ([30, 60, 300].some((s) => normalCdf((Math.log(s) - mu) / sigma) < seen(s)) && sigma < 6) sigma += 0.01;

const out = { mu: +mu.toFixed(3), sigma: +sigma.toFixed(3), samples: delays.length, posts, topics: TOPICS, measuredAt: new Date().toISOString().slice(0, 10) };
console.log(out, { medianMinutes: Math.exp(mu) / 60, robustSigma: +mad.toFixed(3), under30s: seen(30), under60s: seen(60), under5min: seen(300) });
if (delays.length >= 150) writeFileSync("data/reaction.json", `${JSON.stringify(out, null, 2)}\n`);
else console.log("Too few samples, file left unchanged");
