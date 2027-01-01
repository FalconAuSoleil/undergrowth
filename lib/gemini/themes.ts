import { z } from "zod";
import type { Found, Plan, Theme } from "../types";
import { pool } from "../sources/http";
import { askJson, DATA_RULE, PLAIN, READER, THINKER } from "./client";

/** What people wrote, then what they said. Many captions are only hashtags. */
const line = (p: Found, i: number) => `${i}. ${p.text.replace(/\s+/g, " ").slice(0, 220)}${p.heard ? ` | says: ${p.heard.replace(/\s+/g, " ").slice(0, 320)}` : ""}`;

/** Reads a sample spread over time, and names the few things people really post about. */
async function nameThemes(plan: Plan, posts: Found[]) {
  const stride = Math.max(1, posts.length / 220);
  const sample = Array.from({ length: Math.min(220, posts.length) }, (_, i) => posts[Math.floor(i * stride)]);
  return askJson({
    model: THINKER,
    thinking: "low",
    system: `You read public posts about one story and find the themes that people post about. ${DATA_RULE}
Give three to five themes that do not overlap, the largest first.
- title: two to four plain English words that say what the posts are about and how they feel about it. Examples: "Anger at the police", "Anger at the rioters", "Calls to join", "Videos from the street". Opposite opinions are different themes, and both get equally strong words.
- what: one sentence that lets someone else decide if a post belongs to it.
Describe what the posts say. Do not judge whether it is true or right. ${PLAIN}`,
    input: `Story: ${plan.topic}\n\n${sample.map(line).join("\n")}`,
    schema: z.object({ themes: z.array(z.object({ title: z.string(), what: z.string() })).min(2).max(5) }),
  });
}

/** Every post gets one theme, or is set aside as off topic. Batches run side by side. */
export async function sortPosts(plan: Plan, posts: Found[]): Promise<{ themes: Theme[]; kept: Found[]; dropped: number }> {
  const social = posts.filter((p) => p.platform !== "press");
  const { themes } = await nameThemes(plan, social);
  const size = 70;
  const batches = Array.from({ length: Math.ceil(posts.length / size) }, (_, i) => posts.slice(i * size, (i + 1) * size));
  const menu = themes.map((t, i) => `${i}: ${t.title}. ${t.what}`).join("\n");
  const labels = await pool(batches, 12, async (batch) => {
    const r = await askJson({
      model: READER,
      thinking: "minimal",
      system: `You file short posts, in any language. ${DATA_RULE}
Answer with one number per post, in order: the number of the theme it fits best, or -1 if the post is not about the story at all. When a post is about the story but fits no theme well, take the closest one.`,
      input: `Story: ${plan.topic}\nThemes:\n${menu}\n\nPosts (${batch.length}):\n${batch.map(line).join("\n")}`,
      schema: z.object({ labels: z.array(z.number().int().min(-1).max(themes.length - 1)).length(batch.length) }),
    });
    return r.labels;
  });

  const out: Theme[] = themes.map((t, i) => ({ id: `theme-${i + 1}`, title: t.title, postIds: [] }));
  const rest: Theme = { id: "theme-other", title: "Other posts", postIds: [] };
  const kept: Found[] = [];
  let dropped = 0;
  batches.forEach((batch, b) => batch.forEach((p, i) => {
    // A batch that failed keeps its posts: losing them silently would be worse than a vague label.
    const l = labels[b]?.[i];
    if (l === -1) { dropped++; return; }
    kept.push(p);
    (l === undefined ? rest : out[l]).postIds.push(p.id);
  }));
  return { themes: [...out, rest].filter((t) => t.postIds.length), kept, dropped };
}
