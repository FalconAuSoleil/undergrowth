import { useMemo, useRef, useState } from "react";
import type { Field, Post } from "@/lib/types";

const BINS = 72;
const day = (t: number) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The event over time. Drag across it to see the field as it was. */
export function Strip({ field, posts, onScrub }: { field: Field; posts: Post[]; onScrub: (v: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  const [at, setAt] = useState(1);
  const { from, to } = { from: posts[0]?.t ?? 0, to: posts.at(-1)?.t ?? 1 };
  const bars = useMemo(() => {
    const wired = new Set(field.roots.flatMap((r) => r.postIds));
    const b = Array.from({ length: BINS }, () => ({ separate: 0, wired: 0 }));
    for (const p of posts) b[Math.min(BINS - 1, Math.floor(((p.t - from) / (to - from || 1)) * BINS))][wired.has(p.id) ? "wired" : "separate"]++;
    return b;
  }, [field, posts, from, to]);
  const max = Math.max(1, ...bars.map((b) => b.separate + b.wired));
  const scrub = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    const v = Math.min(1, Math.max(0, (x - r.left) / r.width));
    const t = from + v * (to - from);
    setAt(v);
    let i = 0;
    while (i < posts.length && posts[i].t <= t) i++;
    onScrub(v > 0.995 ? 1 : i / posts.length);
  };
  return (
    <div className="strip">
      <svg ref={ref} viewBox={`0 0 ${BINS} 44`} preserveAspectRatio="none" role="slider" aria-label="Go back in time" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} tabIndex={0}
        onKeyDown={(e) => { const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (d) { const r = ref.current!.getBoundingClientRect(); scrub(r.left + (at + d * 0.02) * r.width); } }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrub(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) scrub(e.clientX); }}>
        <rect width={BINS} height="44" fill="transparent" />
        {bars.map((b, i) => {
          const w = (b.separate / max) * 42;
          const q = (b.wired / max) * 42;
          const on = (i + 0.5) / BINS <= at;
          return (
            <g key={i} opacity={on ? 1 : 0.28}>
              <rect x={i + 0.12} width={0.76} y={44 - q} height={q} fill="var(--wire)" />
              <rect x={i + 0.12} width={0.76} y={44 - q - w} height={w} fill="currentColor" opacity={0.72} />
            </g>
          );
        })}
      </svg>
      <div><span>{day(from)}</span><span>{at < 0.995 ? day(from + at * (to - from)) : "Drag to go back in time"}</span><span>{day(to)}</span></div>
    </div>
  );
}
