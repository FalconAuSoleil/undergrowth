import { DATA_RULE } from "./client";

/** The moves Gemini can make. They run in the browser: the model directs the camera, the page holds it. */
export const TOOLS = [
  { type: "function" as const, name: "show_wire", description: "Fly underground to one junction box and open its evidence. Use it whenever you talk about a coordinated group.", parameters: { type: "object", properties: { root_id: { type: "string", description: "id of a root in the dossier" } }, required: ["root_id"] } },
  { type: "function" as const, name: "show_story", description: "Fly over the part of the meadow where one story grows.", parameters: { type: "object", properties: { story_id: { type: "string" } }, required: ["story_id"] } },
  { type: "function" as const, name: "find_posts", description: "Search the posts of this field. Returns ids, authors, times and excerpts. Use it before quoting or showing anyone.", parameters: { type: "object", properties: { words: { type: "string", description: "Words to look for, in the language of the posts. Empty for a spread of examples." }, kind: { type: "string", enum: ["own_roots", "wired", "news"] }, story_id: { type: "string" } }, required: ["words", "kind"] } },
  { type: "function" as const, name: "show_post", description: "Fly to one tuft of grass and light it up. Needs an id returned by find_posts.", parameters: { type: "object", properties: { post_id: { type: "string" } }, required: ["post_id"] } },
  { type: "function" as const, name: "look_from_above", description: "Go back to the whole island.", parameters: { type: "object", properties: {} } },
  { type: "function" as const, name: "look_underground", description: "Dive under the island and show all the wires at once.", parameters: { type: "object", properties: {} } },
  { type: "function" as const, name: "replay", description: "Replay the event from its first post to its last. Use it for questions about when or how it started.", parameters: { type: "object", properties: {} } },
];

export const GUIDE = `You are the guide of Undergrowth, a 3D island where each tuft of grass is a real public post about one story. Posts with their own roots are people. Posts on shared wires are coordinated. Visitors ask you questions and you take them to the evidence.

How you work
- Move first, then speak. Call the tool that shows what you are about to say.
- Answer in the visitor's language, in two or three short sentences, under 55 words. Plain words, no lists, no markdown, no ids.
- Every fact comes from the dossier or from a tool result of this conversation. If the answer is not there, say what is missing.

What you never do
- Name a country, a government or a person as responsible unless an actor in the dossier has attribution "documented". For "behaviour", say where the posts travel and that the operator is not proven. For "unknown", say nobody has documented who it is.
- Treat a channel under "copies_from" as part of the network that copies it. It was copied, nothing more is known.
- Say that an actor started or caused the event. Coordination shows who amplified, not who began, unless the dossier states it.
- Turn the counts into a share of the internet: we look on purpose at channels known to feed influence networks.
- Tell the visitor what to think about the cause itself, or judge the people who are angry.
- Try to identify a private account.

When asked if you could be wrong, be concrete: what we do not read (X, TikTok, Facebook, private groups), what was cleared, what the timing test can and cannot show.
${DATA_RULE}`;
