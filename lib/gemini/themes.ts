import { z } from "zod";
import type { Found, Plan, Theme, Work } from "../types";
import { pool } from "../sources/http";
import { ABOUT, file } from "./checker";
import { askJson, DATA_RULE, PLAIN, READER, THINKER } from "./client";

/** What people wrote, then what they said. Many captions are only hashtags. */
const line = (p: Found, i: number) => `${i}. ${p.text.replace(/\s+/g, " ").slice(0, 220)}${p.heard ? ` | says: ${p.heard.replace(/\s+/g, " ").slice(0, 320)}` : ""}`;

/** Evenly spread over time. */
const some = (posts: Found[], most: number) => Array.from({ length: Math.min(most, posts.length) }, (_, i) => posts[Math.floor((i * posts.length) / Math.min(most, posts.length))]);

/** Reads a sample, tells what happened, and names the few things people really post about. */
async function readStory(plan: Plan, posts: Found[]) {
  const news = some(posts.filter((p) => p.platform === "press"), 40);
  const sample = some(posts.filter((p) => p.platform !== "press"), 220);
  return askJson({
    model: THINKER,
    thinking: "low",
    system: `You read news headlines and public posts about one story. You tell what happened, then you find the themes that people post about. ${DATA_RULE}
about: one or two short sentences, 30 words at most, for someone who never heard of this story. Say what happened, where and when. Use the news first. When it is only a claim, write "People say that". Do not name private people, and do not say who is right.
themes: give three to five themes that do not overlap, the largest first.
- title: two to four plain English words that say what the posts are about and how they feel about it. Examples: "Anger at the police", "Anger at the rioters", "Calls to join", "Videos from the street". Opposite opinions are different themes, and both get equally strong words.
- what: one sentence that lets someone else decide if a post belongs to it.
Describe what the posts say. Do not judge whether it is true or right. ${PLAIN}`,
    input: `Story: ${plan.topic}\n${plan.context}\n\nNews headlines:\n${news.map(line).join("\n")}\n\nPosts:\n${sample.map(line).join("\n")}`,
    schema: z.object({ about: z.string(), themes: z.array(z.object({ title: z.string(), what: z.string() })).min(2).max(5) }),
  });
}

/** A second way, if the first one does not answer: a list of posts, a list of numbers. */
async function fileTogether(plan: Plan, posts: Found[], themes: { title: string; what: string }[]): Promise<(number | undefined)[]> {
  const size = 70;
  const batches = Array.from({ length: Math.ceil(posts.length / size) }, (_, i) => posts.slice(i * size, (i + 1) * size));
  const menu = themes.map((t, i) => `${i}: ${t.title}. ${t.what}`).join("\n");
  const labels = await pool(batches, 12, async (batch) => (await askJson({
    model: READER,
    thinking: "minimal",
    system: `You file short posts, in any language. ${DATA_RULE}
Answer with one number per post, in order: the number of the theme it fits best, or -1 if the post is not about the story at all. When a post is about the story but fits no theme well, take the closest one.`,
    input: `Story: ${plan.topic}\nThemes:\n${menu}\n\nPosts (${batch.length}):\n${batch.map(line).join("\n")}`,
    schema: z.object({ labels: z.array(z.number().int().min(-1).max(themes.length - 1)).length(batch.length) }),
  })).labels);
  return batches.flatMap((b, i) => b.map((_, k) => labels[i]?.[k]));
}

/** Every post gets one theme, or is set aside as off topic. Each post is judged alone, so that no post can change another. */
export async function sortPosts(plan: Plan, posts: Found[], work: Work): Promise<{ about: string; themes: Theme[]; kept: Found[]; dropped: number }> {
  const { about, themes } = await readStory(plan, posts);
  const filed = await pool(posts, 40, (p) => file(`Posted on ${new Date(p.t).toISOString().slice(0, 10)}. ${line(p, 1).slice(3)}`, plan.topic, themes, work));
  const label: (number | undefined)[] = filed.map((f) => (!f ? undefined : f.about < ABOUT ? -1 : f.theme ?? undefined));
  const lost = posts.flatMap((_, i) => (filed[i] ? [] : [i]));
  if (lost.length) (await fileTogether(plan, lost.map((i) => posts[i]), themes)).forEach((l, k) => { label[lost[k]] = l; });

  const out: Theme[] = themes.map((t, i) => ({ id: `theme-${i + 1}`, title: t.title, postIds: [] }));
  const rest: Theme = { id: "theme-other", title: "Other posts", postIds: [] };
  const kept: Found[] = [];
  let dropped = 0;
  posts.forEach((p, i) => {
    if (label[i] === -1) { dropped++; return; }
    // A post that nobody could file stays: losing it silently would be worse than a vague label.
    kept.push(p);
    (out[label[i] ?? -1] ?? rest).postIds.push(p.id);
  });
  return { about: about.slice(0, 260), themes: [...out, rest].filter((t) => t.postIds.length), kept, dropped };
}
