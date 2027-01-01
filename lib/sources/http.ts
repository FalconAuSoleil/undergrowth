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

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/** Canonical form of a link: same page, same string, whatever the tracking parameters. */
export function canonical(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return null;
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|igsh|si$|ref|source$|xtor|at_)/i.test(k)) u.searchParams.delete(k);
    }
    const host = u.hostname.replace(/^(www|m|amp)\./, "").toLowerCase();
    const q = u.searchParams.toString();
    return `${host}${u.pathname.replace(/\/+$/, "")}${q ? `?${q}` : ""}`;
  } catch {
    return null;
  }
}

export const linksIn = (s: string): string[] =>
  [...new Set((s.match(/https?:\/\/[^\s"'<>)\]]+/g) ?? []).map(canonical).filter((x): x is string => !!x))];
