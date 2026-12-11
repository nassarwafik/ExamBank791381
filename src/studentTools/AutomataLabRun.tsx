import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { LIMITS, runAutomaton, splitWord, type Machine, type RunResult, type RunStep } from "../learning/activities/automaton";

/**
 * AUTO-S2 (docs/enterprise-automata-lab-a4.md §28) — a word run step by step ON the studio's drawing editor: the word's field and the
 * steps' controls above the drawing, the current state(s) and the arrow just used lit on the drawing being edited (the lab passes the
 * step to AutomataLabCanvas), the stack beside it, the tape under the controls. The same engine and the same Arabic sentences as the
 * book's player (runAutomaton); the run belongs to the machine it ran on — the lab ends it on any edit of the machine.
 * No timers, no network, no persistence.
 */
export type LabRun = { word: string; at: number };
export type LabPlay = { result: RunResult; step: RunStep; at: number; total: number; last: boolean; symbols: string[] };

/** The run of `run.word` on the machine, at its step; null when the word is not the machine's (a symbol outside its alphabet). */
export function playOf(machine: Machine, run: LabRun): LabPlay | null {
  const split = splitWord(machine, run.word);
  if (!split.ok) return null;
  const result = runAutomaton(machine, split.symbols);
  const total = result.steps.length, at = Math.max(0, Math.min(total - 1, run.at));
  return { result, step: result.steps[at], at, total, last: at >= total - 1, symbols: split.symbols };
}

const VERDICT_TEXT = { accept: "الكلمة مقبولة", reject: "الكلمة مرفوضة", stuck: "الكلمة مرفوضة", nohalt: "الآلة لم تتوقف" } as const;
const shown = (w: string) => (w === "" ? "ε" : w);

