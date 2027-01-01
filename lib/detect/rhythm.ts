import type { Beat } from "../types";

const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1]; };
const ANCHORS = 10;
/** Two people never pause in the same places. Within this many seconds, it is the same recording. */
const CLOSE = 0.2;

/** Groups of three words that come once in each speech: the places where both can be laid side by side. */
function anchors(a: Beat[], b: Beat[]): [number, number][] {
  const once = (l: Beat[]) => {
    const at = new Map<string, number>();
    for (let i = 0; i + 3 <= l.length; i++) { const k = `${l[i].w} ${l[i + 1].w} ${l[i + 2].w}`; at.set(k, at.has(k) ? -1 : i); }
    return at;
  };
  const other = once(b);
  return [...once(a)].flatMap(([k, i]) => { const j = other.get(k); return i >= 0 && j !== undefined && j >= 0 ? [[a[i].s, b[j].s] as [number, number]] : []; });
}

/**
 * Same words: is it one sound that many people reuse, or several people who read the same text?
 * In one recording, every word falls at the same moment, even if the video was cut or played faster.
 * So we look for the line that links both clocks, and measure how far the words are from it.
 * Returns null when there are too few words in common to tell.
 */
export function sameRecording(a: Beat[] | null, b: Beat[] | null): boolean | null {
  if (!a || !b) return null;
  const pairs = anchors(a, b).sort((x, y) => x[0] - y[0]);
  if (pairs.length < ANCHORS) return null;
  const half = pairs.length >> 1;
  const speeds = pairs.slice(0, pairs.length - half).flatMap(([x, y], i) => { const [u, v] = pairs[i + half]; return u - x > 1 ? [(v - y) / (u - x)] : []; });
  if (!speeds.length) return null;
  const speed = median(speeds);
  const start = median(pairs.map(([x, y]) => y - speed * x));
  const near = pairs.filter(([x, y]) => Math.abs(y - speed * x - start) < CLOSE).length;
  return speed > 0.4 && speed < 2.5 && near / pairs.length >= 0.8;
}
