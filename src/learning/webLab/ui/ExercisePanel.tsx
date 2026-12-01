import { useState, type ReactNode } from "react";
import { IconCheck } from "../../../icons";

/**
 * WL — what every editor exercise shows around the editor: the goals with a tick each (ticked AS the learner types), the hints
 * (opened one by one, on request), the solution (never in the page before «أظهر الحل» is pressed) and «أحسنت» when every goal holds.
 * Practice only: nothing here is stored, sent or marked.
 */
type Props = {
  goals: { label: string }[]; met: boolean[]; hints: string[];
  /** The solution, drawn by the editor that owns it (code in its own language). Absent → no «أظهر الحل». */
  solution?: ReactNode;
  /** How a hint is drawn (default: as plain text). The Regex simulator isolates the code pieces of its hints left-to-right. */
  hintText?: (hint: string) => ReactNode;
  onEvent: (name: string, detail?: Record<string, unknown>) => void;
};

export default function ExercisePanel({ goals, met, hints, solution, hintText, onEvent }: Props) {
  const [hintsOpen, setHintsOpen] = useState(0);
  const [solved, setSolved] = useState(false);
  const count = met.filter(Boolean).length;
  const done = goals.length > 0 && count === goals.length;
  if (!goals.length && !hints.length && !solution) return null;
  return (
    <div className="weblab-exercise">
      {goals.length > 0 && (
        <>
          <p className="weblab-exercise-title">المطلوب <span className="weblab-exercise-count">({count} من {goals.length})</span></p>
          <ul className="weblab-goals">
            {goals.map((g, i) => (
              <li key={i} className="weblab-goal" data-met={met[i] ? "true" : "false"}>
                <span className="weblab-goal-mark" aria-hidden="true">{met[i] ? <IconCheck size={13} /> : ""}</span>
                <span>{g.label}<span className="weblab-sr">{met[i] ? " — تحقّق" : " — لم يتحقّق بعد"}</span></span>
              </li>
            ))}
          </ul>
          <p className="weblab-done" role="status" aria-live="polite">{done ? "أحسنت! أنجزت المهمة كلها." : ""}</p>
        </>
      )}
      {(hints.length > 0 || solution) && (
        <div className="weblab-help">
          {hintsOpen < hints.length && (
            <button type="button" className="weblab-btn" onClick={() => { setHintsOpen(hintsOpen + 1); onEvent("weblab-hint", { n: hintsOpen + 1 }); }}>
              {hintsOpen === 0 ? "تلميح" : "تلميح آخر"}
            </button>
          )}
          {solution && !solved && <button type="button" className="weblab-btn is-quiet" onClick={() => { setSolved(true); onEvent("weblab-solution"); }}>أظهر الحل</button>}
        </div>
      )}
      {hints.slice(0, hintsOpen).map((h, i) => <p key={i} className="weblab-hint" role="note">{hintText ? hintText(h) : h}</p>)}
      {solved && solution && <div className="weblab-solution"><p className="weblab-solution-title">حلّ ممكن</p>{solution}</div>}
    </div>
  );
}
