import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { matcher } from "@/lib/detect/text";
import type { Field, Post } from "@/lib/types";

export interface Moves {
  surface(): void;
  under(): void;
  showRoot(id: string, below?: boolean): void;
  showStory(id: string): void;
  showPost(id: string): void;
  replay(): void;
}

interface Call { id: string; name: string; args: Record<string, string | undefined> }

/** What Gemini knows about the field: the measurements, not the raw posts. It asks for those with find_posts. */
export const dossier = (f: Field): string =>
  JSON.stringify({
    topic: f.plan.topic,
    background: f.plan.context,
    days: [f.plan.from, f.plan.to].map((t) => new Date(t).toISOString().slice(0, 10)),
    result: f.verdict,
    personal_posts: f.reach,
    stories: f.stories.map((s) => ({ id: s.id, title: s.title, posts: s.postIds.length })),
    groups: f.roots.map((r) => ({ id: r.id, kind: r.kind, posts: r.postIds.length, outlets: r.outlets.slice(0, 10), copies_from: r.copies.slice(0, 10), evidence: r.evidence, views: r.reach.views, personal_posts_that_link_to_it: r.reach.linkedBy, publisher: r.actorId })),
    publishers: f.actors.map((a) => ({ id: a.id, name: a.name, described_by_a_public_source: a.attribution === "documented", note: a.note, sources: a.references.map((r) => r.publisher) })),
    normal_reason_found: f.cleared.map((c) => c.explanation),
    searched: f.coverage.map((c) => ({ where: c.label, posts: c.posts, answered: c.ok })),
  });

const DOING: Record<string, string> = { show_group: "Opening this group…", show_story: "Going to this part…", find_posts: "Reading posts…", show_post: "Going closer…", look_from_above: "Going back up…", look_underground: "Going underground…", replay: "Going back to the first post…" };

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
        const r = f.roots.find((x) => x.id === c.args.group_id);
        if (!r) return { error: "No such group. Use an id from the dossier." };
        m.showRoot(r.id);
        const show = r.exhibit?.map((id) => f.posts.find((p) => p.id === id)).filter((p): p is Post => !!p).map(brief);
        return { shown: true, evidence_on_screen: show ?? r.postIds.slice(0, 2).map((id) => f.posts.find((p) => p.id === id)).filter((p): p is Post => !!p).map(brief) };
      }
      case "show_story":
        if (!f.stories.some((s) => s.id === c.args.story_id)) return { error: "No such story." };
        m.showStory(c.args.story_id!);
        return { shown: true };
      case "find_posts": {
        const held = new Set(f.roots.flatMap((r) => r.postIds));
        const story = f.stories.find((s) => s.id === c.args.story_id);
        const hit = c.args.words?.trim() ? matcher(c.args.words.split(/\s+/)) : () => true;
        const list = f.posts.filter((p) =>
          (c.args.kind === "news" ? p.platform === "press" && !held.has(p.id) : c.args.kind === "connected" ? held.has(p.id) : p.platform !== "press" && !held.has(p.id)) &&
          (!story || story.postIds.includes(p.id)) && p.text.length > 50 && hit(p.text));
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

const brief = (p: Post) => ({ id: p.id, by: p.author, at: new Date(p.t).toISOString().slice(0, 19), says: p.text.slice(0, 220) });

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
