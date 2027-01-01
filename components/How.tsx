import type { Ref } from "react";
import type { Field } from "@/lib/types";
import reaction from "@/data/reaction.json";
import trial from "@/data/eval.json";

const n = (v: number) => v.toLocaleString("en-US");

export function How({ ref, field }: { ref: Ref<HTMLDialogElement>; field: Field | null }) {
  return (
    <dialog ref={ref} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <h2 tabIndex={-1} autoFocus style={{ outline: "none" }}>How it works</h2>
      <h4>1. We collect public posts</h4>
      <p>We read Bluesky, Mastodon, public Telegram channels, news articles and the Pravda websites. We cannot read X, TikTok, Facebook or private groups.</p>
      <h4>2. We compare the texts</h4>
      <p>Sometimes two posts have the same text. Then we look at the time between them. Half of the people who repeat a text take more than {Math.round(Math.exp(reaction.mu) / 60)} minutes. If a group is much faster, again and again, we call its posts connected.</p>
      <h4>3. Gemini looks for a normal reason</h4>
      <p>It can be a petition, a song or a game score. If Gemini finds one, the post goes back to the wild grass. Gemini can remove a connection. It can never add one.</p>
      <h4>Connected does not mean fake</h4>
      <p>A news agency, a club or a fan page can post the same text too. We show where posts were published. We never say who is responsible, or who started a story.</p>
      <h4>We can be wrong</h4>
      <p>We tested {n(trial.falseAlarms.posts)} posts about everyday topics, like pizza and penguins. Our tool connected {trial.falseAlarms.accountsFlagged} of {n(trial.falseAlarms.accounts)} accounts. {trial.falseAlarms.checked} But we miss slow copies: if a group spreads its posts over ten minutes, we almost never see it.</p>
      <h4>This is not the whole internet</h4>
      <p>We look on purpose in Telegram channels that are often reposted. So these numbers are not a share of the internet.</p>
      <h4>People stay private</h4>
      <p>We replace each person’s name with a code. We never link to their posts.</p>
      {field && <><h4>In this search</h4><p>{field.coverage.map((c) => `${c.label}: ${c.ok ? n(c.posts) : "no answer"}`).join(". ")}.{field.dropped > 0 && ` We removed ${n(field.dropped)} posts about other topics.`}{field.sortedBy === "keywords" && " This example was sorted by keywords, not by Gemini."}</p></>}
      <div className="row"><button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Close</button></div>
    </dialog>
  );
}
