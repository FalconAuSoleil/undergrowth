import type { Ref } from "react";
import { PEOPLE } from "@/lib/detect/groups";
import type { Field, Network } from "@/lib/types";
import { NAME } from "@/lib/words";

const n = (v: number) => v.toLocaleString("en-US");
const line = (c: Network) => `${NAME[c.platform]}: ${c.missing ? c.missing : `${n(c.posts)} ${c.platform === "press" ? "articles" : "posts"}${c.heard ? `, ${n(c.heard)} videos heard` : ""}`}`;

export function How({ ref, field }: { ref: Ref<HTMLDialogElement>; field: Field | null }) {
  return (
    <dialog ref={ref} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <h2 tabIndex={-1} autoFocus style={{ outline: "none" }}>How it works</h2>
      <h4>1. We look at the big networks</h4>
      <p>We search public posts on TikTok, Instagram, YouTube and Facebook. We add news articles from Google News. Each post becomes a flower. More views make a taller flower.</p>
      <h4>2. Gemini listens</h4>
      <p>Gemini listens to the videos and writes down what people say. So we can compare words that nobody typed.</p>
      <h4>3. We compare the words</h4>
      <p>Sometimes {PEOPLE} or more accounts use the same text. Then their flowers become tulips, and they share a root. A simple rule decides this, not Gemini.</p>
      <h4>4. Gemini looks for an ordinary reason</h4>
      <p>It can be a song, a petition or a news clip. Gemini can remove a group. It can never add one.</p>
      <h4>Same words does not mean fake</h4>
      <p>Fans, clubs and news pages often share the same text. We never say who is responsible, or who started a story.</p>
      <h4>What we cannot see</h4>
      <p>We see some of the public posts, not all of them. We cannot read private groups or X. We can miss a text that people change a lot. Facebook hides the views of photos and texts, so we use likes there.</p>
      <h4>People stay private</h4>
      <p>We show a name only for pages and accounts with more than 100,000 followers. Everyone else gets a code, and no link to their post.</p>
      {field && <><h4>In this search</h4><p>{field.networks.map(line).join(". ")}.{field.dropped > 0 && ` We removed ${n(field.dropped)} posts about other topics.`}</p></>}
      <div className="row"><button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Close</button></div>
    </dialog>
  );
}
