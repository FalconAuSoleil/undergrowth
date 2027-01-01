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
      <p>We search public posts on TikTok, Instagram, YouTube and Facebook, and news articles on Google News. Each post becomes a flower. More views make a taller flower.</p>
      <h4>2. Gemini listens, and finds the themes</h4>
      <p>Gemini writes down what people say in the videos. Then it finds what people post about. Each theme has its own garden.</p>
      <h4>3. We look for groups</h4>
      <p>Sometimes {PEOPLE} or more accounts post the same text. Then their flowers become tulips, and they share a root. A simple rule decides this, not Gemini. Gemini can remove a group. It can never add one.</p>
      <h4>4. We check if they work together</h4>
      <p>We say so when half of the posts come within one hour, and the rest of the story is much slower. Or when the same accounts share several texts, or post one text many times.</p>
      <h4>5. You can remove the groups</h4>
      <p>Then you see how big the story is without them. We count only their own views. We cannot know how many people saw other posts because of them.</p>
      <h4>A group is not always bad</h4>
      <p>Unions, clubs and news pages work together too. We show what accounts did. We cannot see why, and we never say who is responsible.</p>
      <h4>What we cannot see</h4>
      <p>We see some of the public posts, not all of them. We cannot read private groups or X. We can miss a text that people change a lot. Facebook hides the views of photos and texts, so we use likes there.</p>
      <h4>People stay private</h4>
      <p>We show a name only for pages and accounts with more than 100,000 followers. Everyone else gets a code, and no link to their post.</p>
      {field && <><h4>In this search</h4><p>{field.networks.map(line).join(". ")}.{field.dropped > 0 && ` We removed ${n(field.dropped)} posts about other topics.`}</p></>}
      <div className="row"><button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Close</button></div>
    </dialog>
  );
}
