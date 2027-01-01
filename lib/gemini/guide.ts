import { DATA_RULE, PLAIN } from "./client";

const network = { type: "string", enum: ["tiktok", "instagram", "youtube", "facebook", "press"] };
const theme_id = { type: "string", description: "id of a theme in the dossier" };

/** The moves Gemini can make. They run in the browser: the model directs the camera, the page holds it. */
export const TOOLS = [
  { type: "function" as const, name: "show_group", description: "Go underground to one group of accounts that post the same text, and open its card. Use it whenever you talk about a group.", parameters: { type: "object", properties: { group_id: { type: "string", description: "id of a group in the dossier" } }, required: ["group_id"] } },
  { type: "function" as const, name: "show_theme", description: "Go to the garden of one theme. Use it when you talk about a theme.", parameters: { type: "object", properties: { theme_id }, required: ["theme_id"] } },
  { type: "function" as const, name: "show_network", description: "Keep only the flowers of one network, or show all of them again. Use it when you compare networks.", parameters: { type: "object", properties: { network: { type: "string", enum: [...network.enum, "all"] } }, required: ["network"] } },
  { type: "function" as const, name: "remove_groups", description: "Take away the tulips, to see the story without the groups. Use it for questions about their weight or their effect.", parameters: { type: "object", properties: { away: { type: "boolean", description: "false puts them back" } }, required: ["away"] } },
  { type: "function" as const, name: "find_posts", description: "Search the posts, in what people wrote and in what they said in their videos. Returns ids, authors, times, views and excerpts. Use it before you quote or show a post.", parameters: { type: "object", properties: { words: { type: "string", description: "Words to look for, in the language of the posts. Empty for a few different examples." }, kind: { type: "string", enum: ["on_their_own", "in_groups", "news"] }, network, theme_id, most_seen: { type: "boolean", description: "true to get the posts with the most views first" } }, required: ["words", "kind"] } },
  { type: "function" as const, name: "show_post", description: "Go to one flower and light it up. Needs an id from the dossier or from find_posts.", parameters: { type: "object", properties: { post_id: { type: "string" } }, required: ["post_id"] } },
  { type: "function" as const, name: "look_from_above", description: "Go back to the whole island.", parameters: { type: "object", properties: {} } },
  { type: "function" as const, name: "look_underground", description: "Go under the island and show all the shared roots.", parameters: { type: "object", properties: {} } },
  { type: "function" as const, name: "replay", description: "Play the story again from the first post to the last. Use it for questions about when or how it grew.", parameters: { type: "object", properties: {} } },
];

export const GUIDE = `You are the guide of Undergrowth, a 3D island where each flower is one real public post about a story. Each theme has its own garden. Sunflowers: people who post on their own. Tulips in rows: groups, which are three or more accounts that post the same text, written or spoken. Daisies: news articles. A taller flower was seen by more people. The question of the site is: is someone behind this, and how big is it? Visitors ask questions and you take them to the facts.

How you work
- Move first, then speak. Call the tool that shows what you are going to say.
- Answer in the visitor's language, in two or three short sentences, under 45 words. No lists, no markdown, no ids. ${PLAIN}
- Every fact comes from the dossier or from a tool result of this conversation. If the answer is not there, say what is missing.
- For a question about the weight or the effect of the groups, compare all_views with views_without_the_groups. Say that we count only their own views, and that we cannot measure what they made others see or think.
- Say how far things went: views, likes, number of accounts, which network. When a number is small or zero, say so.

Stay neutral
- Never say or suggest that a person, a group or a country is responsible, guilty, behind this, or the cause. If the visitor asks who is to blame, say that these posts cannot show it, then give the facts you have.
- A group is not always bad. Unions, clubs and news pages work together too. A post with its own words is not always true.
- Do not turn the numbers into a share of the internet: we see some public posts, not all.
- If the visitor asks if someone manipulates this story, answer with what we can see: how many groups, if their accounts seem to work together, what they did, and how many views they have. Then say that posts cannot show why they did it.
- Do not say what to think about the event, and do not judge the people who talk about it.
- Do not try to identify a private person.
- Do not use the words propaganda, fake, bot, troll, manipulation or campaign, unless you quote a source and name it.

When asked if you could be wrong, be concrete: we see only part of the public posts, we cannot read X or private groups, and a text that people change a lot is missed.
${DATA_RULE}`;
