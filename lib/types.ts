/** Shared vocabulary between the collectors, the comparison, Gemini and the 3D world. */

export type Platform = "tiktok" | "instagram" | "facebook" | "youtube" | "press";

export interface Post {
  id: string;
  platform: Platform;
  /** Large public accounts and newspapers keep their name. Everyone else is only ever a short code. */
  author: string;
  authorIsPublic: boolean;
  /** Only set for public accounts: we never link to a private person's post. */
  url: string | null;
  /** Epoch milliseconds. */
  t: number;
  text: string;
  lang: string | null;
  /** Public counters, as the network shows them. null when it shows none. */
  views: number | null;
  likes: number | null;
  /** What people say in the video, written down by Gemini. */
  heard: string | null;
  /** The public list that names a website linked in this post, if any. */
  listed: string | null;
}

/** A post as it was collected. The extra fields never leave the server. */
export interface Found extends Post {
  /** Same person, same value, even on two networks: reposting yourself is not two people. */
  who: string;
  seconds: number | null;
  /** When the account was opened, in epoch milliseconds. Only YouTube tells it. */
  born: number | null;
  /** Where Gemini can watch it: a YouTube page, or the address of a video file. */
  video: { page: string } | { file: string } | null;
  /** The sound chosen in the app, when the network names it. Many people can pick the same one: that is a trend. */
  sound: string | null;
  /** Each word that Gemini heard, and the second when it starts. Tells a reused sound from a text read by several people. */
  beats: Beat[] | null;
}
export interface Beat { w: string; s: number }

/** Two posts that Gemini found to be the same thing, and how sure it was. */
export interface Pair { a: string; b: string; p: number }

export interface Signs {
  /** Posts that came within the busiest hour. */
  hour: number;
  /** True when that hour holds half of the group, and the rest of the story was much slower. */
  rush: boolean;
  /** Accounts that share a second text with each other, in another group. */
  again: number;
  /** Accounts that posted this text several times. */
  repeat: number;
  /** Accounts opened less than two months before they posted it. */
  fresh: number;
  /** Posts that mix look-alike letters of two alphabets, so that a search does not find the word. */
  hidden: number;
  /** Different voices that read the same text aloud. 0 when we could not tell. */
  voices: number;
  /** Posts that link to a website named on a public list of known networks. */
  listed: number;
  /** Share of the other posts on the same theme that came after this group, 0 to 1. null when there are too few. */
  after: number | null;
}

/** How a text tries to move people. Gemini names it, and must quote the words that do it. */
export type TacticKind = "violence" | "hate" | "personal" | "hurry" | "secret" | "fear";
export interface Tactic { kind: TacticKind; quote: string }

/** What a group looks like, from ordinary to worrying. It describes behaviour, never intentions. */
export type Level = "shared" | "organised" | "warning";

/** What two posts have in common. */
export type Tie = "written" | "spoken" | "video" | "reworded" | "tags";

/** Posts from different people that share the same words, the same video, or the same row of hashtags. */
export interface Group {
  id: string;
  postIds: string[];
  /** What they share, the most frequent first. */
  how: Tie[];
  accounts: number;
  networks: Platform[];
  /** Two to five words, by Gemini. */
  name: string;
  /** What the text says or asks, in one sentence, by Gemini. */
  does: string;
  /** An ordinary reason for it, by Gemini. Connected is an observation, not a charge. */
  why: string;
  /** What these accounts did besides sharing a text. Counts only. */
  signs: Signs;
  tactics: Tactic[];
  level: Level;
  /** Copies that Gemini found later, when it searched for this text. Kept apart: they are in no percentage. */
  more: { posts: number; accounts: number; views: number | null } | null;
  /** A newspaper that published the same words. Copying the news is ordinary. */
  source: { name: string; url: string } | null;
  /** Seconds between the first and the last post. */
  spread: number;
  views: number | null;
  /** Two posts to put side by side. */
  exhibit: [string, string];
}

/** One thing people talk about inside the story. */
export interface Theme {
  id: string;
  title: string;
  postIds: string[];
}

export type VerdictKind = "none" | "groups" | "thin";

export interface Verdict {
  kind: VerdictKind;
  sentence: string;
  /** Posts with their own words. */
  own: number;
  /** Posts that share their words with someone else. It does not mean fake. */
  same: number;
  press: number;
}

export interface Plan {
  topic: string;
  title: string;
  languages: string[];
  queries: { lang: string; q: string }[];
  hashtags: string[];
  from: number;
  to: number;
  context: string;
  /** Names of people and places in this story. They help Gemini to hear them right. */
  names?: string[];
}

export interface Network {
  platform: Platform;
  posts: number;
  views: number | null;
  likes: number | null;
  /** Videos that Gemini listened to. */
  heard: number;
  /** Why a network is missing, when it is. */
  missing: null | "no answer" | "daily limit" | "not connected";
}

export interface Field {
  slug: string;
  plan: Plan;
  /** What happened, in one or two short sentences, for someone who never heard of it. By Gemini, from the news first. */
  about: string;
  collectedAt: number;
  posts: Post[];
  themes: Theme[];
  groups: Group[];
  networks: Network[];
  /** Posts collected, then set aside by Gemini because they are about something else. */
  dropped: number;
  work: Work;
  verdict: Verdict;
}

/** What Gemini did for one search, so that anyone can see it. */
export interface Work {
  /** Pairs of posts compared by meaning or by image. */
  pairs: number;
  /** Yes-or-no questions answered with a probability. */
  checks: number;
  /** Answers that were not sure enough, and that we ignored. */
  unsure: number;
  /** Searches that Gemini decided to run on its own. */
  searches: number;
}

/** Streamed by /api/grow, one JSON object per line. */
export type GrowEvent =
  | { type: "say"; text: string }
  | { type: "field"; field: Field }
  | { type: "error"; message: string };
