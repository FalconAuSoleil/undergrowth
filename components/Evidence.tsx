import type { Actor, Field, Post, Root } from "@/lib/types";
import { relevance } from "@/lib/detect/text";
import { duration } from "@/lib/duration";

const clock = (p: Post) => new Date(p.t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC" });
const n = (v: number) => v.toLocaleString("en-US");

/** Connected is an observation. Here is the ordinary way it happens. */
function normally(root: Root, field: Field): string {
  if (root.kind === "relay") return "Many websites repost public channels.";
  if (root.kind !== "sync") return "A publisher often posts many times about a big event.";
  const first = field.posts.find((p) => p.id === root.postIds[0]);
  return first?.authorIsPublic ? "Websites and channels of one group often share their articles. News agencies do this every day." : "Clubs, unions and fans often ask people to post the same text.";
}

/** One group of connected posts: what we saw, how far it went, and who publishes it. Facts with their source, no blame. */
export function Evidence({ root, actor, field, onClose }: { root: Root; actor: Actor; field: Field; onClose: () => void }) {
  const pair = root.exhibit?.map((id) => field.posts.find((p) => p.id === id)).filter((p): p is Post => !!p) ?? [];
  const about = relevance(field.plan.keywords);
  const sample = pair.length === 2 ? [] : field.posts.filter((p) => root.postIds.includes(p.id)).sort((a, b) => about(b.text) - about(a.text)).slice(0, 2);
  const { views, viewed, linkedBy } = root.reach;
  return (
    <aside className="card" aria-label="Why these posts are connected">
      <button className="x" onClick={onClose} aria-label="Close">×</button>
      <h3>{actor.name}</h3>
      <p>{root.evidence}</p>
      {pair.length === 2 && (
        <div className="twins">
          <Twin post={pair[0]} />
          <div className="gap">{pair[0].t === pair[1].t ? "the same second" : `${duration(Math.abs(pair[1].t - pair[0].t) / 1000)} later`}</div>
          <Twin post={pair[1]} />
        </div>
      )}
      {sample.length > 0 && <div className="twins" style={{ gap: 8 }}>{sample.map((p) => <Twin key={p.id} post={p} />)}</div>}

      <h4>How far did it go?</h4>
      <dl className="reach">
        {views !== null && <><dt>{n(views)}</dt><dd>views on Telegram, for {viewed} {viewed === 1 ? "post" : "posts"}</dd></>}
        <dt>{n(linkedBy)}</dt><dd>of the {n(field.reach.people)} personal posts we read link to this publisher</dd>
      </dl>
      <p className="soft">{views === null && "This publisher shows no view count. "}We read personal posts on Bluesky and Mastodon, not on X or TikTok.</p>

      <h4>This can be normal</h4>
      <p className="tight">{normally(root, field)} It does not tell us who started the story, or what people really think.</p>

      <h4>Who publishes it?</h4>
      <p className="tight">{actor.note}</p>
      {actor.references.length > 0 && <ul>{actor.references.map((r) => <li key={r.url}><a className="link" href={r.url} target="_blank" rel="noreferrer">{r.title}</a><br /><span className="soft">{r.publisher}</span></li>)}</ul>}
      <p className="soft">Published on: {root.outlets.slice(0, 12).join(", ")}{root.outlets.length > 12 ? ` and ${root.outlets.length - 12} more` : ""}.</p>
      {root.copies.length > 0 && <p className="soft">Reposted from: {root.copies.slice(0, 8).join(", ")}{root.copies.length > 8 ? ` and ${root.copies.length - 8} more` : ""}. These channels are not part of the group.</p>}
    </aside>
  );
}

const Twin = ({ post }: { post: Post }) => (
  <div className="twin">
    <header>{post.url ? <a className="link" href={post.url} target="_blank" rel="noreferrer nofollow"><b>{post.author}</b></a> : <b>{post.author}</b>}<time>{clock(post)}</time></header>
    <p>{post.text}</p>
  </div>
);
