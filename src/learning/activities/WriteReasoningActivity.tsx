import { useId, useState } from "react";
import type { LearningActivityProps } from "./engine";
import RichTextRenderer from "../reader/RichTextRenderer";
import { readReasoningKind, reasoningGuide, type ReasoningKind } from "./reasoning";
import "./writeReasoning.css";

/**
 * EDU-10 (docs/enterprise-edu10-written-reasoning.md) — `guided / write-reasoning / v1`: «اكتب تعليلك أولًا».
 *
 * A question that asks to justify, prove, refute or trace is answered in the learner's own words BEFORE its solution is shown: write
 * (here or in the notebook), the shape of an answer on demand, then — after the solution below was read — a list to review the work by.
 * The text is never read, judged, stored or sent: it lives in this box until the page is left, and the box says so. No mark, no
 * verdict: whether an argument is right is for the learner to compare and the teacher to decide. No timers, no network.
 */
export default function WriteReasoningActivity({ block, commands, emit }: LearningActivityProps) {
  const kind = readReasoningKind(block.config);
  if (block.type !== "guided" || !kind) return <p className="learning-automaton-empty" role="note">هذا النشاط غير متوفر حاليًا.</p>;
  return <Writer key={commands.reset} block={block} kind={kind} emit={emit} />;
}

function Writer({ block, kind, emit }: { block: Extract<LearningActivityProps["block"], { type: "guided" }>; kind: ReasoningKind; emit: LearningActivityProps["emit"] }) {
  const id = "eb-wr-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const guide = reasoningGuide(kind, block.config);
  const [text, setText] = useState("");
  const [framed, setFramed] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const tell = (name: string) => emit({ type: "interaction", activityId: block.id, name });
  const tick = (i: number) => setDone(prev => { const next = new Set(prev); if (!next.delete(i)) next.add(i); return next; });

  return (
    <div className="learning-writing">
      {block.prompt && <p className="learning-writing-prompt"><RichTextRenderer spans={block.prompt} /></p>}
      <label className="learning-writing-label" htmlFor={id + "-text"}>إجابتك بكلماتك (هنا أو في دفترك)</label>
      <textarea id={id + "-text"} className="learning-writing-text" dir="auto" rows={5} maxLength={4000} spellCheck={false} value={text}
        aria-describedby={id + "-kept"} onChange={e => setText(e.target.value)} />
      <p id={id + "-kept"} className="learning-writing-kept">هذا النص لا يُحفظ ولا يُرسل، ويختفي عند مغادرة الصفحة. اكتب الصيغة النهائية في دفترك.</p>
      <div className="learning-writing-buttons">
        <button type="button" className="learning-automaton-btn" aria-expanded={framed} aria-controls={id + "-frame"}
          onClick={() => { setFramed(!framed); if (!framed) tell("reasoning-frame"); }}>{framed ? "أخفِ شكل الإجابة" : "ما شكل الإجابة؟"}</button>
        <button type="button" className="learning-automaton-btn is-next" aria-expanded={reviewing} aria-controls={id + "-review"}
          onClick={() => { setReviewing(!reviewing); if (!reviewing) tell("reasoning-review"); }}>{reviewing ? "أخفِ المراجعة" : "رأيت الحل، أراجع إجابتي"}</button>
      </div>
      <div id={id + "-frame"} hidden={!framed}>
        <h4 className="learning-writing-heading">شكل الإجابة</h4>
        <ol className="learning-writing-frame">{guide.frame.map(line => <li key={line}>{line}</li>)}</ol>
      </div>
      <fieldset id={id + "-review"} className="learning-writing-review" hidden={!reviewing}>
        <legend className="learning-writing-heading">قارن إجابتك بالحل، وأشّر على ما فيها فعلًا</legend>
        {guide.review.map((line, i) => (
          <label key={line} className="learning-writing-point">
            <input type="checkbox" checked={done.has(i)} onChange={() => tick(i)} /><span>{line}</span>
          </label>
        ))}
        <p className="learning-writing-next" role="status">
          {done.size === guide.review.length ? "راجعت كل البنود. اعرض إجابتك على معلمك." : "ارجع إلى كل بند بلا إشارة: إذا كان ينطبق على السؤال، أكمله في دفترك."}
        </p>
        <p className="learning-writing-kept">هذه مراجعة ذاتية بلا علامة. الموقع لا يقرأ ما كتبته ولا يحكم على صحّته. ويمكن للمعلم أن يستعمل البنود نفسها عند التقييم.</p>
      </fieldset>
    </div>
  );
}
