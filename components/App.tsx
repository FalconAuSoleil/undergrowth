"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Field, GrowEvent, Platform, Post } from "@/lib/types";
import { percent, remaining, together, weigh } from "@/lib/detect/impact";
import { big, NAME, tiny } from "@/lib/words";
import type { Pin, World } from "@/world/world";
import { lines, useGuide } from "./useGuide";
import { GroupCard } from "./GroupCard";
import { How } from "./How";
import { Daisy, Sunflower, Tulip } from "./icons";
import type { CaseCard } from "./types";

type Scene = "home" | "growing" | "field" | "under";

const n = (v: number) => v.toLocaleString("en-US");
const size = (w: { posts: number; views: number | null; likes: number | null }, write = tiny) => (w.views ? `${write(w.views)} views` : w.likes ? `${write(w.likes)} likes` : `${n(w.posts)} ${w.posts === 1 ? "post" : "posts"}`);
/** The island before the first search: grass and sky. */
const EMPTY: Field = { slug: "empty", plan: { topic: "", title: "", context: "", languages: [], queries: [], hashtags: [], from: 0, to: 0 }, collectedAt: 0, posts: [], themes: [], groups: [], networks: [], dropped: 0, verdict: { kind: "thin", headline: "", sentence: "", own: 0, same: 0, press: 0 } };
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
  const [group, setGroup] = useState<string | null>(null);
  const [topic, setTopic] = useState("");
  const [say, setSay] = useState("");
  const [trouble, setTrouble] = useState<string | null>(null);
  const [tip, setTip] = useState<{ post: Post; same: boolean; x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [network, setNetwork] = useState<Platform | null>(null);
  const [without, setWithout] = useState(false);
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
      const [{ World: W }, first] = await Promise.all([import("@/world/world"), cases[0] ? fetch(`/cases/${cases[0].slug}.json`).then((r) => r.json() as Promise<Field>) : EMPTY]);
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
      el.style.setProperty("--stem", `${p.stem.toFixed(1)}px`);
      el.style.zIndex = String(Math.round(p.y));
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
    setGroup(null);
    setTip(null);
    setTrouble(null);
    setScene("growing");
    setNetwork(null);
    setWithout(false);
    w.load(f);
    w.overview();
    w.setOffset(window.innerWidth < 820 ? 0 : 0.175, window.innerWidth < 820 ? -0.14 : -0.055);
    w.grow(9, () => setScene("field"));
  }, []);

  const openCase = async (slug: string) => {
    const f = shown.current?.slug === slug ? shown.current : ((await (await fetch(`/cases/${slug}.json`)).json()) as Field);
    setSay("Each flower is one real post.");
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
      setSay("Each flower is one real post.");
      open(got);
    } catch (e) {
      setTrouble((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const only = useCallback((v: Platform | null) => { setNetwork(v); setTip(null); world.current?.show(v); }, []);
  const remove = useCallback((away: boolean) => { setWithout(away); setTip(null); world.current?.remove(away); }, []);
  const surface = useCallback(() => { setGroup(null); setScene("field"); world.current?.overview(); }, []);
  const under = useCallback(() => { remove(false); only(null); setGroup(null); setScene("under"); world.current?.underground(); }, [only, remove]);
  const showGroup = useCallback((id: string) => {
    remove(false);
    only(null);
    setGroup(id);
    setScene("under");
    world.current?.focusGroup(id);
  }, [only, remove]);
  const home = () => { setScene("home"); setField(null); setGroup(null); setAsking(false); only(null); remove(false); guide.reset(); world.current?.setNow(1); world.current?.hero(); world.current?.setOffset(window.innerWidth < 820 ? 0 : 0.1, window.innerWidth < 820 ? 0.16 : 0.2); };

  const guide = useGuide(field, {
    surface, under, showGroup, only,
    remove: (away) => { if (away) surface(); remove(away); },
    showTheme: (id) => { setGroup(null); setScene("field"); world.current?.focusTheme(id); },
    showPost: (id) => { setGroup(null); only(null); remove(false); setScene("field"); world.current?.focusPost(id); },
    replay: () => { surface(); world.current?.grow(7); },
  });

  /** What each theme weighs, with the network and the tulips that are on screen, and how much of it comes from the groups. */
  const themes = useMemo(() => {
    if (!field) return [];
    const full = remaining(field, network, false).filter((p) => p.platform !== "press");
    const own = new Set(remaining(field, network, true).map((p) => p.id));
    return field.themes.map(({ id, title, postIds }) => {
      const mine = new Set(postIds);
      const all = full.filter((p) => mine.has(p.id));
      const now = weigh(without ? all.filter((p) => own.has(p.id)) : all);
      const groups = weigh(all.filter((p) => !own.has(p.id)));
      return { id, title, now, groups: groups.posts ? { views: groups.views, share: groups.views && weigh(all).views ? percent(groups.views, weigh(all).views) : percent(groups.posts, all.length) } : null };
    });
  }, [field, network, without]);
  const lost = useMemo(() => {
    if (!field) return { views: 0, all: 0 };
    const all = weigh(remaining(field, network, false)).views ?? 0;
    return { all, views: all - (weigh(remaining(field, network, true)).views ?? 0) };
  }, [field, network]);
  /** The flowers on screen. */
  const tally = useMemo(() => {
    const now = field ? remaining(field, network, without) : [];
    const held = new Set(field?.groups.flatMap((g) => g.postIds));
    const social = now.filter((p) => p.platform !== "press");
    const same = social.filter((p) => held.has(p.id)).length;
    return { ...weigh(social), same, own: social.length - same, press: now.length - social.length };
  }, [field, network, without]);

  // The evidence card takes the right side: the world steps aside.
  useEffect(() => {
    if (scene === "home" || scene === "growing") return;
    if (window.innerWidth < 820) { world.current?.setOffset(0, group ? -0.24 : scene === "under" ? -0.2 : -0.19); return; }
    world.current?.setOffset(group ? -0.07 : scene === "under" ? 0.145 : 0.175, group ? -0.13 : scene === "under" ? -0.05 : -0.055);
  }, [group, scene]);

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
    setTip(hit?.spot ? { post: hit.spot.post, same: !!hit.group, x: e.clientX, y: e.clientY } : null);
  };
  const onUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p || p.moved > 6 || scene === "home" || scene === "growing") return;
    const hit = world.current?.pick(e.clientX, e.clientY);
    if (hit?.group) showGroup(hit.group);
    else if (hit?.spot) setTip({ post: hit.spot.post, same: false, x: e.clientX, y: e.clientY });
  };

  const active = field?.groups.find((g) => g.id === group);
  const groups = field?.groups.length ?? 0;

  return (
    <main className={`stage ${scene === "under" ? "under" : ""} ${without ? "without" : ""}`}>
      <canvas
        ref={canvas}
        aria-label="A floating island in 3D. Each flower is one public post."
        onPointerDown={(e) => { press.current = { x: e.clientX, y: e.clientY, moved: 0 }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => { if (!press.current) { setTip(null); world.current?.hover(null); } }}
        onWheel={(e) => world.current?.zoom(Math.exp(e.deltaY * 0.0009))}
      />

      <div className="pins" ref={pinBox}>
        {field && (scene === "field" || scene === "growing") && themes.map(({ id, title, now, groups: g }) => (
          <div key={id} className="pin plot off" data-pin={id}><div>{title}<small><span>{size(now)}</span>{g && scene === "field" && <em>{without ? ` −${g.views ? tiny(g.views) : g.share}` : ` ${g.share.replace("less than ", "<")} by groups`}</em>}</small></div></div>
        ))}
        {field && scene === "under" && field.groups.map((g) => (
          <div key={g.id} className="pin group off" data-pin={g.id}><button onClick={() => showGroup(g.id)}>{g.name}<small>{g.views ? `${tiny(g.views)} views` : `${n(g.postIds.length)} posts`}{together(g) && <em>work together</em>}</small></button></div>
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
          <p className="lede">Type a news story. See what people post about it, and if groups of accounts work together on it.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); void growLive(topic); }}>
            <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="A protest, a rumour, a YouTube link…" aria-label="News story to search" maxLength={300} disabled={busy} />
            <button className="btn" disabled={busy || !topic.trim()}>{busy ? "Searching…" : "Search"}</button>
          </form>
          {trouble && <p className="say paper" role="alert">{trouble}</p>}
          {busy ? (
            <ol className="log paper" role="status">{log.map((l, i) => <li key={i} className={i === log.length - 1 ? "now" : ""}>{l}</li>)}</ol>
          ) : (
            cases.length > 0 && <div className="chips"><span>Or try one of these:</span>{cases.map((c) => <button key={c.slug} className="link" onClick={() => void openCase(c.slug)}>{c.title}</button>)}</div>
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
              <h2>{without ? "The story without the groups" : network ? `The story on ${NAME[network]}` : field.verdict.headline}</h2>
              <p className="lede">{without ? `We count ${big(lost.views)} fewer views. That is ${percent(lost.views, lost.all)} of the story.` : network ? `We count ${size({ posts: tally.own + tally.same, views: tally.views, likes: tally.likes }, big)}. ${tally.same ? `${n(tally.same)} ${tally.same === 1 ? "post is" : "posts are"} from groups.` : "We found no group there."}` : field.verdict.sentence}</p>
              <ul className="tally">
                <li><Sunflower /><span><b>{n(tally.own)}</b> on their own</span></li>
                <li><Tulip /><span><b>{n(tally.same)}</b> in groups</span></li>
                <li><Daisy /><span><b>{n(tally.press)}</b> news</span></li>
              </ul>
              <div className="nets" role="group" aria-label="Show one network">
                {field.networks.filter((v) => v.posts && v.platform !== "press").map((v) => <button key={v.platform} aria-pressed={network === v.platform} onClick={() => only(network === v.platform ? null : v.platform)}>{NAME[v.platform]}</button>)}
              </div>
            </>
          )}
          <div className="row">
            <button className={`btn ${groups ? "wire" : ""}`} onClick={under}>Look underground</button>
            {groups > 0 && !guide.question && <button className="btn plain" onClick={() => remove(!without)}>{without ? "Put the groups back" : "Remove the groups"}</button>}
            {guide.question && <button className="btn plain" onClick={() => { guide.reset(); surface(); }}>Back to the result</button>}
          </div>
        </section>
      )}

      {scene === "under" && field && (
        <section className="panel rise" key={`u${guide.question ?? ""}${group ? 1 : 0}`}>
          {guide.question ? <Answer guide={guide} /> : group ? null : (
            <>
              <h2>{groups ? "The groups under the story" : "No group here"}</h2>
              <p className="lede">{groups ? "Each bulb is a group of accounts that post the same text. Click one to see what they did." : "Every post we found has its own words."}</p>
            </>
          )}
          <div className="row">
            <button className="btn" onClick={surface}>Back to the surface</button>
            {group && <button className="btn plain" onClick={under}>See all roots</button>}
          </div>
        </section>
      )}

      {active && field && <GroupCard group={active} field={field} onClose={under} />}

      {field && (scene === "field" || scene === "under") && (
        <div className="foot">
          {(asking || guide.question) ? (<>
          {!guide.question && (
            <div className="hints">{["Is someone behind this?", "Could you be wrong?"].map((q) => <button key={q} onClick={() => void guide.ask(q)}>{q}</button>)}</div>
          )}
          <form className="ask" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const q = new FormData(f).get("q") as string; if (q.trim()) { f.reset(); void guide.ask(q.trim()); } }}>
            <input name="q" autoFocus placeholder="Ask about this story" aria-label="Ask a question about this story" maxLength={300} autoComplete="off" />
            <button className="btn" disabled={guide.busy}>{guide.busy ? "…" : "Ask"}</button>
          </form>
          </>) : <button className="btn" onClick={() => setAsking(true)}>Ask a question</button>}
        </div>
      )}

      {tip && <Tip {...tip} />}
      <How ref={how} field={field} />
    </main>
  );
}

function Answer({ guide }: { guide: ReturnType<typeof useGuide> }) {
  return (
    <div role="status" className="paper">
      <p className="say" style={{ marginTop: 0, marginBottom: 8 }}>{guide.question}</p>
      <p className="answer">{guide.answer || guide.doing || "Looking…"}</p>
    </div>
  );
}

function Tip({ post, same, x, y }: { post: Post; same: boolean; x: number; y: number }) {
  const left = Math.min(x + 18, (typeof window === "undefined" ? 1200 : window.innerWidth) - 350);
  const above = y > (typeof window === "undefined" ? 800 : window.innerHeight) * 0.6;
  return (
    <div className="tip" style={{ transform: `translate(${left}px, ${y + (above ? -18 : 18)}px) translateY(${above ? "-100%" : "0"})` }}>
      {(post.views ?? post.likes) !== null && <b>{size({ posts: 1, views: post.views, likes: post.likes })}</b>}
      <p>{post.text || (post.heard ? `“${post.heard}”` : "A video without text.")}</p>
      <small>{post.author}, {when(post.t)}</small>
      {same && <footer>Part of a group. Click to see it.</footer>}
    </div>
  );
}
