import { useId, useMemo, useState } from "react";
import type { LearningActivityProps } from "./engine";
import { MISSING, readFigure, type Figure } from "./machineFigure";
import { buildScene } from "./automatonScene";
import { Diagram } from "./automatonDiagram";
import "./automatonDesign.css";
import "./machineFigure.css";

// EDU-12 (docs/enterprise-edu12-exam-figures.md) — `interactive-diagram / machine-figure / v1`: a machine drawing of an exam, drawn again as data: large, in
// Arabic, with zoom, a state's arrows lit on demand, and every arrow in words. It may be INCOMPLETE, as the exam prints it (an arrow without
// writing, no accepting state marked): it is a drawing, never run, and it says what is missing instead of guessing it.

/** «ادفع a,⏊/S»: the Arabic word, then the symbols left to right. */
function Words({ label }: { label: string }) {
  const at = /[\u0600-\u06ff]/.test(label) ? label.lastIndexOf(" ") + 1 : 0;
  return label === MISSING ? <>لا كتابة في الأصل</> : <>{label.slice(0, at)}<bdi dir="ltr" className="learning-autodesign-mono">{label.slice(at)}</bdi></>;
}
const Q = ({ q }: { q: string }) => <bdi dir="ltr">{q}</bdi>;
const ZOOMS = [1, 1.5, 2];

export default function MachineFigureActivity({ block, commands, emit }: LearningActivityProps) {
  const figure = useMemo(() => readFigure(block.config), [block.config]);
  return figure ? <FigureView key={commands.reset} figure={figure} onPick={state => emit({ type: "interaction", activityId: block.id, name: "figure-state", detail: { state } })} />
    : <p className="learning-automaton-empty" role="note">هذا الرسم التفاعلي غير متوفر حاليًا.</p>;
}

function FigureView({ figure: { machine, edges, layout, bends, acceptKnown }, onPick }: { figure: Figure; onPick: (state: string) => void }) {
  const ids = useId();
  const [state, setState] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0);
  const scene = useMemo(() => buildScene(machine, layout, bends, edges), [machine, layout, bends, edges]);
  const missing = edges.some(e => e.labels[0] === MISSING);
  const out = edges.filter(e => state === null || e.from === state);
  return (
    <div className="learning-figure" data-testid="machine-figure">
      <div className="learning-automaton-examples" role="group" aria-label="اختر حالة لترى أسهمها">
        <span className="learning-automaton-label-text">أسهم الحالة:</span>
        {machine.states.map(q => (
          <button key={q} type="button" dir="ltr" className={"learning-automaton-chip" + (q === state ? " is-on" : "")} aria-pressed={q === state}
            onClick={() => { setState(q === state ? null : q); onPick(q); }}>{q}</button>
        ))}
      </div>
      <Diagram machine={machine} scene={scene} ids={ids} live={false} zoom={ZOOMS[zoom]} step={{ active: state ? [state] : [], used: state ? out.map(e => e.key) : [] }}
        note={acceptKnown ? undefined : "رسم الامتحان لا يبيّن حالات القبول"} />
      <div className="learning-automaton-examples">
        <button type="button" className="learning-automaton-btn" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>تكبير</button>
        <button type="button" className="learning-automaton-btn" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>تصغير</button>
      </div>
      <p className="learning-autodesign-help">
        البداية: <Q q={machine.start} />. {acceptKnown ? <>القبول: {machine.accept.map((q, i) => <span key={q}>{i ? "، " : ""}<Q q={q} /></span>)}.</> : "رسم الامتحان لا يبيّن حالات القبول."}
        {missing && " علامة ؟ على سهم: لا كتابة عليه في الأصل."}
      </p>
      <details open={state !== null}>
        <summary><span>{state ? <>الأسهم الخارجة من <Q q={state} /></> : "كل الأسهم بالكلمات (" + edges.length + ")"}</span></summary>
        {out.length ? (
          <ul aria-live="polite">
            {out.map(e => <li key={e.key}>من <Q q={e.from} /> إلى <Q q={e.to} />: {e.labels.map((l, i) => <span key={l}>{i ? "، " : ""}<Words label={l} /></span>)}</li>)}
          </ul>
        ) : <p aria-live="polite">لا سهم يخرج من هذه الحالة في الرسم.</p>}
      </details>
    </div>
  );
}
