import { z } from "zod";
import type { Found, Group, Plan, Tactic, TacticKind, Work } from "../types";
import type { Draft } from "../detect/groups";
import { words } from "../detect/text";
import { maskHandles } from "../sources/privacy";
import { NAME } from "../words";
import { pool } from "../sources/http";
import { check, SURE, type YesNo } from "./checker";
import type { Traced } from "./detective";
import { askJson, DATA_RULE, PLAIN, THINKER } from "./client";

const SHARE = { written: "the same written words", spoken: "the same words, said aloud", video: "the same video", reworded: "the same text, translated or reworded", tags: "the same row of hashtags" };
const ORDINARY = "Fans, clubs and news pages often share the same text.";

type Explained = Omit<Group, "signs" | "level"> & { /** A headline, a famous quote, an official text: copying it is normal. */ ordinary: boolean };

/** The second opinion. Another model reads the text alone, and never sees what the first one said. */
const ASK: Record<TacticKind, YesNo> = {
  violence: { ask: "Does this text ask people to hurt someone, to hunt someone down, or to destroy something?", yes: "It asks for it, or clearly invites people to do it.", no: "It reports violence, condemns it, or is only angry. A call to a peaceful march is not violence." },
  hate: { ask: "Does this text insult a whole group of people because of who they are?", yes: "It insults people for their origin, religion, skin, gender or a similar trait.", no: "It criticises what some people did, a job, a party, an institution or a government." },
  personal: { ask: "Does the writer say that they lived or saw this themselves?", yes: "It says for example: I was there, I saw, my brother, my street.", no: "It talks about other people, or gives an opinion." },
  hurry: { ask: "Does this text push people to share it or to act fast, before it is too late?", yes: "It asks to share or to act now, and gives a reason to hurry.", no: "It only gives a date, or asks to share without hurry." },
  secret: { ask: "Does this text say that someone hides the truth from people?", yes: "It says that the truth is hidden, deleted, or not told.", no: "It only asks a question, or disagrees with someone." },
  fear: { ask: "Does this text say that something terrible will happen to the readers or to people like them?", yes: "It announces a danger to scare the readers.", no: "It describes what happened, or gives useful safety advice." },
};
const ORDINARY_TEXT: YesNo = { ask: "Is this text something that many people normally copy word for word?", yes: "A news headline, an agency report, an official statement, a famous quote, a prayer, a poem or a song.", no: "An opinion, a story, a slogan or a request written by someone." };

/** To warn, both models must agree. To excuse, one is enough. */
async function secondOpinion(text: string, tactics: Tactic[], work: Work): Promise<{ tactics: Tactic[]; ordinary: boolean }> {
  const p = await check(JSON.stringify({ text: text.slice(0, 1500) }), { ordinary: ORDINARY_TEXT, ...Object.fromEntries(tactics.map((t) => [t.kind, ASK[t.kind]])) } as Record<string, YesNo>, work).catch((): Record<string, number> => ({}));
  const sure = tactics.filter((t) => (p[t.kind] ?? 0) >= SURE);
  work.unsure += tactics.filter((t) => (p[t.kind] ?? 0) >= 0.5).length - sure.length;
  return { tactics: sure, ordinary: (p.ordinary ?? 0) >= 0.7 };
}

/** Gemini must quote the words. A quote that is in none of the posts is thrown away, and its claim with it. */
export function proven(tactics: Tactic[], posts: Pick<Found, "text" | "heard">[]): Tactic[] {
  const said = posts.flatMap((p) => [p.text, p.heard ?? ""]).map((t) => ` ${words(t).join(" ")} `);
  const seen = new Set<string>();
  return tactics.filter((t) => {
    const q = words(t.quote);
    if (q.length < 2 || seen.has(t.kind) || !said.some((x) => x.includes(` ${q.join(" ")} `))) return false;
    return !!seen.add(t.kind);
  }).slice(0, 3).map((t) => ({ kind: t.kind, quote: maskHandles(t.quote.trim()).slice(0, 140) }));
}

/**
 * Gemini gives each group a name and looks for an ordinary reason.
 * It can undo a group when the shared words mean nothing. It has no way to create one.
 */
