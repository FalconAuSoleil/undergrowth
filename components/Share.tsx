import { measure, tell } from "@/lib/detect/verdict";
import type { Field, Platform } from "@/lib/types";
import { tiny } from "@/lib/words";

const n = (v: number) => v.toLocaleString("en-US");

/** How big the story is, and how much of it comes from groups: one number, one bar. */
export function Share({ field, network }: { field: Field; network: Platform | null }) {
  const m = measure(field, network);
  if (m.thin) return <p className="found">Only {n(m.posts)} posts. Too few to look for groups.</p>;
  return (
    <div className="share" role="img" aria-label={tell(field, network).join(" ")}>
      <p><b>{m.views ? `${tiny(m.views)} views` : `${n(m.posts)} ${m.posts === 1 ? "post" : "posts"}`}</b>{m.views && <span>{n(m.posts)} {m.posts === 1 ? "post" : "posts"}</span>}</p>
      {/* A very small share stays visible. */}
      <div className="bar">{m.part > 0 && <i style={{ flexBasis: `max(6px, ${(m.part * 100).toFixed(1)}%)` }} />}<i /></div>
      <p className="keys">{m.part > 0 ? <><span>{m.percent} from groups</span><span>people on their own</span></> : <span className="alone">No group found</span>}</p>
    </div>
  );
}
