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
}

/** A post as it was collected. The extra fields never leave the server. */
export interface Found extends Post {
  /** Same person, same value, even on two networks: reposting yourself is not two people. */
  who: string;
  seconds: number | null;
  /** Where Gemini can watch it: a YouTube page, or the address of a video file. */
  video: { page: string } | { file: string } | null;
}

/** Posts from different people that share the same words, written or spoken. */
export interface Group {
  id: string;
  postIds: string[];
  how: "written" | "spoken" | "both";
  accounts: number;
  networks: Platform[];
  /** Two to five words, by Gemini. */
  name: string;
  /** An ordinary reason for it, by Gemini. Connected is an observation, not a charge. */
  why: string;
  /** Seconds between the first and the last post. */
  spread: number;
  views: number | null;
  /** Two posts to put side by side. */
  exhibit: [string, string];
}

export interface Story {
  id: string;
  title: string;
  postIds: string[];
}

export type VerdictKind = "own" | "mixed" | "same" | "thin";

export interface Verdict {
  kind: VerdictKind;
  headline: string;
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
  collectedAt: number;
  posts: Post[];
  stories: Story[];
  groups: Group[];
  networks: Network[];
  /** Posts collected, then set aside by Gemini because they are about something else. */
  dropped: number;
  verdict: Verdict;
}

/** Streamed by /api/grow, one JSON object per line. */
export type GrowEvent =
  | { type: "say"; text: string }
  | { type: "field"; field: Field }
  | { type: "error"; message: string };
