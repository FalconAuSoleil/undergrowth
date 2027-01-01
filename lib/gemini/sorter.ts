import { z } from "zod";
import type { Plan, Post, Story } from "../types";
import { pool } from "../sources/http";
import { askJson, DATA_RULE, READER, THINKER } from "./client";

const line = (p: Post, i: number, max: number) => `${i}. ${p.text.replace(/\s+/g, " ").slice(0, max)}`;

/** Reads a sample spread over time, and names the few stories people are really telling. */
async function nameStories(plan: Plan, posts: Post[]) {
  const stride = Math.max(1, posts.length / 260);
  const sample = Array.from({ length: Math.min(260, posts.length) }, (_, i) => posts[Math.floor(i * stride)]);
  return askJson({
    model: THINKER,
    thinking: "low",
    system: `You group public posts about one topic into the stories people are telling. ${DATA_RULE}
Give three to six stories that do not overlap. Each title: two to five plain English words that a teenager understands, describing what the posts say, without judging whether it is true. Each description: one sentence that lets someone else decide if a post belongs to it.`,
    input: `Topic: ${plan.topic}\n\n${sample.map((p, i) => line(p, i, 200)).join("\n")}`,
    schema: z.object({ stories: z.array(z.object({ title: z.string(), description: z.string() })).min(2).max(6) }),
  });
}

/** Every post gets one story, or is set aside as off topic. Batches run side by side. */
export async function sortPosts<P extends Post>(plan: Plan, posts: P[]): Promise<{ stories: Story[]; kept: P[]; dropped: number }> {
  const { stories } = await nameStories(plan, posts);
  const size = 90;
  const batches = Array.from({ length: Math.ceil(posts.length / size) }, (_, i) => posts.slice(i * size, (i + 1) * size));
  const menu = stories.map((s, i) => `${i}: ${s.title}. ${s.description}`).join("\n");
  const labels = await pool(batches, 12, async (batch) => {
    const r = await askJson({
      model: READER,
      thinking: "minimal",
      system: `You file short posts, in any language. ${DATA_RULE}
Answer with one number per post, in order: the number of the story it fits best, or -1 if the post is not about the topic at all. When a post is about the topic but fits no story well, take the closest one.`,
      input: `Topic: ${plan.topic}\nStories:\n${menu}\n\nPosts (${batch.length}):\n${batch.map((p, i) => line(p, i, 260)).join("\n")}`,
      schema: z.object({ labels: z.array(z.number().int().min(-1).max(stories.length - 1)).length(batch.length) }),
    });
    return r.labels;
  });

  const out: Story[] = stories.map((s, i) => ({ id: `story-${i}`, title: s.title, postIds: [] }));
  const kept: P[] = [];
  let dropped = 0;
  batches.forEach((batch, b) => batch.forEach((p, i) => {
    // A batch that failed keeps its posts: losing evidence silently would be worse than a rough label.
    const l = labels[b]?.[i] ?? null;
    if (l === -1) { dropped++; return; }
    kept.push(p);
    if (l !== null) out[l].postIds.push(p.id);
  }));
  return { stories: out.filter((s) => s.postIds.length > 0), kept, dropped };
}
