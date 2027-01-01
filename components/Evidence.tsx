import type { Actor, Field, Post, Root } from "@/lib/types";
import { duration } from "@/lib/duration";

const clock = (p: Post) => new Date(p.t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });

/** One wire, one proof: what was measured, side by side, then who is behind it and who says so. */
export function Evidence({ root, actor, field, onClose }: { root: Root; actor: Actor; field: Field; onClose: () => void }) {
  const pair = root.exhibit?.map((id) => field.posts.find((p) => p.id === id)).filter((p): p is Post => !!p) ?? [];
  const sample = pair.length === 2 ? [] : root.postIds.slice(0, 2).map((id) => field.posts.find((p) => p.id === id)!).filter(Boolean);
  const odds = root.luck !== null && root.luck < 1 ? 1 / Math.max(root.luck, 1e-12) : null;
  return (
    <aside className="card" aria-label="Evidence">
      <button className="x" onClick={onClose} aria-label="Close">×</button>
      <h3>{actor.attribution === "documented" ? actor.name : actor.attribution === "behaviour" ? "Feeds a known network" : "Acting as one, signed by no one"}</h3>
      <p>{root.evidence}</p>
      {pair.length === 2 && (
        <div className="twins">
          <Twin post={pair[0]} />
          <div className="gap">{pair[0].t === pair[1].t ? "the same second" : `${duration(Math.abs(pair[1].t - pair[0].t) / 1000)} later`}</div>
          <Twin post={pair[1]} />
        </div>
      )}
      {sample.length > 0 && <div className="twins" style={{ gap: 8 }}>{sample.map((p) => <Twin key={p.id} post={p} />)}</div>}
      {odds && (
        <div className="luck">
          <strong>{odds >= 1e12 ? "Less than 1 in a trillion" : `1 in ${short(odds)}`}</strong>
          <p className="soft">That ordinary accounts would repeat each other this fast, this often. Measured on everyday topics, bots included.</p>
        </div>
      )}
      <h4>{actor.attribution === "documented" ? `Who is behind it: ${actor.name}, ${actor.country}` : "Who is behind it"}</h4>
      <p style={{ marginTop: 6 }}>{actor.note}</p>
      {actor.references.length > 0 && <ul>{actor.references.map((r) => <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noreferrer">{r.title}</a><br /><span className="soft">{r.publisher}</span></li>)}</ul>}
      <h4>On this wire</h4>
      <p className="soft" style={{ marginTop: 6 }}>{root.outlets.slice(0, 12).join(", ")}{root.outlets.length > 12 ? ` and ${root.outlets.length - 12} more` : ""}</p>
      {root.copies.length > 0 && <>
        <h4>Copied from</h4>
        <p className="soft" style={{ marginTop: 6 }}>{root.copies.slice(0, 8).join(", ")}{root.copies.length > 8 ? ` and ${root.copies.length - 8} more` : ""}. Being copied does not make a channel part of the network, so these keep their own roots.</p>
      </>}
    </aside>
  );
}

const short = (v: number) => (v >= 1e9 ? `${Math.round(v / 1e9)} billion` : v >= 1e6 ? `${Math.round(v / 1e6)} million` : Math.round(v).toLocaleString("en-US"));

const Twin = ({ post }: { post: Post }) => (
  <div className="twin">
    <header>{post.url ? <a className="link" href={post.url} target="_blank" rel="noreferrer nofollow"><b>{post.author}</b></a> : <b>{post.author}</b>}<time>{clock(post)}</time></header>
    <p>{post.text}</p>
  </div>
);
