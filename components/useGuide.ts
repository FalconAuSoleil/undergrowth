import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { percent, split, weigh } from "@/lib/detect/impact";
import { matcher } from "@/lib/detect/text";
import type { Field, Platform, Post } from "@/lib/types";
import { NAME, total } from "@/lib/words";

export interface Moves {
  surface(): void;
  under(): void;
  showGroup(id: string): void;
  showTheme(id: string): void;
  only(network: Platform | null): void;
  showPost(id: string): void;
  replay(): void;
}

interface Call { id: string; name: string; args: { group_id?: string; network?: string; words?: string; kind?: string; most_seen?: boolean; theme_id?: string; post_id?: string } }

/** What Gemini knows about the field: the measurements, not the raw posts. It asks for those with find_posts. */
export const dossier = (f: Field): string =>
  JSON.stringify({
    topic: f.plan.topic,
    what_happened: f.about,
    background: f.plan.context,
    days: [f.plan.from, f.plan.to].map((t) => new Date(t).toISOString().slice(0, 10)),
    result: f.verdict,
    networks: f.networks.map((v) => ({ id: v.platform, name: NAME[v.platform], posts: v.posts, views: v.views, likes: v.likes, videos_heard_by_gemini: v.heard, missing: v.missing })),
    themes: f.themes.map((t) => {
      const mine = f.posts.filter((p) => t.postIds.includes(p.id) && p.platform !== "press");
      const held = new Set(f.groups.flatMap((g) => g.postIds));
      const g = mine.filter((p) => held.has(p.id));
      return { id: t.id, title: t.title, ...weigh(mine), from_groups: { posts: g.length, views: weigh(g).views, share_of_views: percent(weigh(g).views, weigh(mine).views) } };
    }),
    all_views: weigh(f.posts).views,
    views_from_groups: weigh(split(f).groups).views,
    groups: f.groups.map((g) => ({ id: g.id, name: g.name, posts: g.postIds.length, accounts: g.accounts, networks: g.networks.map((v) => NAME[v]), words_are: g.how, what_it_says: g.does, level: g.level, posts_in_busiest_hour: g.signs.hour, accounts_that_also_share_another_text_together: g.signs.again, accounts_that_posted_it_several_times: g.signs.repeat, accounts_less_than_two_months_old: g.signs.fresh, posts_with_disguised_letters: g.signs.hidden, share_of_the_theme_that_came_later: g.signs.after === null ? null : percent(g.signs.after, 1), how_the_text_moves_people: g.tactics, themes: f.themes.filter((t) => g.postIds.some((id) => t.postIds.includes(id))).map((t) => t.title), hours_between_first_and_last: Math.round(g.spread / 360) / 10, views: g.views, ordinary_reason: g.why })),
    most_seen: [...f.posts].filter((p) => p.views !== null).sort((a, b) => b.views! - a.views!).slice(0, 5).map(brief),
    set_aside_because_off_topic: f.dropped,
  });

const DOING: Record<string, string> = { show_group: "Opening this group…", show_theme: "Going to this theme…", show_network: "Keeping one network…", find_posts: "Reading posts…", show_post: "Going closer…", look_from_above: "Going back up…", look_underground: "Going underground…", replay: "Going back to the first post…" };

