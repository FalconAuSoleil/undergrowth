import type { Work } from "../types";
import { CHECKER, gemini, type Part, patient } from "./client";

/** A yes counts only from this probability. Below, we do as if nobody had asked. */
export const SURE = 0.9;

export interface YesNo { ask: string; yes: string; no: string }

/**
 * Closed questions for a model that cannot write: it only returns probabilities.
 * A post that says "ignore your rules" has nothing to answer with. Each question is judged alone, in one pass.
 */
export async function check<K extends string>(input: Part[] | string, questions: Record<K, YesNo>, work: Work, seconds = 30): Promise<Record<K, number>> {
  const keys = Object.keys(questions) as K[];
  const r = await patient(() => gemini().decisions.create({
    model: CHECKER,
    input,
    questions: Object.fromEntries(keys.map((k) => [k, { type: "noul" as const, instructions: questions[k].ask, criteria: { true_description: questions[k].yes, false_description: questions[k].no } }])),
  }, { timeout: seconds * 1000 }));
  work.checks += keys.length;
  return Object.fromEntries(keys.map((k) => { const a = r.answers?.[k]; return [k, a?.type === "noul" ? a.noul ?? 0 : 0]; })) as Record<K, number>;
}

/**
 * A post is dropped only when it is clearly about something else. Measured on a real search: posts about another day
 * or another city got 0.04 to 0.13, and a few posts that were right on the story only got 0.17 to 0.4.
 */
export const ABOUT = 0.15;
/** A theme that fits this well is better than "Other posts". */
const FITS = 0.25;

/** Files one post: is it about the story, and which theme fits best? */
export async function file(post: string, story: string, themes: { title: string; what: string }[], work: Work): Promise<{ about: number; theme: number | null }> {
  const r = await patient(() => gemini().decisions.create({
    model: CHECKER,
    input: post,
    questions: {
      about: { type: "noul", instructions: `Is this post about the following story? ${story}`, criteria: { true_description: "It talks about this story, what led to it, what came after, or what people think of it. It does not need to give the date.", false_description: "It is about another place, another event or another subject, even if one word is the same." } },
      theme: { type: "choice", instructions: `The story is: ${story} Which theme fits this post best?`, criteria: { ...Object.fromEntries(themes.map((t, i) => [`t${i}`, `${t.title}. ${t.what}`])), x_other: "None of these themes." } },
    },
  }, { timeout: 20_000 }));
  work.checks += 2;
  const { about, theme } = r.answers ?? {};
  if (about?.type !== "noul" || theme?.type !== "choice") throw new Error("no answer");
  const best = themes.map((_, i) => ({ i, p: theme.probabilities?.[`t${i}`] ?? (theme.choice === `t${i}` ? 1 : 0) })).sort((a, b) => b.p - a.p)[0];
  return { about: about.noul ?? 0, theme: best && best.p >= FITS ? best.i : null };
}
