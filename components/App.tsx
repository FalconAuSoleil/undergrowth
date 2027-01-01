"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Field, GrowEvent, Post } from "@/lib/types";
import type { Pin, World } from "@/world/world";
import { lines, useGuide } from "./useGuide";
import { Evidence } from "./Evidence";
import { How } from "./How";
import { Strip } from "./Strip";
import { Daisy, Grass, Tulip } from "./icons";
import type { CaseCard } from "./types";

type Scene = "home" | "growing" | "field" | "under";

const n = (v: number) => v.toLocaleString("en-US");
const when = (t: number) => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function App({ cases }: { cases: CaseCard[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const pinBox = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const how = useRef<HTMLDialogElement>(null);
  const [scene, setScene] = useState<Scene>("home");
  const [field, setField] = useState<Field | null>(null);
  const [root, setRoot] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [say, setSay] = useState("");
  const [trouble, setTrouble] = useState<string | null>(null);
  const [tip, setTip] = useState<{ post: Post; wired: boolean; x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const shown = useRef<Field | null>(null);
  const sorted = useMemo(() => (field ? [...field.posts].sort((a, b) => a.t - b.t) : []), [field]);
  const sortedRef = useRef<Post[]>([]);
  sortedRef.current = sorted;

  // The world starts once, on the first prepared field, so there is something alive behind the question.
  useEffect(() => {
    let dead = false;
    let w: World | null = null;
    const el = canvas.current!;
    const onResize = () => w?.resize();
    (async () => {
      const [{ World: W }, first] = await Promise.all([import("@/world/world"), fetch(`/cases/${cases[0].slug}.json`).then((r) => r.json() as Promise<Field>)]);
      if (dead) return;
      const small = window.innerWidth < 820;
      w = new W(el, { blades: small ? 55_000 : 120_000 });
      world.current = w;
      (window as unknown as { __world: World }).__world = w;
      shown.current = first;
      w.load(first);
      w.hero();
      w.setOffset(small ? 0 : 0.1, small ? 0.16 : 0.2);
      w.onFrame = place;
      w.start();
      window.addEventListener("resize", onResize);
    })().catch(() => setTrouble("Your browser cannot show this 3D page. Try another browser."));
    return () => { dead = true; window.removeEventListener("resize", onResize); w?.dispose(); };
  }, [cases]);

  /** Labels follow the camera outside React: sixty times a second is not a render. */
  const place = (pins: Pin[], now: number) => {
    const host = pinBox.current;
    if (host) for (const p of pins) {
      const el = host.querySelector<HTMLElement>(`[data-pin="${CSS.escape(p.id)}"]`);
      if (!el) continue;
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      el.classList.toggle("off", !p.visible);
    }
    const list = sortedRef.current;
    if (clock.current && list.length) {
      const i = Math.min(list.length - 1, Math.floor(now * list.length));
      clock.current.textContent = when(list[i].t);
      if (count.current) count.current.textContent = n(i + 1);
    }
  };

  const open = useCallback((f: Field) => {
    const w = world.current;
    if (!w) return;
    shown.current = f;
    setField(f);
    setRoot(null);
    setTip(null);
    setTrouble(null);
    setScene("growing");
    w.load(f);
    w.overview();
    w.setOffset(window.innerWidth < 820 ? 0 : 0.16, window.innerWidth < 820 ? -0.14 : -0.055);
    w.grow(9, () => setScene("field"));
  }, []);

  const openCase = async (slug: string) => {
    const f = shown.current?.slug === slug ? shown.current : ((await (await fetch(`/cases/${slug}.json`)).json()) as Field);
    setSay("Each plant is one real post.");
    open(f);
  };

  const growLive = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setTrouble(null);
    setLog(["Gemini is reading your words."]);
    try {
      const res = await fetch("/api/grow", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ topic: q }) });
      if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "The search did not work. Try again in a minute.");
      let got: Field | null = null;
      for await (const l of lines(res.body)) {
        const e = JSON.parse(l) as GrowEvent;
        if (e.type === "say") setLog((v) => [...v, e.text]);
        if (e.type === "error") throw new Error(e.message);
        if (e.type === "field") got = e.field;
      }
      if (!got) throw new Error("The search stopped before the end. Try again.");
      setSay("Each plant is one real post.");
      open(got);
    } catch (e) {
      setTrouble((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const surface = useCallback(() => { setRoot(null); setScene("field"); world.current?.overview(); }, []);
  const under = useCallback(() => { setRoot(null); setTip(null); setScene("under"); world.current?.underground(); }, []);
  const showRoot = useCallback((id: string, below = true) => {
    setTip(null);
    setRoot(id);
    setScene(below ? "under" : "field");
    world.current?.focusRoot(id, below);
  }, []);
  const home = () => { setScene("home"); setField(null); setRoot(null); setTip(null); guide.reset(); world.current?.setNow(1); world.current?.hero(); world.current?.setOffset(window.innerWidth < 820 ? 0 : 0.1, window.innerWidth < 820 ? 0.16 : 0.2); };

  const guide = useGuide(field, {
    surface, under, showRoot,
    showStory: (id) => { setRoot(null); setScene("field"); world.current?.focusStory(id); },
    showPost: (id) => { setRoot(null); setScene("field"); world.current?.focusPost(id); },
    replay: () => { surface(); world.current?.grow(7); },
  });

  // The evidence card takes the right side: the world steps aside.
  useEffect(() => {
    if (scene === "home" || scene === "growing") return;
    if (window.innerWidth < 820) { world.current?.setOffset(0, root ? -0.24 : scene === "under" ? -0.2 : -0.19); return; }
    world.current?.setOffset(root ? -0.07 : 0.16, root ? -0.13 : scene === "under" ? -0.05 : -0.055);
  }, [root, scene]);

  // Drag to turn, wheel to zoom, tap to read.
  const press = useRef<{ x: number; y: number; moved: number } | null>(null);
  const onMove = (e: React.PointerEvent) => {
    const w = world.current;
    if (!w) return;
    if (press.current) {
      const dx = e.clientX - press.current.x;
      const dy = e.clientY - press.current.y;
      press.current = { x: e.clientX, y: e.clientY, moved: press.current.moved + Math.abs(dx) + Math.abs(dy) };
      w.drag(dx, dy);
      if (tip) setTip(null);
      return;
    }
    if (scene === "home" || scene === "growing" || e.pointerType === "touch") return;
    const hit = w.pick(e.clientX, e.clientY);
    w.hover(hit?.spot ?? null);
    canvas.current!.classList.toggle("hit", !!hit);
    setTip(hit?.spot ? { post: hit.spot.post, wired: !!hit.root, x: e.clientX, y: e.clientY } : null);
  };
  const onUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p || p.moved > 6 || scene === "home" || scene === "growing") return;
    const hit = world.current?.pick(e.clientX, e.clientY);
    if (hit?.root) showRoot(hit.root, true);
    else if (hit?.spot) setTip({ post: hit.spot.post, wired: false, x: e.clientX, y: e.clientY });
  };

  const actorOf = (id: string) => field?.actors.find((a) => a.id === id);
  const active = field?.roots.find((r) => r.id === root);

  return (
    <main className={`stage ${scene === "under" ? "under" : ""}`}>
      <canvas
        ref={canvas}
        aria-label="A floating island in 3D. Each plant is one public post."
        onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY, moved: 0 }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => { if (!press.current) { setTip(null); world.current?.hover(null); } }}
        onWheel={(e) => world.current?.zoom(Math.exp(e.deltaY * 0.0009))}
      />

      <div ref={pinBox}>
        {field && scene !== "home" && scene !== "growing" && field.stories.map((s) => (
          <div key={s.id} className="pin story off" data-pin={s.id}>
            <button onClick={() => { setRoot(null); setScene("field"); world.current?.focusStory(s.id); }}>{s.title}<small>{many(s.postIds.length)}</small></button>
          </div>
        ))}
        {field && scene === "under" && field.roots.map((r) => (
          <div key={r.id} className="pin box off" data-pin={r.id}>
            <button onClick={() => showRoot(r.id)}>{boxName(r)}<small>{many(r.postIds.length)}</small></button>
          </div>
        ))}
        {field && scene === "under" && field.actors.map((a) => (
          <div key={a.id} className="pin actor off" data-pin={a.id}>
            <button onClick={() => { const r = [...field.roots].filter((x) => x.actorId === a.id).sort((x, y) => y.postIds.length - x.postIds.length)[0]; if (r) showRoot(r.id); }}>
              {a.name}
              <small>{many(field.roots.filter((r) => r.actorId === a.id).reduce((v, r) => v + r.postIds.length, 0))}</small>
              <small>{seen(field.roots.filter((r) => r.actorId === a.id))}</small>
            </button>
          </div>
        ))}
      </div>

      <header className="top">
        <button className="mark" onClick={home}>Undergrowth</button>
        <nav>
          <button className="link" onClick={() => how.current?.showModal()}>How it works</button>
          {scene !== "home" && <button className="link" onClick={home}>New search</button>}
        </nav>
      </header>

      {scene === "home" && (
        <section className="panel home rise">
          <h1>Who is really talking about this?</h1>
          <p className="lede">Type a news story. We find public posts about it and show each one as a plant. Some grow alone, like wild grass. Some grow in rows, like tulips.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); void growLive(topic); }}>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="A protest, a rumour, a YouTube link…" aria-label="News story to search" maxLength={300} disabled={busy} />
            <button className="btn" disabled={busy || !topic.trim()}>{busy ? "Searching…" : "Search"}</button>
          </form>
          {trouble && <p className="say" role="alert">{trouble}</p>}
          {busy ? (
            <ol className="log" role="status">{log.map((l, i) => <li key={i} className={i === log.length - 1 ? "now" : ""}>{l}</li>)}</ol>
          ) : (
            <div className="chips"><span>Or try one of these:</span>{cases.map((c) => <button key={c.slug} className="link" onClick={() => void openCase(c.slug)}>{c.title}</button>)}</div>
          )}
        </section>
      )}

      {scene === "growing" && field && (
        <section className="panel solo">
          <div className="clock" ref={clock} />
          <p className="say"><span ref={count} /> posts. {say}</p>
        </section>
      )}

      {scene === "field" && field && (
        <section className="panel rise" key={guide.question ?? "verdict"}>
          {guide.question ? <Answer guide={guide} /> : (
            <>
              <h2>{field.verdict.headline}</h2>
              <p className="lede">{field.verdict.sentence}</p>
              <ul className="tally">
                <li><Grass /><span><b>{n(field.verdict.separate)}</b> separate posts</span></li>
                <li><Tulip /><span><b>{n(field.verdict.connected)}</b> connected {field.verdict.connected === 1 ? "post" : "posts"}</span></li>
                <li><Daisy /><span><b>{n(field.verdict.press)}</b> news articles</span></li>
              </ul>
              {field.cleared.length > 0 && <p className="note">Gemini found a normal reason for {n(field.cleared.reduce((a, c) => a + c.postIds.length, 0))} more: {field.cleared[0].explanation}</p>}
            </>
          )}
          <div className="row">
            <button className={`btn ${field.roots.length ? "wire" : ""}`} onClick={under}>Look underground</button>
            {guide.question && <button className="link" onClick={() => { guide.reset(); surface(); }}>Back to the result</button>}
          </div>
          {!guide.question && <Strip field={field} posts={sorted} onScrub={(v) => world.current?.setNow(v)} />}
        </section>
      )}

      {scene === "under" && field && (
        <section className="panel rise" key={`u${guide.question ?? ""}${root ? 1 : 0}`}>
          {guide.question ? <Answer guide={guide} /> : root ? null : (
            <>
              <h2>{field.roots.length ? "Connected posts share a root" : "Nothing is connected here"}</h2>
              <p className="lede">{field.roots.length ? "White roots are separate posts. Coloured roots are posts with the same text or the same publisher. Click a bulb to see why." : "Every post we found has its own root."}</p>
            </>
          )}
          <div className="row">
            <button className="btn" onClick={surface}>Back to the surface</button>
            {root && <button className="link" onClick={under}>See all roots</button>}
          </div>
        </section>
      )}

      {active && field && <Evidence root={active} actor={actorOf(active.actorId)!} field={field} onClose={() => (scene === "under" ? under() : surface())} />}

      {field && (scene === "field" || scene === "under") && (
        <div className="foot">
          {!guide.question && !active && (
            <div className="hints">{["Which posts are connected?", "Show me a separate post", "Could you be wrong?"].map((q) => <button key={q} className="link" onClick={() => void guide.ask(q)}>{q}</button>)}</div>
          )}
          <form className="ask" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const q = new FormData(f).get("q") as string; if (q.trim()) { f.reset(); void guide.ask(q.trim()); } }}>
            <input name="q" placeholder="Ask a question about this story" aria-label="Ask a question about this story" maxLength={300} autoComplete="off" />
            <button className="btn" disabled={guide.busy}>{guide.busy ? "…" : "Ask"}</button>
          </form>
        </div>
      )}

      {tip && <Tip {...tip} />}
      <How ref={how} field={field} />
    </main>
  );
}

