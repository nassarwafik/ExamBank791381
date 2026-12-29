import { useEffect, useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import type { LearningActivityProps } from "./engine";
import { readTraceConfig, type Val } from "./csharpTrace";
import { editorProgram, placeOf } from "../../studentTools/csharpEditorHandoff";
import TraceToEditor from "./TraceToEditor";
import { askFor, isRight, SPEEDS, type Ask } from "./tracePredict";

/**
 * 899371 P6 (docs/enterprise-899371-learning-plan.md §19) — `simulation / csharp-trace / v1`: a C# program STEP BY STEP.
 *
 * One step shows what the program looked like right after a line ran:
 *   • the program with that line marked (left to right, numbered like the book's code panel);
 *   • the MEMORY: one box per variable in each call-stack frame (the running method on top), a value that just changed marked;
 *     an array as numbered cells, a two-dimensional array as a grid, a string as its letters with their indexes, a reference as
 *     an arrow to its object;
 *   • the expressions this step evaluated («b > max» → True), the objects with their fields, and everything printed so far;
 *   • one short sentence saying what happened.
 * Every step is DATA recorded by running the very program shown (scripts/trace-899371.mjs); nothing here interprets C#. No network, no
 * persistence: «السابق» / «التالي» move one step; the shell's reset returns to the first step.
 *
 * CS2 (docs/enterprise-cs2-visuals-899371.md) — two choices of the learner, both off at first: «تشغيل تلقائي» walks forward by itself at one of
 * three speeds until it is paused, moved by hand or at the end (no such button under reduced motion); «توقّع قبل التنفيذ» asks, before a
 * step is shown, for the value it gives (tracePredict.ts), then shows the step and says whether the prediction was right. Never a mark.
 * An unreadable config shows a short note instead of guessing.
 *
 * CS-B1 (docs/enterprise-csharp-simulator-to-editor-csb.md; owner request 2026-12-11) — «افتح في محرر C#» under the simulator, where the
 * page's tool bar holds a C# editor that runs (a course book; never an exam): a COPY of the traced program opens there as a program
 * the editor can run, with the input the trace was recorded with — to run it, change it, watch it — and this simulator stays as it is.
 * The hand-over carries text only (TraceToEditor.tsx, csharpEditorHandoff.ts: no editor code).
 */
const same = (a: Val | undefined, b: Val | undefined) => JSON.stringify(a) === JSON.stringify(b);
const cell = (v: Val): string => (v.t === "v" ? v.s : v.t === "str" ? "\"" + v.s + "\"" : v.t === "char" ? "'" + v.s + "'" : v.t === "null" ? "null" : v.t === "ref" ? "→ #" + v.id : "…");

/** One value as boxes. `label` names it for assistive technology (the visible name sits beside it). */
function Value({ v, label }: { v: Val; label: string }): ReactNode {
  if (v.t === "arr") {
    return (
      <span className="learning-trace-cells" role="group" aria-label={label + ": " + v.items.map(cell).join("، ")}>
        {v.items.map((it, i) => (
          <span key={i} className="learning-trace-cellbox" aria-hidden="true"><span className="learning-trace-cell">{cell(it)}</span><span className="learning-trace-idx">{i}</span></span>
        ))}
      </span>
    );
  }
  if (v.t === "mat") {
    return (
      <table className="learning-trace-matrix" aria-label={label}>
        <thead><tr><td /> {v.rows[0]?.map((_, j) => <th key={j} scope="col">{j}</th>)}</tr></thead>
        <tbody>{v.rows.map((r, i) => <tr key={i}><th scope="row">{i}</th>{r.map((x, j) => <td key={j}>{x}</td>)}</tr>)}</tbody>
      </table>
    );
  }
  if (v.t === "str" && v.s.length > 0 && v.s.length <= 16) {
    return (
      <span className="learning-trace-cells is-text" role="group" aria-label={label + ": \"" + v.s + "\""}>
        {[...v.s].map((ch, i) => (
          <span key={i} className="learning-trace-cellbox" aria-hidden="true"><span className="learning-trace-cell">{ch === " " ? "␣" : ch}</span><span className="learning-trace-idx">{i}</span></span>
        ))}
      </span>
    );
  }
  return <span className={"learning-trace-box" + (v.t === "ref" ? " is-ref" : "")}>{cell(v)}</span>;
}

type Said = { ask: Ask; said: string; right: boolean };
/** The question before a hidden step: the line that runs next, then a value to type or a choice of two. */
function Predict({ ask, code, onAnswer, onSkip }: { ask: Ask; code: string; onAnswer: (said: string) => void; onSkip: () => void }) {
  const [said, setSaid] = useState("");
  const id = useId();
  const submit = (e: FormEvent) => { e.preventDefault(); if (said.trim()) onAnswer(said); };
  return (
    <form className="learning-trace-predict" onSubmit={submit}>
      <p className="learning-trace-predict-line">السطر التالي (<span dir="ltr">{ask.line}</span>): <code dir="ltr">{code.trim()}</code></p>
      {ask.kind === "truth" ? (
        <div className="learning-trace-predict-row" role="group" aria-labelledby={id}>
          <span id={id}>ما نتيجة <code dir="ltr">{ask.expr}</code> ؟</span>
          {["True", "False"].map(v => <button key={v} type="button" className="learning-trace-btn" dir="ltr" onClick={() => onAnswer(v)}>{v}</button>)}
          <button type="button" className="learning-trace-btn" onClick={onSkip}>أظهر الخطوة</button>
        </div>
      ) : (
        <div className="learning-trace-predict-row">
          <label htmlFor={id}>{ask.kind === "value" ? <>كم تصبح قيمة <code dir="ltr">{ask.name}</code> ؟</> : "ماذا يُطبع الآن؟"}</label>
          <input id={id} className="learning-trace-predict-input" dir="ltr" autoComplete="off" spellCheck={false} value={said} onChange={e => setSaid(e.target.value)} />
          <button type="submit" className="learning-trace-btn is-next" disabled={!said.trim()}>تحقّق</button>
          <button type="button" className="learning-trace-btn" onClick={onSkip}>أظهر الخطوة</button>
        </div>
      )}
    </form>
  );
}

const START = { at: 0, playing: false, asking: null as Ask | null, said: null as Said | null, right: 0, asked: 0 };
export default function CSharpTraceActivity({ block, commands, emit, pageId, reducedMotion }: LearningActivityProps) {
  const cfg = useMemo(() => readTraceConfig(block.config), [block.config]);
  const [state, setState] = useState({ ...START, epoch: 0 });
  const live = state.epoch === commands.reset ? state : { ...START, epoch: commands.reset };
  const { at } = live;
  const [predict, setPredict] = useState(false);
  const [speed, setSpeed] = useState(1);
  const steps = cfg?.steps.length ?? 0;
  // «تشغيل تلقائي»: one step per tick, stopped at the last one; any step of the learner's own ends it
  useEffect(() => {
    if (!live.playing || at >= steps - 1) return;
    const t = window.setTimeout(() => setState({ ...live, at: at + 1, playing: at + 1 < steps - 1 }), SPEEDS[speed].ms);
    return () => window.clearTimeout(t);
  });

  if (!cfg) return <p className="learning-trace-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;

  const total = cfg.steps.length;
  const step = cfg.steps[Math.min(at, total - 1)];
  const prev = at > 0 ? cfg.steps[at - 1] : undefined;
  const go = (n: number) => {
    const next = Math.max(0, Math.min(total - 1, n));
    setState({ ...live, at: next, playing: false, asking: null, said: null });
    emit({ type: "interaction", activityId: block.id, name: "trace-step", detail: { step: next + 1, of: total } });
  };
  const forward = () => {
    const ask = predict && at < total - 1 ? askFor(cfg, step, cfg.steps[at + 1]) : null;
    if (ask) setState({ ...live, playing: false, asking: ask, said: null }); else go(at + 1);
  };
  const answer = (said: string) => {
    if (!live.asking) return;
    const right = isRight(live.asking, said);
    setState({ ...live, at: at + 1, asking: null, said: { ask: live.asking, said: said.trim(), right }, right: live.right + (right ? 1 : 0), asked: live.asked + 1 });
    emit({ type: "interaction", activityId: block.id, name: "trace-predict", detail: { step: at + 2, of: total } });
  };
  const play = () => setState({ ...live, at: !live.playing && at >= total - 1 ? 0 : at, playing: !live.playing, asking: null, said: null });
  const before = (frame: number, name: string) => prev?.frames[frame]?.name === step.frames[frame]?.name ? prev?.frames[frame]?.vars.find(p => p[0] === name)?.[1] : undefined;
  const frames = step.frames.map((f, i) => ({ f, i })).reverse();   // the running method on top

  return (
    <div className="learning-trace">
      <div className="learning-trace-controls">
        <button type="button" className="learning-trace-btn" onClick={() => go(at - 1)} disabled={at === 0}>الخطوة السابقة</button>
        <button type="button" className="learning-trace-btn is-next" onClick={forward} disabled={at === total - 1 || live.asking !== null}>الخطوة التالية</button>
        <span className="learning-trace-counter">الخطوة <span dir="ltr">{at + 1} / {total}</span></span>
        {total > 12 && (
          // 899371 P13 — a long trace (a counting loop) is reached by its slider too, not only one step at a time
          <input type="range" className="learning-trace-slider" dir="ltr" min={1} max={total} value={at + 1} aria-label="انتقل إلى الخطوة"
            aria-valuetext={"الخطوة " + (at + 1) + " من " + total} onChange={e => go(Number(e.target.value) - 1)} />
        )}
      </div>
      {total > 1 && (
        <div className="learning-trace-controls is-options">
          {!reducedMotion && <>
            <button type="button" className="learning-trace-btn" onClick={play} disabled={predict}>{live.playing ? "إيقاف مؤقت" : at >= total - 1 ? "تشغيل تلقائي من البداية" : "تشغيل تلقائي"}</button>
            <label className="learning-trace-speed"><span>السرعة</span>
              <select value={speed} onChange={e => setSpeed(Number(e.target.value))}>{SPEEDS.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}</select>
            </label>
          </>}
          <label className="learning-trace-check"><input type="checkbox" checked={predict} onChange={e => { setPredict(e.target.checked); setState({ ...live, playing: false, asking: null, said: null }); }} /><span>توقّع قبل التنفيذ</span></label>
          {live.asked > 0 && <span className="learning-trace-counter">توقّعات صحيحة: <span dir="ltr">{live.right} / {live.asked}</span></span>}
        </div>
      )}
      {live.asking && <Predict key={at} ask={live.asking} code={cfg.lines[live.asking.line - 1]} onAnswer={answer} onSkip={() => go(at + 1)} />}
      {live.said && (
        <p className={"learning-trace-said" + (live.said.right ? " is-right" : " is-wrong")} role="status">
          {live.said.right ? <>✓ توقّعك صحيح: <code dir="ltr">{live.said.ask.answer}</code></>
            : <>✗ توقّعت <code dir="ltr">{live.said.said}</code> والنتيجة <code dir="ltr">{live.said.ask.answer}</code>. اقرأ الشرح تحت، وانظر إلى القيمة قبل هذا السطر.</>}
        </p>
      )}
      <p className="learning-trace-note" role="status" aria-live={live.playing ? "off" : "polite"}>
        <span className="learning-trace-noteline">السطر <span dir="ltr">{step.line}</span>:</span> {step.note}
      </p>
      <div className="learning-trace-grid">
        <ol className="learning-trace-code" dir="ltr" tabIndex={0} aria-label="البرنامج">
          {cfg.lines.map((l, i) => {
            const current = i + 1 === step.line;
            return (
              <li key={i} className={"learning-trace-line" + (current ? " is-current" : "")} aria-current={current ? "step" : undefined}>
                <span className="learning-trace-lineno" aria-hidden="true">{i + 1}</span>
                <code className="learning-trace-linecode">{l || " "}</code>
                {current && <span className="learning-trace-sr">(السطر الذي نُفّذ الآن)</span>}
              </li>
            );
          })}
        </ol>
        <div className="learning-trace-state">
          {cfg.stdin !== undefined && (
            <p className="learning-trace-stdin"><span className="learning-trace-label">المدخلات:</span> <span dir="ltr">{cfg.stdin.split("\n").join(" ")}</span></p>
          )}
          <section className="learning-trace-memory" aria-label="الذاكرة">
            <h4 className="learning-trace-heading">الذاكرة</h4>
            {frames.map(({ f, i }) => (
              <div key={i} className={"learning-trace-frame" + (i === step.frames.length - 1 ? " is-top" : "")}>
                <p className="learning-trace-framename"><span dir="ltr">{f.name}</span>{step.frames.length > 1 && i === step.frames.length - 1 ? " — تعمل الآن" : ""}</p>
                {f.vars.length === 0 ? <p className="learning-trace-none">لا متغيرات</p> : (
                  <ul className="learning-trace-vars">
                    {f.vars.map(([name, v]) => {
                      const changed = !!prev && !same(before(i, name), v);
                      return (
                        <li key={name} className={"learning-trace-var" + (changed ? " is-changed" : "")}>
                          <span className="learning-trace-name" dir="ltr">{name}</span>
                          <span dir="ltr"><Value v={v} label={name} /></span>
                          {changed && <span className="learning-trace-tag">تغيّر</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </section>
          {step.evals.length > 0 && (
            <section className="learning-trace-evals" aria-label="تقييم">
              <h4 className="learning-trace-heading">تقييم</h4>
              <ul className="learning-trace-vars">
                {step.evals.map(([expr, v]) => (
                  <li key={expr} className="learning-trace-var is-eval"><code className="learning-trace-name" dir="ltr">{expr}</code><span className="learning-trace-arrow" aria-hidden="true">←</span><span dir="ltr"><Value v={v} label={expr} /></span></li>
                ))}
              </ul>
            </section>
          )}
          {step.heap.length > 0 && (
            <section className="learning-trace-heap" aria-label="الكائنات">
              <h4 className="learning-trace-heading">الكائنات</h4>
              {step.heap.map(o => (
                <div key={o.id} className="learning-trace-object">
                  <p className="learning-trace-framename" dir="ltr">#{o.id} {o.type}</p>
                  <ul className="learning-trace-vars">
                    {o.fields.map(([name, v]) => (
                      <li key={name} className="learning-trace-var"><span className="learning-trace-name" dir="ltr">{name}</span><span dir="ltr"><Value v={v} label={"#" + o.id + " " + name} /></span></li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
          <section className="learning-trace-output" aria-label="الناتج">
            <h4 className="learning-trace-heading">الناتج</h4>
            <pre className="learning-trace-out" dir="ltr" tabIndex={0} role="region" aria-label="الناتج حتى الآن">{step.out || " "}</pre>
          </section>
        </div>
      </div>
      <TraceToEditor source={editorProgram(cfg.lines.join("\n"))} stdin={cfg.stdin} place={placeOf(pageId, block.id)} onOpen={() => emit({ type: "interaction", activityId: block.id, name: "open-editor" })} />
    </div>
  );
}
