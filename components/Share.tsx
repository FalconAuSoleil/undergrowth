import { measure, tell } from "@/lib/detect/verdict";
import type { Field, Platform } from "@/lib/types";
import { tiny } from "@/lib/words";

const n = (v: number) => v.toLocaleString("en-US");

/** How big the story is, and how much of it comes from groups: one number, one bar. */
export function Share({ field, network }: { field: Field; network: Platform | null }) {
  const m = measure(field, network);
  if (m.thin) return <p className="found">Only {n(m.posts)} posts. Too few to look for groups.</p>;
  const serious = m.slices.some((x) => x.kind === "warning");
  const alone = m.slices.every((x) => x.kind === "own");
  return (
    <div className="share" role="img" aria-label={tell(field, network).join(" ")}>
      <p><b>{m.views ? `${tiny(m.views)} views` : `${n(m.posts)} ${m.posts === 1 ? "post" : "posts"}`}</b>{m.views && <span>{n(m.posts)} {m.posts === 1 ? "post" : "posts"}</span>}</p>
      {/* A very small share stays visible. */}
      <div className="bar">{m.slices.map((x) => <i key={x.kind} className={x.kind} style={{ flex: `${x.part} 1 6px` }} />)}</div>
      <p className="keys">{alone ? <span className="own">No group found</span> : m.slices.map((x) => <span key={x.kind} className={x.kind}>{x.percent.replace("less than ", "<")} {x.kind === "own" ? "alone" : x.kind === "warning" ? "warning signs" : serious ? "other groups" : "from groups"}</span>)}</p>
    </div>
  );
}
