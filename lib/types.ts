/** Shared vocabulary between the collectors, the detector, Gemini and the 3D world. */

export type Platform = "bluesky" | "mastodon" | "telegram" | "press" | "site";

export interface Post {
  id: string;
  platform: Platform;
  /** Public outlets (channels, sites, press) keep their name. Private people are only ever a short hash. */
  author: string;
  authorIsPublic: boolean;
  /** Only set for public outlets: we never link to a private person's post. */
  url: string | null;
  /** Epoch milliseconds. */
  t: number;
  /** False when the source only gives a rounded date: such posts never count as evidence of timing. */
  preciseTime: boolean;
  text: string;
  lang: string | null;
  /** Canonical links found in the post. */
  links: string[];
  /** Account creation, epoch ms, when the platform exposes it. */
  authorSince: number | null;
  /** The account says it is automated. */
  declaredBot: boolean;
  /** Public counters, as the platform shows them. Only ever published as totals for private people. */
  seen?: { views?: number; reactions?: number };
}

export type RootKind =
  /** Different accounts, same words, at a pace people do not reach by chance. */
  | "sync"
  /** A site republishing a named source within minutes, and linking to it. */
  | "relay"
  /** Published by a site that an independent body documented as an influence network. */
  | "network"
  /** Published by an outlet controlled by a state. */
  | "state";

export type Attribution =
  /** A named public body or research group described this publisher. */
  | "documented"
  /** Not on any list, but its posts are often reposted by a described publisher. */
  | "behaviour"
  /** Connected, and nothing public says who runs the accounts. */
  | "unknown";

export interface Reference {
  title: string;
  publisher: string;
  url: string;
}

export interface Actor {
  id: string;
  name: string;
  attribution: Attribution;
  note: string;
  references: Reference[];
}

/** One junction box under the ground: a set of posts that share the same wire. */
export interface Root {
  id: string;
  kind: RootKind;
  postIds: string[];
  /** Accounts, channels or sites plugged into this box. */
  outlets: string[];
  /** Channels this box copies from. They are not part of it: being copied is not belonging. */
  copies: string[];
  actorId: string;
  /** Plain sentence, always built from measured values. */
  evidence: string;
  /** Seconds between the first and last copy of the tightest matching pair. */
  gapSeconds: number | null;
  /** Number of distinct times this group did it. */
  repeats: number;
  /** Probability that this timing happens by luck, after correction for everything we tested. */
  luck: number | null;
  /** Two posts to put side by side. */
  exhibit: [string, string] | null;
  /** Public numbers only. views is null when the outlet publishes none. */
  reach: { views: number | null; viewed: number; linkedBy: number };
}

export interface Story {
  id: string;
  title: string;
  postIds: string[];
}

/** A group the arithmetic flagged and Gemini released, with the innocent reason it found in the posts. */
export interface Cleared {
  id: string;
  postIds: string[];
  reason: string;
  explanation: string;
}

export type VerdictKind = "separate" | "mixed" | "connected" | "thin";

export interface Verdict {
  kind: VerdictKind;
  headline: string;
  sentence: string;
  /** Posts with no link that we could find to any other. */
  separate: number;
  /** Posts that share a text or a publisher with others. Connected does not mean fake. */
  connected: number;
  press: number;
}

export interface Plan {
  topic: string;
  title: string;
  languages: string[];
  queries: { lang: string; q: string }[];
  hashtags: string[];
  /** A post from a watched channel or site must contain one of these to count as on topic. */
  keywords: string[];
  from: number;
  to: number;
  context: string;
}

export interface Field {
  slug: string;
  plan: Plan;
  collectedAt: number;
  posts: Post[];
  stories: Story[];
  roots: Root[];
  actors: Actor[];
  cleared: Cleared[];
  /** Who grouped the posts into stories. Keywords are the fallback for prepared cases when no Gemini key is available. */
  sortedBy: "gemini" | "keywords";
  /** Posts collected, then set aside by Gemini as off topic. */
  dropped: number;
  /** Personal posts read, and the likes and reposts they got together. */
  reach: { people: number; reactions: number | null };
  verdict: Verdict;
  /** What we searched, so the reader knows what is missing. */
  coverage: { platform: Platform; label: string; posts: number; ok: boolean }[];
}

/** Streamed by /api/grow, one JSON object per line. */
export type GrowEvent =
  | { type: "say"; text: string }
  | { type: "plan"; plan: Plan }
  | { type: "posts"; posts: Post[] }
  | { type: "field"; field: Field }
  | { type: "error"; message: string };
