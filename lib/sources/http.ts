/** Small polite HTTP layer: every source call has a deadline and never throws past its collector. */

const UA = "Mozilla/5.0 (compatible; undergrowth/0.1; public-interest research)";

export async function get(url: string, ms = 9000, headers: Record<string, string> = {}): Promise<Response> {
  const res = await fetch(url, {
    headers: { "user-agent": UA, ...headers },
    signal: AbortSignal.timeout(ms),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${res.status} ${new URL(url).host}`);
  return res;
}

/** Runs jobs with a ceiling on parallel calls. A failed job yields null, the others go on. */
export async function pool<T, R>(items: T[], size: number, job: (item: T, i: number) => Promise<R>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = await job(items[i], i);
        } catch {
          out[i] = null;
        }
      }
    }),
  );
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»", hellip: "…", rsquo: "’", lsquo: "‘", mdash: "—", ndash: "–" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}
