/** A small brake against abuse and runaway bills. Per server instance, in memory: enough for a demo, not a firewall. */
const hits = new Map<string, number[]>();

export function allowed(req: Request, name: string, max: number, minutes: number): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const ok = (key: string, limit: number) => {
    const now = Date.now();
    const list = (hits.get(key) ?? []).filter((t) => t > now - minutes * 60_000);
    if (list.length >= limit) return false;
    hits.set(key, [...list, now]);
    return true;
  };
  if (hits.size > 5000) hits.clear();
  return ok(`${name}|${ip}`, max) && ok(`${name}|everyone`, max * 12);
}
