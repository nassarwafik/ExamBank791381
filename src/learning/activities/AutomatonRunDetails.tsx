import { useEffect, useMemo, useState } from "react";
import { LIMITS, type Machine, type RunResult } from "./automaton";
import { nfaPaths, PATHS_SHOWN, provenEndless, runHistory, type NfaPath } from "./automatonHistory";

/** What the player tells its parent about the run on the screen, and how to move it (AutomatonPlayer's `controls` / `details`). */
export type PlayerView = { machine: Machine; symbols: readonly string[]; run: RunResult; at: number; go: (step: number) => void };

const SPEEDS = [{ name: "بطيء", ms: 2400 }, { name: "عادي", ms: 1200 }, { name: "سريع", ms: 500 }] as const;

/**
 * EDU-06 — the run plays by itself: only when the learner asks, with a pause and three speeds; it stops at the end, at any step of the
 * learner's own and at a new word. With reduced motion there is no such button: the manual steps are always there.
 */
export function AutoRun({ view, reducedMotion }: { view: PlayerView; reducedMotion?: boolean }) {
  const { run, at, go } = view;
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState<{ run: RunResult; at: number } | null>(null);
  const live = playing !== null && playing.run === run && playing.at === at && at < run.steps.length - 1;
  if (playing && !live) setPlaying(null);   // the learner moved, or a new word: a later return to that step does not start it again
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => { setPlaying({ run, at: at + 1 }); go(at + 1); }, SPEEDS[speed].ms);
    return () => clearTimeout(t);
  });
  if (reducedMotion) return null;
  const last = at >= run.steps.length - 1;
  return (
    <div className="learning-automaton-auto">
      <button type="button" className="learning-automaton-btn" onClick={() => {
        if (live) { setPlaying(null); return; }
        const from = last ? 0 : at;
        if (last) go(0);
        setPlaying({ run, at: from });
      }} disabled={run.steps.length < 2}>{live ? "إيقاف مؤقت" : "تشغيل تلقائي"}</button>
      <label className="learning-automaton-speed">
        <span>السرعة</span>
        <select value={speed} onChange={e => setSpeed(Number(e.target.value))}>{SPEEDS.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}</select>
      </label>
    </div>
  );
}

/** A long run (a Turing machine may take a thousand steps) shows the rows around the current step. */
const ROWS = 50;
const END_TEXT = { accept: "✓ مسار مقبول", reject: "✗ انتهت الكلمة في حالة ليست حالة قبول", stuck: "✗ توقّف قبل نهاية الكلمة" } as const;
const pathText = (p: NfaPath) => p.states.map((s, i) => (i ? " —" + p.read[i - 1] + "→ " : "") + s).join("");

/** The whole record of the run (a row opens its step), the paths of an NFA, the meaning of the current state, and a proven endless run. */
export function RunDetails({ view, meanings: said }: { view: PlayerView; meanings?: unknown }) {
  const { machine: m, symbols, run, at, go } = view;
  const rows = useMemo(() => runHistory(m, symbols, run), [m, symbols, run]), step = run.steps[at];
  const first = Math.max(0, Math.min(at - ROWS / 2, rows.length - ROWS));
  const meanings = step.active.flatMap(s => { const t = m.stateLabels[s] ?? (said as Record<string, unknown> | undefined)?.[s]; return typeof t === "string" && t ? [[s, t] as const] : []; });
  const endless = run.verdict === "nohalt" && m.kind === "TM" && at === run.steps.length - 1 ? provenEndless(m, symbols, LIMITS.tmSteps) : null;
  const nfa = m.kind === "NFA" ? nfaPaths(m, symbols) : null;
  const good = nfa?.paths.filter(p => p.end === "accept").length ?? 0;
  return (
    <>
      {meanings.length > 0 && <p className="learning-automaton-meaning">{meanings.map(([s, t]) => <span key={s}>معنى <bdi dir="ltr">{s}</bdi>: {t} </span>)}</p>}
      {endless && (
        <p className="learning-automaton-note">
          {endless.why === "repeat"
            ? <>هذه الآلة لا تتوقّف أبدًا على هذه الكلمة: الخطوة <bdi dir="ltr">{endless.again + 1}</bdi> مطابقة للخطوة <bdi dir="ltr">{endless.first + 1}</bdi> (الحالة نفسها، والشريط نفسه، ومكان الرأس نفسه)، فتتكرّر الخطوات نفسها دائمًا.</>
            : <>هذه الآلة لا تتوقّف أبدًا على هذه الكلمة: هي في <bdi dir="ltr">{endless.state}</bdi> على الجزء الفارغ من الشريط، وتتحرّك {endless.move === "R" ? "يمينًا" : "يسارًا"} دائمًا من غير أن تغيّر شيئًا.</>}
        </p>
      )}
      {nfa && (
        <details className="learning-automaton-record">
          <summary>المسارات الممكنة ({nfa.more ? "أكثر من " + nfa.paths.length : nfa.paths.length})</summary>
          <p>{good > 0 ? "الكلمة مقبولة لأنّ مسارًا واحدًا مقبولًا يكفي." : "الكلمة مرفوضة لأنّه لا يوجد أي مسار مقبول."}{(nfa.more || nfa.paths.length > PATHS_SHOWN) && " نعرض أوّل " + PATHS_SHOWN + " مسارًا."}</p>
          <ul className="learning-automaton-paths">
            {nfa.paths.slice(0, PATHS_SHOWN).map((p, i) => <li key={i} className={p.end === "accept" ? "is-accept" : undefined}><bdi dir="ltr">{pathText(p)}</bdi><span>{END_TEXT[p.end]}</span></li>)}
          </ul>
        </details>
      )}
      <details className="learning-automaton-record">
        <summary>سجلّ التنفيذ ({rows.length})</summary>
        {rows.length > ROWS && <p>نعرض {ROWS} خطوة حول الخطوة الحالية.</p>}
        <div className="learning-automaton-tablewrap is-history" tabIndex={0} role="group" aria-label="سجلّ التنفيذ">
          <table>
            <thead><tr><th scope="col">الخطوة</th><th scope="col">الحركة</th><th scope="col">{m.kind === "NFA" ? "الحالات الممكنة" : "الحالة"}</th>{m.kind !== "TM" && <th scope="col">بقي من الكلمة</th>}{m.kind === "PDA" && <th scope="col">المكدّس من القمة</th>}{m.kind === "TM" && <th scope="col">الشريط، والرأس بين قوسين</th>}</tr></thead>
            <tbody>
              {rows.slice(first, first + ROWS).map((r, k) => ({ r, i: first + k })).map(({ r, i }) => (
                <tr key={i} className={i === at ? "is-now" : undefined} aria-current={i === at ? "step" : undefined}>
                  <td><button type="button" className="learning-automaton-key" aria-label={"اذهب إلى الخطوة " + (i + 1)} onClick={() => go(i)}>{i + 1}</button></td>
                  <td dir={m.kind === "PDA" ? "rtl" : "ltr"}>{r.move}</td><td dir="ltr">{r.states}</td>
                  {r.rest !== undefined && <td dir="ltr">{r.rest}</td>}{r.stack !== undefined && <td dir="ltr">{r.stack}</td>}{r.tape !== undefined && <td dir="ltr" className="is-tape">{r.tape}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
