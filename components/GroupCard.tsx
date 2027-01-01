import type { Field, Group, Post } from "@/lib/types";
import { percent, together } from "@/lib/detect/impact";
import { duration } from "@/lib/duration";
import { big, list, NAME, total } from "@/lib/words";

const clock = (p: Post) => new Date(p.t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

/** What these accounts did, as counts that anyone can check in the posts. Never a guess. */
function facts(group: Group, field: Field): string[] {
  const n = group.postIds.length;
  const { hour, again, repeat } = group.signs;
  const out: string[] = [];
  if (hour >= 3) out.push(`${hour} of ${n} posts came within one hour.`);
  if (repeat) out.push(`${repeat} ${repeat === 1 ? "account" : "accounts"} posted it several times.`);
  if (again) out.push(`${again} of these accounts share another text too.`);
  const themes = field.themes.map((t) => ({ title: t.title, k: group.postIds.filter((id) => t.postIds.includes(id)).length })).filter((t) => t.k).sort((a, b) => b.k - a.k);
  if (themes[0]) out.push(themes.length === 1 ? `All posts are about “${themes[0].title}”.` : `They post in ${themes.length} themes, most of all “${themes[0].title}”.`);
  return out;
}

/** One group: what they did, how far it went, and an ordinary reason. Facts only, no blame. */
export function GroupCard({ group, field, onClose }: { group: Group; field: Field; onClose: () => void }) {
  const pair = group.exhibit.map((id) => field.posts.find((p) => p.id === id)).filter((p): p is Post => !!p);
  const all = total(field.posts.map((p) => p.views));
  return (
    <aside className="card" aria-label="Posts with the same words">
      <button className="x" onClick={onClose} aria-label="Close">×</button>
      <h3>{group.name}</h3>
      <p>{group.accounts} accounts on {list(group.networks.map((v) => NAME[v]))} {group.how === "spoken" ? "say the same words in their videos" : "use the same words"}. {group.does}</p>
      {group.views !== null && <>
        <p className="far"><b>{big(group.views)} views</b>{percent(group.views, all)} of the whole story</p>
      </>}
      <h4>{together(group) ? "They seem to work together" : "They only share a text"}</h4>
      <ul className="signs">{facts(group, field).map((t) => <li key={t}>{t}</li>)}</ul>
      {pair.length === 2 && (
        <div className="twins">
          <Twin post={pair[0]} spoken={group.how === "spoken"} />
          <div className="gap">{gap(pair[1].t - pair[0].t)}</div>
          <Twin post={pair[1]} spoken={group.how === "spoken"} />
        </div>
      )}
      <h4>We cannot see why</h4>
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
