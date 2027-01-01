import { z } from "zod";
import type { Found, Group, Plan } from "../types";
import type { Draft } from "../detect/groups";
import { NAME } from "../words";
import { askJson, DATA_RULE, PLAIN, THINKER } from "./client";

const ORDINARY = "Fans, clubs and news pages often share the same text.";

/**
 * Gemini gives each group a name and looks for an ordinary reason.
 * It can undo a group when the shared words mean nothing. It has no way to create one.
 */
export async function explain(plan: Plan, drafts: Draft[], posts: Found[]): Promise<Omit<Group, "signs">[]> {
  if (!drafts.length) return [];
  const plain = (d: Draft) => ({ ...d, name: "The same words", does: "", why: ORDINARY });
  const of = new Map(posts.map((p) => [p.id, p]));
  const shown = drafts.slice(0, 20);
  const dossier = shown.map((d) => ({
    id: d.id, accounts: d.accounts, networks: d.networks.map((n) => NAME[n]), hours_between_first_and_last: Math.round(d.spread / 360) / 10, shared_words_are: d.how,
    examples: [...new Set([...d.exhibit, ...d.postIds])].slice(0, 4).map((id) => of.get(id)!).map((p) => ({ by: p.authorIsPublic ? p.author : "a private person", wrote: p.text.slice(0, 400), said: p.heard?.slice(0, 500) })),
  }));
  const r = await askJson({
    model: THINKER,
    thinking: "medium",
    seconds: 60,
    system: `Several accounts posted the same words about one story. For each group, help a visitor understand it calmly. ${DATA_RULE}
- name: two to five words that say what the shared text is, for example "A call to a march" or "One goal, one clip".
- does: one sentence, under 16 words, that says what the text asks or claims, without judging it. Start with "The text". Example: "The text asks people to come on Saturday."
- why: one sentence, under 18 words, with the most ordinary reason people could share this text. Examples: a union asks members to post it, a news agency wrote it, many pages repost one clip, fans copy a joke. Say "may" or "often": you do not know.
- empty_words: true only when the shared words are a standard line that says nothing about the story, such as "link in bio" or "follow for more".
Never name or suggest someone responsible. Never use the words propaganda, fake, bot, troll, manipulation, campaign or coordinated. ${PLAIN}`,
    input: `Story: ${plan.topic}\n\n${JSON.stringify(dossier)}`,
    schema: z.object({ groups: z.array(z.object({ id: z.string(), name: z.string(), does: z.string(), why: z.string(), empty_words: z.boolean() })) }),
  }).catch(() => null);
  if (!r) return drafts.map(plain);
  const said = new Map(r.groups.map((g) => [g.id, g]));
  return drafts.flatMap((d) => {
    const g = said.get(d.id);
    return g?.empty_words ? [] : [g ? { ...d, name: g.name.slice(0, 60), does: g.does.slice(0, 160), why: g.why.slice(0, 200) } : plain(d)];
  });
}
