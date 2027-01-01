/**
 * How surprising is it that two people repeat each other after g seconds?
 *
 * The reference is not a guess: scripts/calibrate.ts measures, on everyday topics nobody has a reason
 * to manipulate, how long real accounts take to share the same thing one after the other.
 * Those delays follow a log-normal law, stored in data/reaction.json.
 */
import reaction from "../../data/reaction.json" with { type: "json" };

export interface Reaction {
  /** Mean and deviation of ln(seconds). */
  mu: number;
  sigma: number;
  samples: number;
}

export const REACTION: Reaction = reaction;

/** Standard normal tail, accurate far from the centre, where every interesting case lives. */
export function normalCdf(z: number): number {
  if (z > 0) return 1 - normalCdf(-z);
  const x = -z;
  const t = 1 / (1 + x / 2 / Math.SQRT2);
  const y = x / Math.SQRT2;
  const r = t * Math.exp(-y * y - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return r / 2;
}

/** Share of ordinary repeats that happen at least this fast. Clocks are only good to the second. */
export const asFastAs = (seconds: number, r: Reaction = REACTION): number =>
  normalCdf((Math.log(Math.max(1, seconds)) - r.mu) / r.sigma);

/**
 * Probability that n independent repeats are all this fast (Fisher's method).
 * -2·Σ ln p follows a chi-square law with 2n degrees of freedom, whose tail has a closed form.
 */
export function combined(ps: number[]): number {
  const half = -ps.reduce((s, p) => s + Math.log(Math.max(p, 1e-300)), 0);
  let term = 1;
  let sum = 1;
  for (let i = 1; i < ps.length; i++) sum += term *= half / i;
  return Math.min(1, Math.exp(-half) * sum);
}

/**
 * Benjamini-Hochberg. Test a thousand pairs and some will look odd by luck alone:
 * this keeps the expected share of false alarms among the flagged pairs under `rate`.
 * Returns the adjusted p-value of each test.
 */
export function adjust(ps: number[]): number[] {
  const order = ps.map((p, i) => ({ p, i })).sort((x, y) => y.p - x.p);
  const out = new Array<number>(ps.length);
  let min = 1;
  order.forEach(({ p, i }, k) => {
    min = Math.min(min, (p * ps.length) / (ps.length - k));
    out[i] = min;
  });
  return out;
}