const boxName = (r: Field["roots"][number]) =>
  r.kind === "sync" ? "Same text" : r.kind === "relay" ? "Reposts from Telegram" : "Same publisher";

const many = (v: number) => `${n(v)} ${v === 1 ? "post" : "posts"}`;

/** What the platforms show in public, and nothing else. */
const seen = (roots: Field["roots"]) => {
  const views = roots.map((r) => r.reach.views).filter((v): v is number => v !== null);
  return views.length ? `seen ${n(views.reduce((a, b) => a + b, 0))} times` : "no public view count";
};

function Answer({ guide }: { guide: ReturnType<typeof useGuide> }) {
  return (
    <div role="status">
      <p className="say" style={{ marginTop: 0, marginBottom: 8 }}>{guide.question}</p>
      <p className="answer">{guide.answer || guide.doing || "Looking…"}</p>
    </div>
  );
}

function Tip({ post, wired, x, y }: { post: Post; wired: boolean; x: number; y: number }) {
  const left = Math.min(x + 18, (typeof window === "undefined" ? 1200 : window.innerWidth) - 350);
  const above = y > (typeof window === "undefined" ? 800 : window.innerHeight) * 0.6;
  return (
    <div className="tip" style={{ transform: `translate(${left}px, ${y + (above ? -18 : 18)}px) translateY(${above ? "-100%" : "0"})` }}>
      <header><span>{post.author}</span><time>{when(post.t)}</time></header>
      <p>{post.text}</p>
      {wired && <footer>Connected post. Click to see why.</footer>}
    </div>
  );
}
