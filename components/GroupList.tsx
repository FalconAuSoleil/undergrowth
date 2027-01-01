import { useEffect, useRef, useState } from "react";
import type { Group, Level } from "@/lib/types";
import { tiny } from "@/lib/words";
import { tint } from "@/world/glsl";

/** The colour of the bulb and of its tulips, for the page. */
const shade = (i: number) => `rgb(${tint(i).map((v) => Math.round(255 * Math.min(1, v * 0.8 + 0.2) ** 0.6)).join(" ")})`;
const TITLE: Record<Level, string> = { warning: "Warning signs", organised: "Look organised", shared: "Ordinary" };
const FEW = 4;

/** Every group by name, when there are too many to write them all in the earth. The ordinary ones stay folded. */
export function GroupList({ groups, peeked, onPeek, onOpen }: { groups: Group[]; peeked: string | null; onPeek: (id: string | null) => void; onOpen: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // The names that were just unfolded come into view.
  useEffect(() => { const fold = open && box.current?.querySelector<HTMLElement>(".fold"); if (fold) box.current!.scrollTop = fold.offsetTop - 4; }, [open]);
  const by = (level: Level) => groups.map((g, i) => ({ g, i })).filter((x) => x.g.level === level).sort((a, b) => (b.g.views ?? 0) - (a.g.views ?? 0));
  const serious = groups.some((g) => g.level !== "shared");
  return (
    <div className="list" ref={box} onPointerLeave={() => onPeek(null)}>
      {(["warning", "organised", "shared"] as const).map((level) => {
        const rows = by(level);
        if (!rows.length) return null;
        const folded = level === "shared" && serious && rows.length > FEW && !open;
        return (
          <section key={level}>
            {level === "shared" && serious && rows.length > FEW
              ? <button className="fold" aria-expanded={open} onClick={() => setOpen(!open)}>{rows.length} ordinary groups</button>
              : <h3 className={level}>{TITLE[level]}</h3>}
            {!folded && <ul>{rows.map(({ g, i }) => (
              <li key={g.id}><button className={peeked === g.id ? "on" : ""} onPointerEnter={() => onPeek(g.id)} onFocus={() => onPeek(g.id)} onBlur={() => onPeek(null)} onClick={() => onOpen(g.id)}>
                <i style={{ background: shade(i) }} /><b>{g.name}</b><span>{g.views ? tiny(g.views) : g.postIds.length}<em>{g.views ? " views" : " posts"}</em></span>
              </button></li>
            ))}</ul>}
          </section>
        );
      })}
    </div>
  );
}
