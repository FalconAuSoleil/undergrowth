import LISTS from "../../data/known-sites.json";

/** Websites named in public reports about networks of influence. Only the site, the report and its year: see data/known-sites.json. */
const LIST = new Map(LISTS.flatMap((l) => l.sites.map((s) => [s, l.list] as const)));

/** The report that names a website found in this text, or null. Being on a list says what the report says, nothing more. */
export function knownList(...texts: (string | null | undefined)[]): string | null {
  for (const [, host] of texts.join(" ").toLowerCase().matchAll(/((?:[a-z0-9-]+\.)+[a-z]{2,})/g)) {
    // francais.example.com belongs to example.com.
    for (let h = host; h.includes("."); h = h.slice(h.indexOf(".") + 1)) if (LIST.has(h)) return LIST.get(h)!;
  }
  return null;
}
