/**
 * TikTok, Instagram and Facebook have no open search. Apify runs public tools that read their public pages,
 * and charges for each post. Three brakes: a ceiling on every run, on the whole day, and on the whole month.
 * With a second key, the searches go on with it when the first account is empty. Each account has its own limits.
 */
const BASE = () => process.env.APIFY_BASE_URL ?? "https://api.apify.com";
const DAY_LIMIT = () => Number(process.env.APIFY_DAILY_USD ?? 1);
const MONTH_LIMIT = () => Number(process.env.APIFY_MONTHLY_USD ?? 4.5);

/** A network that could not be read, for a reason a visitor can understand. */
export class Missing extends Error {
  constructor(readonly why: "daily limit" | "not connected") { super(why); }
}

const today = () => new Date().toISOString().slice(0, 10);
/** The accounts, in the order we use them. */
const keys = () => [...new Set([process.env.APIFY_TOKEN, process.env.APIFY_TOKEN_2].filter((k): k is string => !!k))];
/** Runs of this server: their ceiling while they run, their real price after. Apify's own total lags a little. */
const mine: { key: string; day: string; usd: number; open: boolean }[] = [];
const bills = new Map<string, { at: number; day: string; usd: number; month: number }>();

class Refused extends Error {
  constructor(readonly status: number) { super(`Apify ${status}`); }
}

async function api<T>(key: string, path: string, init: RequestInit = {}, ms = 70_000): Promise<T> {
  const r = await fetch(`${BASE()}/v2/${path}`, { ...init, headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, signal: AbortSignal.timeout(ms), cache: "no-store" });
  if (!r.ok) throw new Refused(r.status);
  return (await r.json()) as T;
}

/** What one account spent, as Apify counts it: it holds across servers and restarts. */
async function spent(key: string): Promise<{ day: number; month: number }> {
  const day = today();
  let bill = bills.get(key);
  if (!bill || bill.day !== day || Date.now() - bill.at > 60_000) {
    const { data } = await api<{ data: { dailyServiceUsages: { date: string; totalUsageCreditsUsd: number }[] } }>(key, "users/me/usage/monthly", {}, 10_000);
    bill = { at: Date.now(), day, usd: data.dailyServiceUsages.find((d) => d.date.slice(0, 10) === day)?.totalUsageCreditsUsd ?? 0, month: data.dailyServiceUsages.reduce((s, d) => s + d.totalUsageCreditsUsd, 0) };
    bills.set(key, bill);
  }
  const sum = (open: boolean) => mine.filter((m) => m.key === key && m.day === day && m.open === open).reduce((s, m) => s + m.usd, 0);
  const now = Math.max(bill.usd, sum(false)) + sum(true);
  return { day: now, month: bill.month - bill.usd + now };
}

/**
 * Is there enough left for one whole search? Asked before Gemini does anything: an empty budget must cost nothing.
 * A search is several runs, and each run is paid by one account: what is left on two accounts can add up.
 */
export async function enoughFor(runs: number[]): Promise<boolean> {
  const all = keys();
  if (!all.length) return true;
  // A key that does not answer must not hide the other one.
  const answers = await Promise.allSettled(all.map(spent));
  const left = answers.flatMap((a) => (a.status === "fulfilled" ? [Math.min(DAY_LIMIT() - a.value.day, MONTH_LIMIT() - a.value.month)] : []));
  if (!left.length) throw (answers[0] as PromiseRejectedResult).reason;
  return [...runs].sort((a, b) => b - a).every((usd) => {
    const k = left.findIndex((l) => l + 1e-9 >= usd);
    if (k >= 0) left[k] -= usd;
    return k >= 0;
  });
}

/** One at a time: runs that start together must see each other before they choose an account. */
let turn: Promise<unknown> = Promise.resolve();
function reserve(key: string, usd: number) {
  const job = turn.then(async () => {
    const s = await spent(key);
    if (s.day + usd > DAY_LIMIT() + 1e-9 || s.month + usd > MONTH_LIMIT() + 1e-9) throw new Missing("daily limit");
    const entry = { key, day: today(), usd, open: true };
    mine.push(entry);
    return entry;
  });
  turn = job.catch(() => {});
  return job;
}

interface Run { id: string; status: string; defaultDatasetId: string; usageTotalUsd?: number }
const OVER = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"]);
/** Apify's answers when an account is empty, closed, or its key is wrong: nothing started, so another account can try. */
const NEXT = new Set([401, 402, 403]);

interface Ask { usd: number; seconds: number; floor?: number }

/**
 * Starts a tool, waits at most `seconds`, and keeps whatever it found by then. `usd` is the most that the posts we ask for can cost.
 * Some tools refuse a ceiling under a `floor`: there, the number of posts is what holds the price.
 */
export async function runActor<T>(actor: string, input: unknown, ask: Ask): Promise<T[]> {
  const all = keys();
  if (!all.length) throw new Missing("not connected");
  let last: unknown;
  for (const key of all) {
    try {
      return await runWith<T>(key, actor, input, ask);
    } catch (e) {
      if (!(e instanceof Missing) && !(e instanceof Refused && NEXT.has(e.status))) throw e;
      last = e;
    }
  }
  throw last;
}

async function runWith<T>(key: string, actor: string, input: unknown, { usd, seconds, floor = 0 }: Ask): Promise<T[]> {
  const entry = await reserve(key, usd);
  let started = false;
  try {
    const end = Date.now() + seconds * 1000;
    const left = () => Math.max(1, Math.min(55, Math.floor((end - Date.now()) / 1000)));
    let { data: run } = await api<{ data: Run }>(key, `acts/${actor.replace("/", "~")}/runs?maxTotalChargeUsd=${Math.max(usd, floor)}&timeout=${seconds}&waitForFinish=${left()}`, { method: "POST", body: JSON.stringify(input) });
    started = true;
    while (!OVER.has(run.status) && Date.now() < end) ({ data: run } = await api<{ data: Run }>(key, `actor-runs/${run.id}?waitForFinish=${left()}`));
    if (!OVER.has(run.status)) ({ data: run } = await api<{ data: Run }>(key, `actor-runs/${run.id}/abort`, { method: "POST" }));
    const items = await api<T[]>(key, `datasets/${run.defaultDatasetId}/items?clean=true&format=json`);
    if (run.usageTotalUsd) entry.usd = Math.min(usd, run.usageTotalUsd);
    if (!items.length && run.status !== "SUCCEEDED") throw new Error(`Apify run ${run.status}`);
    return items;
  } catch (e) {
    if (e instanceof Refused && !started) mine.splice(mine.indexOf(entry), 1);
    // Once a run has started, it is paid: never start it again on another account.
    throw started && e instanceof Refused ? new Error(e.message) : e;
  } finally {
    entry.open = false;
  }
}