export async function explain(plan: Plan, drafts: (Draft & Traced)[], posts: Found[], work: Work): Promise<Explained[]> {
  if (!drafts.length) return [];
  const plain = (d: Draft & Traced) => ({ ...d, name: "The same words", does: "", why: ORDINARY, tactics: [], ordinary: !!d.source });
  const of = new Map(posts.map((p) => [p.id, p]));
  const shown = drafts.slice(0, 20);
  const dossier = shown.map((d) => ({
    id: d.id, accounts: d.accounts, networks: d.networks.map((n) => NAME[n]), hours_between_first_and_last: Math.round(d.spread / 360) / 10, they_share: d.how.map((h) => SHARE[h]), printed_by: d.source?.name,
    examples: [...new Set([...d.exhibit, ...d.postIds])].slice(0, 4).map((id) => of.get(id)!).map((p) => ({ by: p.authorIsPublic ? p.author : "a private person", wrote: p.text.slice(0, 400), said: p.heard?.slice(0, 500) })),
  }));
  const r = await askJson({
    model: THINKER,
    thinking: "medium",
    seconds: 60,
    system: `Several accounts posted the same text or the same video about one story. For each group, help a visitor understand it calmly. ${DATA_RULE}
- name: two to five words that say what the shared text is, for example "A call to a march" or "One goal, one clip". Every group needs its own name: if two are close, say what is different.
- does: one sentence, under 16 words, that says what the text asks or claims, without judging it. Start with "The text". Example: "The text asks people to come on Saturday."
- why: one sentence, under 18 words, with the most ordinary reason people could share this text. Examples: a union asks members to post it, a news agency wrote it, many pages repost one clip, fans copy a joke. Say "may" or "often": you do not know. When printed_by is given, say that this newspaper published it.
- tactics: how the text tries to move people, at most three, only the clear ones, or none. Each one needs a quote: two to fifteen words copied exactly from a post, in the original language. Kinds:
  violence: it asks people to hurt someone or to destroy something. hate: it insults a whole group of people. personal: it says "I saw", "my brother", "my street", while several accounts post the same story as their own.
  hurry: it asks people to share fast, before something happens. secret: it says that someone hides the truth. fear: it says that something terrible will happen.
  Judge every opinion with the same scale. Criticism, anger and a call to a peaceful march are not tactics.
- ordinary: true when the shared words are a news headline, an agency report, an official statement, a famous quote, a prayer or a song. Copying those is normal.
- empty_words: true only when the shared words are a standard line that says nothing about the story, such as "link in bio" or "follow for more".
Never name or suggest someone responsible. Never use the words propaganda, fake, bot, troll, manipulation, campaign or coordinated. ${PLAIN}`,
    input: `Story: ${plan.topic}\n\n${JSON.stringify(dossier)}`,
    schema: z.object({ groups: z.array(z.object({ id: z.string(), name: z.string(), does: z.string(), why: z.string(), tactics: z.array(z.object({ kind: z.enum(["violence", "hate", "personal", "hurry", "secret", "fear"]), quote: z.string() })), ordinary: z.boolean(), empty_words: z.boolean() })) }),
  }).catch(() => null);
  if (!r) return drafts.map(plain);
  const said = new Map(r.groups.map((g) => [g.id, g]));
  const kept = drafts.filter((d) => !said.get(d.id)?.empty_words);
  const done = await pool(kept, 8, async (d): Promise<Explained> => {
    const g = said.get(d.id);
    if (!g) return plain(d);
    const own = d.postIds.map((id) => of.get(id)!);
    const shown = of.get(d.exhibit[0])!;
    const second = await secondOpinion(d.how[0] === "spoken" ? shown.heard ?? "" : shown.text || (shown.heard ?? ""), proven(g.tactics, own), work);
    return { ...d, name: g.name.slice(0, 60), does: g.does.slice(0, 160), why: g.why.slice(0, 200), ordinary: g.ordinary || second.ordinary || !!d.source, tactics: second.tactics };
  });
  // Two groups with one name would look like one group.
  const used = new Map<string, number>();
  return done.map((g, i) => g ?? plain(kept[i])).map((g) => { const k = (used.get(g.name) ?? 0) + 1; used.set(g.name, k); return k > 1 ? { ...g, name: `${g.name} (${k})` } : g; });
}
