import type { Ref } from "react";
import type { Field } from "@/lib/types";
import reaction from "@/data/reaction.json";

export function How({ ref, field }: { ref: Ref<HTMLDialogElement>; field: Field | null }) {
  return (
    <dialog ref={ref} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <h2 tabIndex={-1} autoFocus style={{ outline: "none" }}>How we know</h2>
      <h4>Plastic is measured, not guessed</h4>
      <p>People repeat each other all the time. What they cannot do is repeat each other instantly, again and again. We timed {reaction.samples} pairs of ordinary accounts on everyday topics, from baking to birdwatching: half of them took more than {Math.round(Math.exp(reaction.mu) / 60)} minutes. A group turns to plastic only when its pace would be a fluke against that.</p>
      <h4>Gemini can clear, never accuse</h4>
      <p>The detector is plain arithmetic. Gemini then looks for an innocent reason, such as a petition, a lyric or a game score. If it finds one, the plastic turns back into grass. It has no way to add a wire.</p>
      <h4>A country is named only when someone documented it</h4>
      <p>Each name links to the public body or research group that published it. Otherwise the wire ends in the dark, and we say so.</p>
      <h4>What we cannot see</h4>
      <p>We read Bluesky, Mastodon, public Telegram channels, news articles and the Pravda sites. We do not read X, TikTok, Facebook or private groups. We look on purpose at channels known to feed influence networks, so the share of plastic here is not the share of plastic on the internet.</p>
      <h4>People stay anonymous</h4>
      <p>Private accounts are replaced by a random code before anything is shown, and we never link to them. Only public channels, sites and newsrooms keep their name.</p>
      {field && <><h4>In this field</h4><p>{field.coverage.map((c) => `${c.label}: ${c.ok ? c.posts.toLocaleString("en-US") : "no answer"}`).join(". ")}.</p></>}
      <div className="row"><button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Close</button></div>
    </dialog>
  );
}
