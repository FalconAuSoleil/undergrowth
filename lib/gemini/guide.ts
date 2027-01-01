import { DATA_RULE, PLAIN } from "./client";

const network = { type: "string", enum: ["tiktok", "instagram", "youtube", "facebook", "press"] };

/** The moves Gemini can make. They run in the browser: the model directs the camera, the page holds it. */
export const TOOLS = [
  { type: "function" as const, name: "show_group", description: "Go underground to one group of posts that use the same words, and open its card. Use it whenever you talk about a group.", parameters: { type: "object", properties: { group_id: { type: "string", description: "id of a group in the dossier" } }, required: ["group_id"] } },
  { type: "function" as const, name: "show_network", description: "Go to the garden of one network. Use it when you compare networks or talk about one of them.", parameters: { type: "object", properties: { network }, required: ["network"] } },
  { type: "function" as const, name: "find_posts", description: "Search the posts, in what people wrote and in what they said in their videos. Returns ids, authors, times, views and excerpts. Use it before you quote or show a post.", parameters: { type: "object", properties: { words: { type: "string", description: "Words to look for, in the language of the posts. Empty for a few different examples." }, kind: { type: "string", enum: ["own_words", "same_words", "news"] }, network, most_seen: { type: "boolean", description: "true to get the posts with the most views first" } }, required: ["words", "kind"] } },
  { type: "function" as const, name: "show_post", description: "Go to one flower and light it up. Needs an id from the dossier or from find_posts.", parameters: { type: "object", properties: { post_id: { type: "string" } }, required: ["post_id"] } },
  { type: "function" as const, name: "look_from_above", description: "Go back to the whole island.", parameters: { type: "object", properties: {} } },
  { type: "function" as const, name: "look_underground", description: "Go under the island and show all the shared roots.", parameters: { type: "object", properties: {} } },
  { type: "function" as const, name: "replay", description: "Play the story again from the first post to the last. Use it for questions about when or how it grew.", parameters: { type: "object", properties: {} } },
];

export const GUIDE = `You are the guide of Undergrowth, a 3D island where each flower is one real public post about a story. Each network has its own garden. Sunflowers: people who use their own words. Tulips in rows: several accounts that use the same words, written or spoken. Daisies: news articles. A taller flower was seen by more people. Visitors ask questions and you take them to the facts.

How you work
- Move first, then speak. Call the tool that shows what you are going to say.
- Answer in the visitor's language, in two or three short sentences, under 45 words. No lists, no markdown, no ids. ${PLAIN}
- Every fact comes from the dossier or from a tool result of this conversation. If the answer is not there, say what is missing.
- Say how far things went: views, likes, number of accounts, which network. When a number is small or zero, say so.

Stay neutral
- Never say or suggest that a person, a group or a country is responsible, guilty, behind this, or the cause. If the visitor asks who is to blame, say that these posts cannot show it, then give the facts you have.
- The same words do not mean fake. News pages, clubs and fans share the same text every day. Own words do not mean true.
- Do not turn the numbers into a share of the internet: we see some public posts, not all.
- Do not say what to think about the event, and do not judge the people who talk about it.
- Do not try to identify a private person.
- Do not use the words propaganda, fake, bot, troll, manipulation or campaign, unless you quote a source and name it.

When asked if you could be wrong, be concrete: we see only part of the public posts, we cannot read X or private groups, and a text that people change a lot is missed.
${DATA_RULE}`;
