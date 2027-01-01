import type { Field, Group, Level, Post, TacticKind, Tie } from "@/lib/types";
import { percent } from "@/lib/detect/impact";
import { duration } from "@/lib/duration";
import { big, list, NAME, total } from "@/lib/words";

const clock = (p: Post) => new Date(p.t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

const LOOKS: Record<Level, string> = { shared: "They only share it", organised: "This group looks organised", warning: "This group shows warning signs" };
const TACTICS: Record<TacticKind, string> = {
  violence: "It calls for violence", hate: "It insults a whole group of people", personal: "Many accounts tell it as their own story",
  hurry: "It asks people to share fast", secret: "It says that someone hides the truth", fear: "It tries to scare people",
};

const SHARE: Record<Tie, string> = {
  written: "use the same words", spoken: "say the same words in their videos", video: "posted the same video",
  reworded: "say the same thing with other words", tags: "use the same row of hashtags",
};

/** What these accounts did, as counts that anyone can check in the posts. Never a guess. */
function facts({ postIds, signs: s, spread, more }: Group, list: string | null): string[] {
  const n = postIds.length;
  const many = (k: number) => `${k} ${k === 1 ? "account" : "accounts"}`;
  const out: string[] = [];
  if (s.hour >= 3 && s.hour * 2 >= n) out.push(`${s.hour} of ${n} posts came within one hour.`);
  if (s.voices >= 2) out.push(`${s.voices} different voices read the same text.`);
  if (s.again) out.push(`${many(s.again)} also share another text together.`);
  if (s.repeat) out.push(`${many(s.repeat)} posted it several times.`);
  if (s.fresh) out.push(`${many(s.fresh)} ${s.fresh === 1 ? "was" : "were"} less than two months old.`);
  if (s.hidden) out.push(`${s.hidden} ${s.hidden === 1 ? "post hides" : "posts hide"} words from search with strange letters.`);
  if (s.listed) out.push(`${s.listed} ${s.listed === 1 ? "post links" : "posts link"} to a website on a public list${list ? ` (${list})` : ""}.`);
  if (more) out.push(`Gemini searched for this text again, and found ${more.posts} more ${more.posts === 1 ? "copy" : "copies"}${more.views ? `, with ${big(more.views)} views` : ""}.`);
  if (s.after !== null && s.after >= 0.6) out.push(`It came early: ${Math.round(s.after * 100)}% of the posts on this theme came later.`);
  return out.length ? out : [`${n} posts, over ${duration(spread)}.`];
}

/** One group: what they did, how far it went, and an ordinary reason. Facts only, no blame. */
export function GroupCard({ group, field, onClose }: { group: Group; field: Field; onClose: () => void }) {
  const pair = group.exhibit.map((id) => field.posts.find((p) => p.id === id)).filter((p): p is Post => !!p);
  const listed = field.posts.find((p) => p.listed && group.postIds.includes(p.id))?.listed ?? null;
  const all = total(field.posts.map((p) => p.views));
  return (
    <aside className="card" aria-label="What this group posted">
      <button className="x" onClick={onClose} aria-label="Close">×</button>
      <h3>{group.name}</h3>
      <p>{group.accounts} accounts on {list(group.networks.map((v) => NAME[v]))} {group.how.slice(0, 2).map((h) => SHARE[h]).join(", and ")}. {group.does}</p>
      {group.views !== null && <>
        <p className="far"><b>{big(group.views)} views</b>{percent(group.views, all)} of the whole story</p>
      </>}
      <h4>{LOOKS[group.level]}</h4>
      <ul className="signs">{facts(group, listed).map((t) => <li key={t}>{t}</li>)}</ul>
      {group.tactics.length > 0 && <><h4>How it tries to influence people</h4><ul className="signs">{group.tactics.map((t) => <li key={t.kind}>{TACTICS[t.kind]}: <q>{t.quote}</q></li>)}</ul></>}
      {pair.length === 2 && (
        <div className="twins">
          <Twin post={pair[0]} spoken={group.how[0] === "spoken"} />
          <div className="gap">{gap(pair[1].t - pair[0].t)}</div>
          <Twin post={pair[1]} spoken={group.how[0] === "spoken"} />
        </div>
      )}
      <h4>We cannot see why</h4>
      <p className="tight">{group.why}</p>
      {group.source && <p className="tight"><a className="link" href={group.source.url} target="_blank" rel="noreferrer nofollow">{group.source.name} published the same words</a></p>}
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
