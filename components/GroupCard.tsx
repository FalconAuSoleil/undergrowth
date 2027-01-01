import type { Field, Group, Post } from "@/lib/types";
import { duration } from "@/lib/duration";
import { big, list, NAME, total } from "@/lib/words";

const clock = (p: Post) => new Date(p.t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** One group: what we saw, how far it went, and an ordinary reason. Facts only, no blame. */
export function GroupCard({ group, field, onClose }: { group: Group; field: Field; onClose: () => void }) {
  const pair = group.exhibit.map((id) => field.posts.find((p) => p.id === id)).filter((p): p is Post => !!p);
  const all = total(field.posts.map((p) => p.views));
  return (
    <aside className="card" aria-label="Posts with the same words">
      <button className="x" onClick={onClose} aria-label="Close">×</button>
      <h3>{group.name}</h3>
      <p>{group.accounts} accounts on {list(group.networks.map((n) => NAME[n]))} {group.how === "spoken" ? "say the same words in their videos" : "use the same words"}.</p>
      {pair.length === 2 && (
        <div className="twins">
          <Twin post={pair[0]} spoken={group.how === "spoken"} />
          <div className="gap">{gap(pair[1].t - pair[0].t)}</div>
          <Twin post={pair[1]} spoken={group.how === "spoken"} />
        </div>
      )}
      {group.views !== null && <>
        <h4>How far did it go?</h4>
        <p className="far"><b>{big(group.views)}</b> views{all && all > group.views ? `, of ${big(all)} for the whole story` : ""}</p>
      </>}
      <h4>Same words does not mean fake</h4>
      <p className="tight">{group.why}</p>
    </aside>
  );
}

const gap = (ms: number) => (Math.abs(ms) < 60_000 ? "the same minute" : `${duration(Math.abs(ms) / 1000)} later`);

const Twin = ({ post, spoken }: { post: Post; spoken: boolean }) => (
  <div className="twin">
    <header>{post.url ? <a className="link" href={post.url} target="_blank" rel="noreferrer nofollow"><b>{post.author}</b></a> : <b>{post.author}</b>}<time>{clock(post)}</time></header>
    <p>{spoken && post.heard ? `“${post.heard}”` : post.text}</p>
  </div>
);
