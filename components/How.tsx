import type { ReactNode, Ref } from "react";
import { PEOPLE } from "@/lib/detect/groups";
import type { Field, Network } from "@/lib/types";
import { NAME } from "@/lib/words";
import { Daisy, OtherWords, SameSpeech, SameTags, SameText, SameVideo, Sunflower, Tulip } from "./icons";

const n = (v: number) => v.toLocaleString("en-US");
const line = (c: Network) => `${NAME[c.platform]}: ${c.missing ? c.missing : `${n(c.posts)} ${c.platform === "press" ? "articles" : "posts"}${c.heard ? `, ${n(c.heard)} videos heard` : ""}`}`;

const SHARED = [
  { Icon: SameText, name: "The same text", how: "Most of the words are the same, in the same order." },
  { Icon: SameSpeech, name: "The same speech", how: "Several people read one text aloud, each with their own voice." },
  { Icon: SameVideo, name: "The same video", how: "Someone else posted it again, even cropped or with new text on it." },
  { Icon: SameTags, name: "The same hashtags", how: "At least four rare hashtags, in the same order." },
  { Icon: OtherWords, name: "The same text, other words", how: "Someone translated it, or changed the words." },
];

/** Three videos, one line each. A mark is a word, placed at the second when it is said. */
const Times = ({ rows }: { rows: number[][] }) => (
  <svg className="times" viewBox="0 0 200 46" aria-hidden>{rows.map((r, i) => <g key={i}><path d={`M0 ${8 + i * 15}h200`} stroke="#17271c26" />{r.map((x) => <rect key={x} x={x} y={2 + i * 15} width="7" height="12" rx="2.500" fill="#dd3b22" />)}</g>)}</svg>
);
const ONE = [6, 30, 47, 84, 104, 139, 176];
/** How sure Gemini is, and the line it has to pass. */
const Sure = ({ v }: { v: number }) => <div className="sure" aria-hidden><i style={{ width: `${v}%`, background: v >= 90 ? "#17271c" : "#17271c59" }} /><u style={{ left: "90%" }} /></div>;

const STEPS: { job: string; model: string; also?: string; does: string; show?: ReactNode }[] = [
  { job: "Prepare", model: "gemini-helium", does: "It turns your story into searches. For a protest in Paris, it searches in French and in English, with the words of people for and against." },
  {
    job: "Listen", model: "gemini-transcribe-1", also: "gemini-3.5-flash-lite for YouTube", does: "It turns speech into text, with the time of each word. The time tells us if people share a sound or a script.",
    show: <><p className="soft">Each line is a video. Each mark is a word.</p><div className="pair">
      <div><Times rows={[ONE, ONE, ONE]} /><p><b>Same timing</b> People reuse one sound. This is normal.</p></div>
      <div><Times rows={[ONE, [2, 22, 58, 76, 120, 148, 186], [14, 40, 54, 95, 112, 158, 170]]} /><p><b>Different timing</b> Several people read the same text aloud.</p></div>
    </div></>,
  },
  { job: "Compare", model: "gemini-embedding-2", does: "It turns texts and pictures into numbers. Close numbers mean close posts, even in two languages." },
  {
    job: "Check", model: "gemini-decision-2", does: "It takes two close posts and answers one question, for example “Is it the same video?” It gives a score. Under 90%, the answer is no.",
    show: <div className="pair">
      <div><Sure v={97} /><p><b>97% sure</b> We keep it.</p></div>
      <div><Sure v={71} /><p><b>71% sure</b> We drop it.</p></div>
    </div>,
  },
  { job: "Follow", model: "gemini-helium", does: "It takes the text of a group and searches for more copies on its own. It also looks for a newspaper that wrote it first." },
];

export function How({ ref, field }: { ref: Ref<HTMLDialogElement>; field: Field | null }) {
  return (
    <dialog ref={ref} className="how" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <h2 tabIndex={-1} autoFocus style={{ outline: "none" }}>How it works</h2>
      <p>We search public posts on TikTok, Instagram, YouTube and Facebook. Each flower is one post. More views make a taller flower.</p>
      <ul className="tally">
        <li><Sunflower /><span>one person</span></li>
        <li><Tulip /><span>a group</span></li>
        <li><Daisy /><span>the news</span></li>
      </ul>

      <h3>How we find groups</h3>
      <p>{PEOPLE} or more accounts must share one of these things:</p>
      <ul className="shared">{SHARED.map(({ Icon, name, how }) => <li key={name}><Icon /><div><b>{name}</b><p>{how}</p></div></li>)}</ul>

      <h3>When a group is not ordinary</h3>
      <div className="levels">
        <div>
          <b className="organised">Looks organised</b>
          <p>At least one of these:</p>
          <ul className="signs">
            <li>Half of the posts came within one hour.</li>
            <li>The same accounts also share another text.</li>
            <li>Several accounts post it again and again.</li>
            <li>Three voices or more read the same text.</li>
          </ul>
        </div>
        <div>
          <b className="warning">Warning signs</b>
          <p>It looks organised, and one of these:</p>
          <ul className="signs">
            <li>Most of the accounts are new.</li>
            <li>Strange letters hide words from search.</li>
            <li>The text calls for violence, or insults a whole group.</li>
            <li>Many accounts tell one “personal” story as their own.</li>
            <li>A post links to a website on a public list of known networks. The lists come from Meta, VIGINUM and CheckFirst.</li>
          </ul>
        </div>
      </div>

      <h3>How we use Gemini</h3>
      <p>Each job has its own model.</p>
      <ol className="steps">{STEPS.map(({ job, model, also, does, show }) => <li key={job}><div><b>{job}</b><code>{model}</code>{also && <code>{also}</code>}</div><div><p>{does}</p>{show}</div></li>)}</ol>
      <div className="rule">
        <p><b>To warn you, two models must agree. To excuse a group, one is enough.</b></p>
        <p>Gemini must also quote the exact words. If the quote is in no post, we throw it away. Fixed rules in our code decide what is a group.</p>
      </div>
      {field && field.work.checks > 0 && <p className="soft">In this search, Gemini compared {n(field.work.pairs)} pairs of posts and answered {n(field.work.checks)} questions. {field.work.unsure > 0 && `${n(field.work.unsure)} times, it leaned to yes but was not sure enough. We did not count those.`}</p>}

      <h3>What we cannot say</h3>
      <p>A group is not always bad. Unions, clubs and news pages work together too. We show what accounts did. We cannot see why, and we never say who is responsible.</p>
      <p>We see some of the public posts, not all of them. We cannot read private groups or X. Only YouTube tells us when an account was opened.</p>
      <p>We show a name only for pages and accounts with more than 100,000 followers. Everyone else gets a code. Gemini compares pictures, but never looks for who people are.</p>
      {field && <p className="soft">{field.networks.map(line).join(". ")}.{field.dropped > 0 && ` We removed ${n(field.dropped)} posts about other topics.`}</p>}
      <div className="row"><button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Close</button></div>
    </dialog>
  );
}
