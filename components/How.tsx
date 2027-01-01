import type { ReactNode, Ref } from "react";
import { PEOPLE } from "@/lib/detect/groups";
import type { Field } from "@/lib/types";
import { list, NAME } from "@/lib/words";
import { Daisy, OtherWords, SameSpeech, SameTags, SameText, SameVideo, Sunflower, Tulip } from "./icons";

const SHARED = [
  { Icon: SameText, name: "The same text", how: "Most of the words are the same, in the same order." },
  { Icon: SameSpeech, name: "The same speech", how: "Several people read one text aloud, each with their own voice." },
  { Icon: SameVideo, name: "The same video", how: "Someone else posted it again, even cropped or with new text on it." },
  { Icon: SameTags, name: "The same hashtags", how: "At least four rare hashtags, in the same order." },
  { Icon: OtherWords, name: "The same text, other words", how: "Someone translated it, or changed the words." },
];

/** Two videos with two titles. People say the same words in both. */
const Clip = ({ title }: { title: string }) => <div className="clip"><p><SameVideo />{title}</p><p><mark>“I was there last night with my brother…”</mark></p></div>;
const STEPS: { job: string; model: string; also?: string; does: string; show?: ReactNode }[] = [
  { job: "Prepare", model: "gemini-helium", does: "It turns your story into searches. For a protest in Paris, it searches in French and in English, with the words of people for and against." },
  {
    job: "Listen", model: "gemini-transcribe-1", also: "gemini-3.5-flash-lite for YouTube", does: "It writes down what people say in each video. So we compare the words people say, not only the titles.",
    show: <><div className="pair"><Clip title="My evening in town" /><Clip title="Please watch this" /></div><p className="soft">Two different titles, but the same words in the video.</p></>,
  },
  { job: "Compare", model: "gemini-embedding-2", does: "It turns texts and pictures into numbers. Close numbers mean close posts, even in two languages." },
  { job: "Check", model: "gemini-decision-2", does: "It takes two close posts and answers one question, for example “Is it the same video?” It gives a score. Under 90%, the answer is no." },
  { job: "Search again", model: "gemini-helium", does: "Our first search misses some posts. So Gemini searches for the text of a group again, to see how far it went. If a newspaper published this text, copying it is normal." },
];

export function How({ ref, field }: { ref: Ref<HTMLDialogElement>; field: Field | null }) {
  const missing = field?.networks.filter((c) => c.missing).map((c) => NAME[c.platform]) ?? [];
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

      <h3>What we cannot say</h3>
      <p>A group is not always bad. Unions, clubs and news pages work together too. We show what accounts did. We cannot see why, and we never say who is responsible.</p>
      {missing.length > 0 && <p>This time, we could not read {list(missing)}.</p>}
      <div className="row"><button className="btn" onClick={(e) => e.currentTarget.closest("dialog")?.close()}>Close</button></div>
    </dialog>
  );
}
