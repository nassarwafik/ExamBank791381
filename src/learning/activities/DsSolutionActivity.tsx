import { useMemo, useState } from "react";
import Dialog from "../../ui/Dialog";
import { codeLine } from "./codeLine";
import type { LearningActivityProps } from "./engine";
import { readDsSolution } from "./ds";
import { Marked, Spans } from "./DsDraw";
import DsTracePlayer from "./DsTracePlayer";
import Panels from "./DsPanels";
import TraceToEditor from "./TraceToEditor";
import { placeOf } from "../../studentTools/csharpEditorHandoff";

/**
 * DS-A3 (docs/enterprise-data-structures-course.md) — `guided / ds-solution / v1`: the solution of a homework question.
 *
 * The page shows one button, «الحل». Pressing it opens a WINDOW (the shared modal Dialog: labelled, focus-trapped, Escape and
 * backdrop close, focus back to the button) with the solution: the answer, the reasoning step by step, the solution's code,
 * what a correct solution must contain, and — when the author recorded one — the trace of the solution to step through.
 * Nothing is shown before the learner asks, so the question can be attempted first. Data only: the steps and the answer are the
 * guided block's own safe spans; code, checklist and trace are read by a strict reader (ds.ts). No timers, no network, no
 * persistence; closing the window forgets its trace position.
 */
export default function DsSolutionActivity({ block, emit, pageId }: LearningActivityProps) {
  const cfg = useMemo(() => readDsSolution(block.config), [block.config]);
  const [opened, setOpened] = useState(0);        // 0 = closed; each opening gets a new number, so the trace restarts
  const [count, setCount] = useState(0);
  const [hinted, setHinted] = useState(0);        // DS2: how many hints the learner asked for
  if (block.type !== "guided" || !cfg) return <p className="learning-trace-empty" role="note">هذا الحل غير متوفر حاليًا.</p>;

  const open = () => { setCount(count + 1); setOpened(count + 1); emit({ type: "interaction", activityId: block.id, name: "solution-open" }); };
  const hints = cfg.hints ?? [];
  const toEditor = () => { setOpened(0); emit({ type: "interaction", activityId: block.id, name: "open-editor" }); };
  return (
    <div className="learning-ds learning-ds-solution">
      <p className="learning-ds-solution-hint">حاول أولًا، ثم قارن حلّك.</p>
      {hints.length > 0 && (
        <div className="learning-ds-hints">
          <ol className="learning-ds-solution-steps" aria-live="polite" aria-label="التلميحات">{hints.slice(0, hinted).map((t, i) => <li key={i}><Marked text={t} /></li>)}</ol>
          {hinted < hints.length && (
            <button type="button" className="learning-trace-btn" onClick={() => { setHinted(hinted + 1); emit({ type: "interaction", activityId: block.id, name: "solution-hint-" + (hinted + 1) }); }}>
              {hinted === 0 ? "أعطني تلميحًا" : "تلميح آخر"} <bdi dir="ltr">({hinted + 1}/{hints.length})</bdi>
            </button>
          )}
        </div>
      )}
      <button type="button" className="learning-trace-btn is-next learning-ds-solution-btn" aria-haspopup="dialog" onClick={open}>الحل</button>
      <Dialog open={opened > 0} title={block.title} onClose={() => setOpened(0)} size="lg" className="learning-ds-solution-dialog">
        <div className="learning-ds-solution-body">
          {block.result && <p className="learning-ds-solution-answer"><span className="learning-trace-label">الجواب:</span> <Spans spans={block.result} /></p>}
          <section aria-label="شرح الحل">
            <h4 className="learning-trace-heading">شرح الحل</h4>
            <ol className="learning-ds-solution-steps">
              {block.steps.map(s => <li key={s.id}><Spans spans={s.text} /></li>)}
            </ol>
          </section>
          {cfg.code && (
            <section aria-label="كود الحل">
              <h4 className="learning-trace-heading">كود الحل</h4>
              <Listing code={cfg.code} label="كود الحل" />
              {cfg.runs && <TraceToEditor source={cfg.code} place={placeOf(pageId, block.id)} note="نسخة من البرنامج كاملًا: شغّله وغيّر معطياته." onOpen={toEditor} />}
            </section>
          )}
          {cfg.after && (
            <section aria-label="المبنى بعد التنفيذ">
              <h4 className="learning-trace-heading">المبنى بعد التنفيذ</h4>
              <Panels panels={cfg.after} />
            </section>
          )}
          {cfg.efficiency && (
            <section aria-label="النجاعة"><h4 className="learning-trace-heading">النجاعة</h4><p className="learning-ds-info"><Marked text={cfg.efficiency} /></p></section>
          )}
          {cfg.tests && (
            <section aria-label="حالات اختبار">
              <h4 className="learning-trace-heading">حالات اختبار</h4>
              <div className="learning-ds-canvas" tabIndex={0} role="group" aria-label="جدول حالات الاختبار">
                <table className="learning-ds-tests" dir="rtl">
                  <thead><tr><th scope="col">المعطى</th><th scope="col">النتيجة</th></tr></thead>
                  <tbody>{cfg.tests.map((t, i) => <tr key={i}><td><Marked text={t.given} /></td><td><Marked text={t.result} /></td></tr>)}</tbody>
                </table>
              </div>
            </section>
          )}
          {cfg.mistakes && (
            <section aria-label="أخطاء شائعة">
              <h4 className="learning-trace-heading">أخطاء شائعة</h4>
              <ul className="learning-ds-solution-checklist">{cfg.mistakes.map((t, i) => <li key={i}><Marked text={t} /></li>)}</ul>
            </section>
          )}
          {cfg.alternative && (
            <section aria-label="حل آخر">
              <h4 className="learning-trace-heading">حل آخر</h4>
              <p className="learning-ds-info"><Marked text={cfg.alternative.why} /></p>
              {cfg.alternative.code && <Listing code={cfg.alternative.code} label="كود الحل الآخر" />}
            </section>
          )}
          {cfg.checklist.length > 0 && (
            <section aria-label="ما يُفحص في الحل">
              <h4 className="learning-trace-heading">ما يُفحص في الحل</h4>
              <ul className="learning-ds-solution-checklist">{cfg.checklist.map((t, i) => <li key={i}><Marked text={t} /></li>)}</ul>
            </section>
          )}
          {cfg.trace && (
            <section aria-label="تتبّع الحل">
              <h4 className="learning-trace-heading">تتبّع الحل خطوة بخطوة</h4>
              {/* CS-B2: the solution's whole program opens in the tool bar's C# editor; this window closes, so the editor is in reach */}
              <DsTracePlayer cfg={cfg.trace} epoch={opened}
                after={trace => <TraceToEditor source={trace.program} stdin={trace.stdin} place={cfg.runs ? undefined : placeOf(pageId, block.id)} onOpen={toEditor} />} />
            </section>
          )}
          {block.explanation && <p className="learning-ds-solution-note">{block.explanation}</p>}
        </div>
      </Dialog>
    </div>
  );
}

/** A C# listing with its line numbers. */
function Listing({ code, label }: { code: string; label: string }) {
  return (
    <ol className="learning-trace-code" dir="ltr" tabIndex={0} aria-label={label}>
      {code.split("\n").map((l, i) => (
        <li key={i} className="learning-trace-line"><span className="learning-trace-lineno" aria-hidden="true">{i + 1}</span><code className="learning-trace-linecode">{codeLine(l)}</code></li>
      ))}
    </ol>
  );
}
