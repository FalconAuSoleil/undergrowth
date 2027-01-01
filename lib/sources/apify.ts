/**
 * TikTok, Instagram and Facebook have no open search. Apify runs public tools that read their public pages,
 * and charges for each post. Two brakes: a ceiling on every run, and a ceiling on the whole day.
 */
const BASE = () => process.env.APIFY_BASE_URL ?? "https://api.apify.com";
const DAY_LIMIT = () => Number(process.env.APIFY_DAILY_USD ?? 1);

/** A network that could not be read, for a reason a visitor can understand. */
export class Missing extends Error {
  constructor(readonly why: "daily limit" | "not connected") { super(why); }
}

const today = () => new Date().toISOString().slice(0, 10);
/** Runs of this server: their ceiling while they run, their real price after. Apify's own total lags a little. */
const mine: { day: string; usd: number; open: boolean }[] = [];
let bill: { at: number; day: string; usd: number } | null = null;

async function api<T>(path: string, init: RequestInit = {}, ms = 70_000): Promise<T> {
  const token = process.env.APIFY_TOKEN;
  if (!token) throw new Missing("not connected");
  const r = await fetch(`${BASE()}/v2/${path}`, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(ms), cache: "no-store" });
  if (!r.ok) throw new Error(`Apify ${r.status}`);
  return (await r.json()) as T;
}

/** What the account spent today, as Apify counts it: it holds across servers and restarts. */
async function spentToday(): Promise<number> {
  const day = today();
  if (!bill || bill.day !== day || Date.now() - bill.at > 60_000) {
    const { data } = await api<{ data: { dailyServiceUsages: { date: string; totalUsageCreditsUsd: number }[] } }>("users/me/usage/monthly", {}, 10_000);
    bill = { at: Date.now(), day, usd: data.dailyServiceUsages.find((d) => d.date.slice(0, 10) === day)?.totalUsageCreditsUsd ?? 0 };
  }
  const sum = (open: boolean) => mine.filter((m) => m.day === day && m.open === open).reduce((s, m) => s + m.usd, 0);
  return Math.max(bill.usd, sum(false)) + sum(true);
}

interface Run { id: string; status: string; defaultDatasetId: string; usageTotalUsd?: number }
const OVER = new Set(["SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT"]);

/** Starts a tool, waits at most `seconds`, and keeps whatever it found by then. */
export async function runActor<T>(actor: string, input: unknown, { usd, seconds }: { usd: number; seconds: number }): Promise<T[]> {
  // Counted before the first wait, so that parallel runs see each other.
  const entry = { day: today(), usd, open: true };
  mine.push(entry);
  try {
    if ((await spentToday()) > DAY_LIMIT()) throw new Missing("daily limit");
    const end = Date.now() + seconds * 1000;
    const left = () => Math.max(1, Math.min(55, Math.floor((end - Date.now()) / 1000)));
    let { data: run } = await api<{ data: Run }>(`acts/${actor.replace("/", "~")}/runs?maxTotalChargeUsd=${usd}&timeout=${seconds}&waitForFinish=${left()}`, { method: "POST", body: JSON.stringify(input) });
    while (!OVER.has(run.status) && Date.now() < end) ({ data: run } = await api<{ data: Run }>(`actor-runs/${run.id}?waitForFinish=${left()}`));
    if (!OVER.has(run.status)) ({ data: run } = await api<{ data: Run }>(`actor-runs/${run.id}/abort`, { method: "POST" }));
    const items = await api<T[]>(`datasets/${run.defaultDatasetId}/items?clean=true&format=json`);
    if (run.usageTotalUsd) entry.usd = Math.min(usd, run.usageTotalUsd);
    if (!items.length && run.status !== "SUCCEEDED") throw new Error(`Apify run ${run.status}`);
    return items;
  } catch (e) {
    if (e instanceof Missing) mine.splice(mine.indexOf(entry), 1);
    throw e;
  } finally {
    entry.open = false;
  }
}