export default function AutomataLabRun({ ids, machine: m, play, word, onRun, extra }: {
  ids: string; machine: Machine;
  /** The run being shown (null: none yet, or the machine changed since). */
  play: LabPlay | null; word: string;
  /** A new run (a word of the machine's alphabet), a step of the one shown, or null to end it. */
  onRun: (run: LabRun | null) => void;
  /** Placed at the end of the word's row (the lab's «حفظ صورة»). */
  extra?: ReactNode;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const type = (next: string) => { setDraft(next); setError(""); };
  const start = (w: string) => {
    if ([...w].length > LIMITS.word) { setError("الكلمة طويلة: " + LIMITS.word + " رمزًا على الأكثر."); return; }
    const split = splitWord(m, w);
    if (!split.ok) { setError("الرمز " + split.bad + " ليس من الأبجدية {" + m.alphabet.join(", ") + "}."); return; }
    setDraft(w); setError("");
    onRun({ word: w, at: 0 });
  };
  const submit = (e: FormEvent) => { e.preventDefault(); start(draft.replace(/\s+/g, "")); };
  // AUTO-S4 — Enter in the word's field: runs the word; while that same word is running, Enter is «الخطوة التالية» (Shift+Enter: the
  // one before) — the whole run from the keyboard, the caret never leaving the field. At the last step Enter starts again.
  const wordKeys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter" || !play || draft.replace(/\s+/g, "") !== word) return;
    if (e.shiftKey) { e.preventDefault(); go(play.at - 1); }
    else if (!play.last) { e.preventDefault(); go(play.at + 1); }
  };
  const go = (n: number) => { if (play) onRun({ word, at: Math.max(0, Math.min(play.total - 1, n)) }); };
  const step = play?.step;
  return (
    <div className="alab-run" data-testid="alab-run">
      <form className="alab-run-form" onSubmit={submit}>
        <label className="stt-label" htmlFor={ids + "-run-word"}>جرّب كلمة</label>
        <input id={ids + "-run-word"} className="stt-input alab-run-word" type="text" dir="ltr" value={draft} maxLength={LIMITS.word * 2} autoComplete="off" autoCapitalize="off" spellCheck={false}
          placeholder="ε" onChange={e => type(e.target.value)} onKeyDown={wordKeys} title="Enter: شغّل، ثم Enter للخطوة التالية و Shift+Enter للسابقة" aria-invalid={error ? true : undefined} aria-describedby={error ? ids + "-run-err" : undefined} />
        <div className="learning-automaton-keys" role="group" aria-label="رموز الأبجدية">
          {m.alphabet.map(s => <button key={s} type="button" className="learning-automaton-key" dir="ltr" aria-label={"أضف " + s} onClick={() => type(draft + s)}>{s}</button>)}
          <button type="button" className="learning-automaton-key" aria-label="احذف آخر رمز" onClick={() => type([...draft].slice(0, -1).join(""))}>⌫</button>
        </div>
        {/* AUTO-S5: on a narrow stage the row stays one row — a label's tail leaves the screen, never its name */}
        <button type="submit" className="stt-btn is-primary alab-run-go" aria-label="شغّل خطوة خطوة" title="شغّل خطوة خطوة"><span aria-hidden="true">▶</span> شغّل<span className="alab-more"> خطوة خطوة</span></button>
        {play && <button type="button" className="stt-btn" onClick={() => onRun(null)} aria-label="إنهاء التشغيل" title="إنهاء التشغيل" data-testid="alab-run-end">إنهاء<span className="alab-more"> التشغيل</span></button>}
        {extra}
      </form>
      {error && <p id={ids + "-run-err"} className="stt-error" role="alert">{error}</p>}
      {play && step && (
        <div className="alab-run-now" data-testid="alab-run-now">
          <div className="learning-automaton-controls">
            <button type="button" className="learning-automaton-btn" onClick={() => go(0)} disabled={play.at === 0}>البداية</button>
            <button type="button" className="learning-automaton-btn" onClick={() => go(play.at - 1)} disabled={play.at === 0}>الخطوة السابقة</button>
            <button type="button" className="learning-automaton-btn is-next" onClick={() => go(play.at + 1)} disabled={play.last}>الخطوة التالية</button>
            <button type="button" className="learning-automaton-btn" onClick={() => go(play.total - 1)} disabled={play.last}>النهاية</button>
            <span className="learning-automaton-counter">الخطوة <span dir="ltr">{play.at + 1} / {play.total}</span></span>
            {m.kind !== "TM" && (
              <span className="learning-automaton-word" aria-label={"الكلمة " + shown(word) + "، قُرئ منها " + step.read + " من " + play.symbols.length}>
                <span className="learning-automaton-label-text">الكلمة:</span>
                {play.symbols.length === 0 ? <span className="learning-automaton-sym is-empty" dir="ltr">ε</span> : (
                  <span className="learning-automaton-cells" dir="ltr" aria-hidden="true">
                    {play.symbols.map((s, i) => <span key={i} className={"learning-automaton-sym" + (i < step.read ? " is-read" : "") + (i === step.read - 1 && step.used.length ? " is-now" : "")}>{s}</span>)}
                  </span>
                )}
              </span>
            )}
          </div>
          {step.tape && (
            <section className="learning-automaton-tape" aria-label={"الشريط: " + step.tape.cells.join(" ") + "، الرأس على الخانة " + (step.tape.head + 1)}>
              <h4 className="learning-automaton-heading">الشريط</h4>
              <div className="learning-automaton-tapecells" dir="ltr" aria-hidden="true">
                {step.tape.cells.map((c, i) => <span key={i} className={"learning-automaton-tapecell" + (i === step.tape!.head ? " is-head" : "")}>{c}</span>)}
              </div>
            </section>
          )}
          <p className="learning-automaton-note" role="status" aria-live="polite">{step.note}</p>
          {play.last && <p className={"learning-automaton-verdict " + (play.result.verdict === "accept" ? "is-accept" : "is-reject")}>{play.result.verdict === "accept" ? "✓ " : "✗ "}{VERDICT_TEXT[play.result.verdict]}</p>}
        </div>
      )}
    </div>
  );
}

/** The push-down automaton's stack at the step, from its top: beside the drawing. */
export function LabRunStack({ step }: { step: RunStep }) {
  if (!step.stack) return null;
  return (
    <section className="learning-automaton-stack alab-run-stack" aria-label={"المكدّس من القمة: " + [...step.stack].reverse().join("، ")}>
      <h4 className="learning-automaton-heading">المكدّس</h4>
      <ol className="learning-automaton-stackcells" dir="ltr" aria-hidden="true">
        {[...step.stack].reverse().slice(0, LIMITS.stackShown).map((s, i) => (
          <li key={step.stack!.length - i} className={"learning-automaton-stackcell" + (i === 0 ? " is-top" : "")}>{s}{i === 0 && <span className="learning-automaton-toptag">القمة</span>}</li>
        ))}
      </ol>
    </section>
  );
}