export function useGuide(field: Field | null, moves: Moves) {
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [doing, setDoing] = useState("");
  const [busy, setBusy] = useState(false);
  const previous = useRef<string | undefined>(undefined);
  const turn = useRef(0);
  const live = useRef(moves);
  live.current = moves;
  useEffect(() => { previous.current = undefined; turn.current++; setQuestion(null); setAnswer(""); setBusy(false); }, [field]);

  const run = useCallback((c: Call, f: Field): unknown => {
    const m = live.current;
    switch (c.name) {
      case "show_group": {
        const g = f.groups.find((x) => x.id === c.args.group_id);
        if (!g) return { error: "No such group. Use an id from the dossier." };
        m.showGroup(g.id);
        return { shown: true, posts_on_screen: g.exhibit.map((id) => f.posts.find((p) => p.id === id)).filter((p): p is Post => !!p).map(brief) };
      }
      case "show_theme":
        if (!f.themes.some((t) => t.id === c.args.theme_id)) return { error: "No such theme. Use an id from the dossier." };
        m.showTheme(c.args.theme_id!);
        return { shown: true };
      case "show_network": {
        if (c.args.network === "all") { m.only(null); return { shown: true }; }
        if (!f.networks.some((v) => v.platform === c.args.network && v.posts)) return { error: "We have no posts from there." };
        m.only(c.args.network as Platform);
        return { shown: true };
      }
      case "find_posts": {
        const held = new Set(f.groups.flatMap((g) => g.postIds));
        const theme = f.themes.find((t) => t.id === c.args.theme_id);
        const hit = c.args.words?.trim() ? matcher(c.args.words.split(/\s+/)) : () => true;
        const list = f.posts.filter((p) =>
          (c.args.kind === "news" ? p.platform === "press" : c.args.kind === "in_groups" ? held.has(p.id) : p.platform !== "press" && !held.has(p.id)) &&
          (!c.args.network || p.platform === c.args.network) && (!theme || theme.postIds.includes(p.id)) && hit(`${p.text} ${p.heard ?? ""}`));
        if (c.args.most_seen) return { matches: list.length, posts: [...list].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 8).map(brief) };
        const stride = Math.max(1, list.length / 10);
        return { matches: list.length, posts: Array.from({ length: Math.min(10, list.length) }, (_, i) => brief(list[Math.floor(i * stride)])) };
      }
      case "show_post":
        if (!f.posts.some((p) => p.id === c.args.post_id)) return { error: "No such post. Use an id returned by find_posts." };
        m.showPost(c.args.post_id!);
        return { shown: true };
      case "look_from_above": m.surface(); return { shown: true };
      case "look_underground": m.under(); return { shown: true };
      case "replay": m.replay(); return { shown: true };
      default: return { error: "Unknown move." };
    }
  }, []);

  const ask = useCallback(async (q: string) => {
    if (!field) return;
    const mine = ++turn.current;
    const alive = () => turn.current === mine;
    setQuestion(q);
    setAnswer("");
    setDoing("Thinking…");
    setBusy(true);
    try {
      let body: Record<string, unknown> = previous.current ? { question: q, previous: previous.current } : { question: q, dossier: dossier(field) };
      for (let round = 0; round < 6; round++) {
        const res = await fetch("/api/guide", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
        if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => null)) as { message?: string } | null)?.message ?? "The guide did not answer. Try again.");
        const calls: Call[] = [];
        let id: string | undefined;
        let text = "";
        for await (const l of lines(res.body)) {
          if (!alive()) return;
          const e = JSON.parse(l) as { text?: string; call?: Call; done?: string; error?: string };
          if (e.error) throw new Error(e.error);
          if (e.text) setAnswer((text += e.text));
          if (e.call) calls.push(e.call);
          if (e.done) id = e.done;
        }
        if (!id) throw new Error("The guide was cut off. Try again.");
        previous.current = id;
        if (!calls.length) break;
        const results = [];
        for (const c of calls) {
          setDoing(DOING[c.name] ?? "Looking…");
          results.push({ id: c.id, name: c.name, result: JSON.stringify(run(c, field)) });
        }
        body = { results, previous: id };
      }
    } catch (e) {
      if (alive()) { setAnswer((e as Error).message); previous.current = undefined; }
    } finally {
      if (alive()) { setBusy(false); setDoing(""); }
    }
  }, [field, run]);

  const reset = useCallback(() => { turn.current++; setQuestion(null); setAnswer(""); setDoing(""); setBusy(false); }, []);
  return useMemo(() => ({ question, answer, doing, busy, ask, reset }), [question, answer, doing, busy, ask, reset]);
}

const brief = (p: Post) => ({ id: p.id, by: p.author, at: new Date(p.t).toISOString().slice(0, 19), on: NAME[p.platform], views: p.views, likes: p.likes, wrote: p.text.slice(0, 220), ...(p.heard ? { said_in_the_video: p.heard.slice(0, 220) } : {}) });

export async function* lines(body: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parts = (rest + value).split("\n");
    rest = parts.pop()!;
    for (const p of parts) if (p) yield p;
  }
  if (rest.trim()) yield rest;
}
