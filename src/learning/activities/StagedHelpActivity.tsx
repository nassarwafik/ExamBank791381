import { useState } from "react";
import type { LearningActivityProps } from "./engine";
import { readStagedHelp, RUBRICS, type StagedHelp } from "./stagedHelp";
import "./stagedHelp.css";

const STAGES = [
  { ask: "أعطني تلميحًا بسيطًا", title: "المرحلة 1: تلميح بسيط" },
  { ask: "ماذا يطلب السؤال؟", title: "المرحلة 2: تحليل المطلوب" },
  { ask: "كيف أحلّ؟", title: "المرحلة 3: استراتيجية الحل" },
] as const;

/**
 * EDU-11 (docs/enterprise-edu11-staged-help.md) — `guided / staged-help / v1`: help before the answer, one stage at a time (a hint, what is
 * asked, a strategy and why it works). Stages 4 and 5 — the full solution and the answer for the notebook — are NOT here: they are the
 * server's, sent after an answer, and the block says so. The suggested self-assessment is the book's, by the kind of question, never a mark.
 * Nothing is judged, stored or sent. No timers, no network.
 */
export default function StagedHelpActivity({ block, commands, emit }: LearningActivityProps) {
  const help = readStagedHelp(block);
  if (!help) return <p className="learning-automaton-empty" role="note">هذه المساعدة غير متوفرة حاليًا.</p>;
  return <Stages key={commands.reset} help={help} id={block.id} emit={emit} />;
}

function Stages({ help, id, emit }: { help: StagedHelp; id: string; emit: LearningActivityProps["emit"] }) {
  const [shown, setShown] = useState(0);
  const next = STAGES[shown];
  return (
    <div className="learning-help">
      <p>{shown === 0 ? "حاول وحدك أولًا. إذا توقّفت، فاطلب مرحلة واحدة." : "حاول من جديد قبل أن تطلب المرحلة التالية."}</p>
      <ol className="learning-help-stages" role="list" aria-live="polite">
        {help.stages.slice(0, shown).map((text, i) => (
          <li key={i}>
            <h4>{STAGES[i].title}</h4>
            <p>{text}</p>
            {i === 2 && <p><strong>لماذا تنجح؟ </strong>{help.why}</p>}
            {i === 2 && <p><strong>راجع في كتاب الشرح: </strong>{help.lesson}</p>}
            {i === 2 && help.path.length > 0 && <>
              <dl className="learning-help-path">{help.path.map(r => <div key={r.label}><dt>{r.label}</dt><dd>{r.text}</dd></div>)}</dl>
              <p>هذه الصفحات في كتاب «{help.book}»، إذا كان مفتوحًا لصفّك. راجع ما ينقصك، ثم عد إلى هذا السؤال وأجب وحدك.</p>
            </>}
          </li>
        ))}
      </ol>
      {next
        ? <button type="button" className="learning-automaton-btn" onClick={() => { setShown(shown + 1); emit({ type: "interaction", activityId: id, name: "help-stage-" + (shown + 1) }); }}>{next.ask}</button>
        : <p className="learning-help-end">انتهت المساعدة قبل الإجابة.</p>}
      <p className="learning-help-end">المرحلة 4، الحل خطوة بخطوة، والمرحلة 5، الإجابة في دفتر الامتحان: تظهران تحت السؤال بعد أن تجيب.</p>
      <details>
        <summary><span>كيف أقدّر إجابتي؟ (تقدير ذاتي من 10)</span></summary>
        <ul>{RUBRICS[help.kind].map(([what, points]) => <li key={what}>{what}: <strong>{points}</strong></li>)}</ul>
        <p>هذا اقتراح من إعداد الكتاب للمراجعة الذاتية. ليس سلّم تصحيح رسميًّا، ولا تُسجَّل أي علامة.</p>
      </details>
    </div>
  );
}
