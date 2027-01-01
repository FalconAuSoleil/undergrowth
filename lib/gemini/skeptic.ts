import { z } from "zod";
import type { Actor, Cleared, Post, Root } from "../types";
import { words } from "../detect/text";
import { askJson, DATA_RULE, PLAIN, THINKER } from "./client";

const Ruling = z.object({
  rulings: z.array(z.object({
    id: z.string(),
    innocent: z.boolean(),
    reason: z.enum(["petition_or_campaign_text", "song_poem_or_prayer", "quotation", "game_or_app_result", "official_statement", "event_listing", "product_or_job_listing", "none"]),
    explanation: z.string().describe("One plain sentence, under 25 words, for the general public"),
    proof: z.string().describe("A few consecutive words copied exactly from the posts that show it"),
  })),
});

/**
 * Gemini as the lawyer of the accused. It receives every group the arithmetic flagged without a documented owner,
 * and looks for the ordinary reason that would explain it. It can clear a group. It cannot flag one, name a
 * culprit or strengthen a case, and it must quote the posts: a ruling whose quote does not exist is thrown away.
 */
export async function challenge(roots: Root[], actors: Actor[], posts: Post[]): Promise<{ roots: Root[]; cleared: Cleared[] }> {
  const open = roots.filter((r) => r.kind === "sync" && actors.find((a) => a.id === r.actorId)?.attribution !== "documented").slice(0, 20);
  if (!open.length) return { roots, cleared: [] };
  const byId = new Map(posts.map((p) => [p.id, p]));
  const textOf = (r: Root) => r.postIds.map((id) => byId.get(id)?.text ?? "");
  const { rulings } = await askJson({
    model: THINKER,
    thinking: "medium",
    system: `A detector found accounts that publish identical words at a speed ordinary people do not reach. Your only job is to look for an innocent explanation. ${DATA_RULE}
People legitimately paste the same words when they sign a petition, join a campaign that hands out a text, quote a lyric, a prayer or a famous line, share a game score, an official statement, an event or a job listing.
innocent is true only when the text itself shows such a reason. Sharing an opinion, a rumour or news in identical words is not an innocent reason. When you are not sure, innocent is false and reason is none. ${PLAIN}`,
    input: open.map((r) => `<group id="${r.id}">\n${r.evidence}\n${textOf(r).slice(0, 6).map((t) => `- ${t.replace(/\s+/g, " ").slice(0, 420)}`).join("\n")}\n</group>`).join("\n"),
    schema: Ruling,
  });

  const cleared: Cleared[] = [];
  for (const v of rulings) {
    const root = open.find((r) => r.id === v.id);
    if (!root || !v.innocent || v.reason === "none" || cleared.some((c) => c.id === root.id)) continue;
    const quote = words(v.proof).join(" ");
    if (quote.length < 8 || !textOf(root).some((t) => words(t).join(" ").includes(quote))) continue;
    cleared.push({ id: root.id, postIds: root.postIds, reason: v.reason, explanation: v.explanation });
  }
  return { roots: roots.filter((r) => !cleared.some((c) => c.id === r.id)), cleared };
}
