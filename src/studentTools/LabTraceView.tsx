import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { createPortal } from "react-dom";
import CallTreeView from "./CallTreeView";
import ObjectDiagram from "./ObjectDiagram";
import CallFlowDrawing from "./CallFlowDrawing";
import { callFlowOf } from "./callFlow";
import { objectGraphOf } from "./objectGraph";
import { callTreeOf, CALL_TREE_MAX } from "./callTree";
import "../learning/activities/activities.css";
import "./labTrace.css";
import DsTraceView, { type DsWalk, type FlowDiagram, type HeapDiagram } from "../learning/activities/DsTraceView";
import type { DsTrace } from "../learning/activities/ds";
import { changesStructures, isStop, nextBreak, PLAY_SPEEDS as SPEEDS, structureSteps, walkMs } from "../learning/activities/dsMotion";
import type { LabTraceOptions, LabTraceResult } from "./labTrace";
import Dialog from "../ui/Dialog";
import { usePrefersReducedMotion } from "../ui/usePrefersReducedMotion";
import { oneOf, readDevicePref, useDevicePref, writeDevicePref } from "../ui/devicePrefs";
import { columnHeader, defaultSpec, runtimeErrorOf, specFor, traceKey, traceMethods, traceTableText, traceTableWith, TRACE_TABLE_MAX } from "./traceInsights";
import { okTitle, programKey, readTraceTableStore, storeWith, TRACE_FIXED_NAMES, TRACE_ROW_MODES, TRACE_ROW_NAMES, type TraceColumn, type TraceFixedId, type TraceRowMode, type TraceTableSpec } from "./traceTableSpec";

// Visual lab V3–V4 (docs/enterprise-csharp-visual-lab-plan.md §11, §12) — the teacher's «تشغيل مرئي»: the recorded run in the COURSE'S
// OWN trace view (DsTraceView), driven by a player:
//   • ▶ تشغيل تلقائي / ⏸ إيقاف, at three speeds; it stops at the last step and at a breakpoint;
//   • breakpoints: a click on a line number of the program toggles one; «إلى نقطة التوقف التالية» jumps there;
//   • «عمليات المباني فقط»: walk only the steps where a structure changed (Push / Pop / Insert / Remove / a new cell …);
//   • motion: what enters a stack / queue slides in, what leaves slides out, a new cell appears (dsMotion.ts). None with
//     prefers-reduced-motion — the steps are the same, only still;
//   • «توسيع»: the same player in a wide window, for the class. One state for both places.
// V4 part 2 (§12):
//   • Viz.Pause("…") in the program is a stop like a breakpoint (auto-play halts there, «إلى نقطة التوقف التالية» goes there, and
//     «عمليات المباني فقط» keeps it); Viz.Show("…") titles a step (the step's note, drawn by the course's view);
//   • «اكشف الداخل»: records the SAME program again with the book's Stack<T> / Queue<T> as objects (their Node<T> chain) — the step,
//     the breakpoints and the other choices stay; a failed re-recording keeps the drawing it had and says so;
//   • «توقّع قبل أن ترى»: every step whose structures changed is covered until «اكشف» (auto-play halts at it) — the class predicts first.
// V12 (§22): «العمليات والدوال» — the running methods as frames, how each parameter was passed (a copy, or ref / out: the caller's very
// variable), and the value a method returns going back (callFlow.ts, CallFlowDrawing.tsx).
// V10 (§20): the objects of the writer's classes as an object diagram (objectGraph.ts, ObjectDiagram.tsx) — boxes of fields, arrows to
// the objects / arrays they refer to, the field that changed in this step lit, a new object marked «جديد».
// V15 (plan §25) — the player made for long programs:
//   • its navigation (from the start, previous / next, auto-play, speed, to the next breakpoint, the step and its slider, the note)
//     is ONE compact bar the editor docks into its sticky strip (`dock`): it stays at the top while the program and the drawing scroll
//     under it; the other choices stay in a row of their own below it;
//   • the keyboard: ← next, → previous (the page is RTL), Home / End, the space bar plays / pauses — never inside an input;
//   • the condition with its values, a changed value's former value, what a step printed, a run-time error explained (DsTraceView
//     `explain`); «جدول التتبّع»: the running values step by step, built up to the step shown, copied as a table;
//   • `stale`: the program was changed after it was recorded — the drawing is of the old program, said in the bar, with «أعد».
// V16 (§26): «جدول التتبّع» of any method the run calls — a picker «العملية»; every call numbered (a recursion's too), its depth, and
// the value it returns.
// V22 (docs/enterprise-csharp-trace-table-columns.md §3): «الأعمدة…» — the table's columns chosen, ordered and titled, more columns
// offered (a length, a field, a static field, a variable of the method that called it), the fixed columns shown or hidden, and when a
// row is added. Kept per method above the player (a re-recording or an edited program keeps them) and on this device under the
// program's fingerprint (traceTableSpec.ts) — never sent anywhere; display only.
// CE4a (docs/enterprise-csharp-editor-review-ce.md §4): a move of the WALK (the next / previous step, by button, key or auto-play) slides
// the parts that moved — an index arrow to its new cell, a queue's items to the head, a name to the next chain cell (DsTraceView
// `walk`); a JUMP (the slider, Home / End, a breakpoint, a change of the walk, «توسيع») slides nothing. The slide lasts WALK_MS, and
// in auto-play at most 60% of a step's time (dsMotion.ts walkMs), so it always ends before the next step. None with prefers-reduced-motion.
// CE4b (§9): «الحركة» switches every motion of the player off (and on) on this device — remembered there, never sent; with
// prefers-reduced-motion it stays off. «عرض للصف» is a fourth, slowest speed (2.5 s a step, 0.9 s a slide, by hand too).
// Its own lazy chunk (with its CSS): the editor and the reader carry none of it until a visual run is asked for.
type Speed = keyof typeof SPEEDS;
const SPEED_NAMES: Record<Speed, string> = { show: "عرض للصف", slow: "بطيء", normal: "عادي", fast: "سريع" };

type Retrace = (options: LabTraceOptions, signal: AbortSignal) => Promise<LabTraceResult>;

// CE3 (docs/enterprise-csharp-editor-review-ce.md §12): the editor around it may own the breakpoints (`breakpoints` / `onBreakpoints`:
// one set for the program's margin and this player) and hears which line the step shown ran (`onLine`, to light it in the program).
type Extra = { dock?: HTMLElement | null; stale?: boolean; onRerun?: () => void; stderr?: string;
  breakpoints?: ReadonlySet<number>; onBreakpoints?: Dispatch<SetStateAction<ReadonlySet<number>>>; onLine?: (line: number | null) => void };

/** V22: the table specs, per method, with what changes them. */
type Specs = { specs: Readonly<Record<string, TraceTableSpec>>; onSpec: (lines: readonly string[], method: string, spec: TraceTableSpec | null) => void };
const STORE = "labTraceTables";
const storedSpecs = (lines: readonly string[]): Record<string, TraceTableSpec> => {
  const key = programKey(lines);
  const found = readDevicePref(STORE, readTraceTableStore)?.programs.find(p => p.key === key);
  return Object.fromEntries((found?.specs ?? []).map(s => [s.method, s]));
};

export default function LabTraceView({ trace, epoch, retrace, ...extra }: { trace: DsTrace; epoch: number; retrace?: Retrace } & Extra) {
  // V22: what the user chose outlives a re-recording (a new epoch): an edited program keeps its columns; a program kept on this device
  // brings its own
  const key = programKey(trace.lines);
  const [held, setHeld] = useState<{ key: string; specs: Record<string, TraceTableSpec> }>(() => ({ key, specs: storedSpecs(trace.lines) }));
  let specs = held.specs;
  if (held.key !== key) {
    specs = { ...held.specs, ...storedSpecs(trace.lines) };
    setHeld({ key, specs });
  }
  const onSpec = useCallback((lines: readonly string[], method: string, spec: TraceTableSpec | null) => {
    setHeld(h => {
      const next = { ...h.specs };
      if (spec) next[method] = spec; else delete next[method];
      const k = programKey(lines);
      writeDevicePref(STORE, storeWith(readDevicePref(STORE, readTraceTableStore), k, Object.values(next)));
      return { key: h.key, specs: next };
    });
  }, []);
  return <Player key={epoch} first={trace} epoch={epoch} retrace={retrace} specs={specs} onSpec={onSpec} {...extra} />;
}

const stopNote = (line: number, isBreak: boolean) => (isBreak ? "توقف عند نقطة التوقف على السطر " + line + "." : "توقف عند Viz.Pause على السطر " + line + ".");

function Player({ first, epoch, retrace, dock, stale = false, onRerun, stderr = "", breakpoints: shared, onBreakpoints, onLine, specs, onSpec }: { first: DsTrace; epoch: number; retrace?: Retrace } & Extra & Specs) {
  const [trace, setTrace] = useState(first);
  const total = trace.steps.length;
  const [atRaw, setAt] = useState(0);
  const at = Math.min(atRaw, total - 1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("normal");
  const [opsOnly, setOpsOnly] = useState(false);
  const [own, setOwn] = useState<ReadonlySet<number>>(new Set());
  const breakpoints = shared ?? own, setBreakpoints = onBreakpoints ?? setOwn;   // CE3: the editor's set when it gives one
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState("");
  const [inside, setInside] = useState(false);
  const [recording, setRecording] = useState(false);
  const [predict, setPredict] = useState(false);
  const [showCalls, setShowCalls] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const [showTable, setShowTable] = useState(false);
  const [tableCopied, setTableCopied] = useState<"" | "ok" | "failed">("");
  const [tableMethod, setTableMethod] = useState("");   // V16: "" = the method the run starts in
  const [editColumns, setEditColumns] = useState(false);   // V22: the panel «الأعمدة…»
  const [walk, setWalk] = useState<DsWalk | null>(null);   // CE4a: the last move of the walk (null after a jump)
  const moves = useRef(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [motionPref, setMotionPref] = useDevicePref<"on" | "off">("labTraceMotion", "on", oneOf(["on", "off"] as const));
  const motion = !reduced && motionPref === "on";
  const heap = useCallback<HeapDiagram>((step, prev, marks) => {
    const graph = objectGraphOf(step, prev, marks);
    // CE4c M16: the diagram's «changed» is against the step before, so it moves only when the walk came from there
    return graph ? { node: <ObjectDiagram key={at} graph={graph} motion={motion} walking={motion && walk?.from === at - 1} fileName={"objects-step-" + (at + 1)} />, drawn: new Set(graph.nodes.map(n => n.id)) } : null;
  }, [motion, at, walk]);
  const flow = useCallback<FlowDiagram>((step, prev, cfg, text) => {   // V12: the running methods, while one called another
    const f = callFlowOf(step, prev, cfg, text);
    return f ? <CallFlowDrawing key={at} flow={f} names={i => step.frames[i]?.name ?? ""} fileName={"calls-step-" + (at + 1)} /> : null;
  }, [at]);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  const ops = useMemo(() => structureSteps(trace), [trace]);
  // «عمليات المباني فقط» keeps the writer's own Viz.Pause() stops too
  const pool = useMemo(() => (opsOnly ? trace.steps.map((_, i) => i).filter(i => ops.includes(i) || trace.steps[i].pause === true) : trace.steps.map((_, i) => i)),
    [opsOnly, ops, trace]);
  const isHidden = (i: number) => predict && !revealed.has(i) && changesStructures(trace, i);
  // V8 «شجرة الاستدعاءات»: offered when the run called something besides its entry (a method, a recursion)
  const hasCalls = useMemo(() => { const t = callTreeOf(trace, trace.steps.length - 1); return !!t && t.total > 1; }, [trace]);
  const calls = useMemo(() => (showCalls && hasCalls ? callTreeOf(trace, at) : null), [showCalls, hasCalls, trace, at]);
  const after = (i: number) => pool.find(p => p > i) ?? null;
  const before = (i: number) => [...pool].reverse().find(p => p < i) ?? null;

  // auto-play: one move per tick; it stops on ARRIVING at the last step of the walk or at a breakpoint (inside the timer, never in
  // the render). Manual moves while playing simply continue from there.
  useEffect(() => {
    if (!playing) return;
    const next = pool.find(p => p > at);
    if (next === undefined) return;
    const t = setTimeout(() => {
      setWalk({ from: at, id: ++moves.current, ms: walkMs(true, SPEEDS[speed]) });
      setAt(next);
      const step = trace.steps[next];
      if (isStop(step, breakpoints)) { setPlaying(false); setNote(stopNote(step.line, breakpoints.has(step.line))); }
      else if (predict && !revealed.has(next) && changesStructures(trace, next)) { setPlaying(false); setNote("تغيّرت المباني: توقّعوا كيف أصبحت، ثم اكشفوا."); }
      else if (pool.find(p => p > next) === undefined) setPlaying(false);
    }, SPEEDS[speed]);
    return () => clearTimeout(t);
  }, [playing, at, speed, pool, breakpoints, trace, predict, revealed]);

  const move = (to: number | null) => { if (to !== null) { setWalk(null); setAt(to); setNote(""); } };   // a jump: nothing slides
  const walkTo = (to: number | null) => { if (to !== null) { setWalk({ from: at, id: ++moves.current, ms: walkMs(false, SPEEDS[speed]) }); setAt(to); setNote(""); } };
  const shownLine = trace.steps[at]?.line ?? null;
  useEffect(() => { onLine?.(shownLine); }, [onLine, shownLine]);   // CE3: the program lights the line shown
  useEffect(() => () => onLine?.(null), [onLine]);
  const toggle = (line: number) => setBreakpoints(b => { const n = new Set(b); if (n.has(line)) n.delete(line); else n.add(line); return n; });
  const toBreak = () => {
    const i = nextBreak(trace, at, breakpoints, pool);
    if (i === null) setNote(breakpoints.size || trace.steps.some(s => s.pause) ? "لا نقطة توقّف بعد هذه الخطوة." : "لا نقاط توقّف: انقر رقم سطر في البرنامج لتضع واحدة.");
    else move(i);
  };
  // «اكشف الداخل»: the same program recorded again; what the teacher chose stays (step, breakpoints, speed, walk)
  const lookInside = async (on: boolean) => {
    if (!retrace) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setPlaying(false);
    setRecording(true);
    setInside(on);
    setNote(on ? "جارٍ تسجيل البرنامج مع داخل المكدّس والطابور…" : "جارٍ تسجيل البرنامج كما يُرسم عادة…");
    try {
      const r = await retrace({ inside: on }, c.signal);
      if (c.signal.aborted) return;
      if (!r.trace) { setInside(!on); setNote("تعذّر التسجيل الآن، فبقي العرض كما كان." + (r.status === "compile-error" ? " (خطأ ترجمة)" : "")); return; }
      setTrace(r.trace);
      setRevealed(new Set());
      setNote(on ? "المكدّس والطابور معروضان من الداخل: عقد مترابطة (Node) يشير إليها رأسهما." : "عاد المكدّس والطابور إلى رسمهما المعتاد.");
    } catch {
      if (!c.signal.aborted) { setInside(!on); setNote("تعذّر التسجيل الآن، فبقي العرض كما كان."); }
    } finally {
      if (!c.signal.aborted) setRecording(false);
    }
  };
  const setGuess = (on: boolean) => { setPredict(on); setRevealed(new Set()); setNote(on ? "عند كل خطوة تغيّر المباني: توقّعوا أولًا، ثم «اكشف»." : ""); };
  const reveal = () => { setRevealed(r => new Set(r).add(at)); setNote(""); };
  const setOps = (on: boolean) => {
    setOpsOnly(on);
    // the step shown stays a step of the walk: the nearest structure step at or before it
    const kept = (i: number) => ops.includes(i) || trace.steps[i].pause === true;
    setWalk(null);
    if (on && !kept(at)) setAt(trace.steps.map((_, i) => i).filter(i => i <= at && kept(i)).pop() ?? 0);
  };
  const isLast = after(at) === null, isFirst = before(at) === null;
  // V16: the table of any method the run calls (a method no longer in a re-recorded trace falls back to the first)
  const methods = useMemo(() => traceMethods(trace), [trace]);
  const method = methods.includes(tableMethod) ? tableMethod : methods[0];
  const tableSpec = useMemo(() => specFor(trace, method, specs[method]), [trace, method, specs]);
  const table = useMemo(() => (showTable ? traceTableWith(trace, at, tableSpec.spec) : null), [showTable, trace, at, tableSpec]);
  // V22: a change of the spec — a spec equal to the automatic one is forgotten (the automatic table is its absence)
  const setSpec = (next: TraceTableSpec) => {
    setTableCopied("");
    onSpec(trace.lines, method, JSON.stringify(next) === JSON.stringify(defaultSpec(trace, method)) ? null : next);
  };
  const errorText = useMemo(() => runtimeErrorOf(stderr, trace.steps[at], trace.lines), [stderr, trace, at]);
  const copyTable = async () => {
    if (!table) return;
    try { await navigator.clipboard.writeText(traceTableText(table)); setTableCopied("ok"); }
    catch { setTableCopied("failed"); }
  };

  // V15: the keyboard — taken only when the key is pressed on the page itself or inside this player (never in the editor, an input,
  // another tool), with no modifier
  const keys = useRef<(k: ReturnType<typeof traceKey>) => void>(() => {});
  const onKeyAction = (k: ReturnType<typeof traceKey>) => {
    if (k === "next") walkTo(after(at));
    else if (k === "prev") walkTo(before(at));
    else if (k === "first") { setWalk(null); setAt(pool[0] ?? 0); setPlaying(false); setNote(""); }
    else if (k === "last") { setPlaying(false); move(pool.at(-1) ?? null); }
    else if (k === "play" && (playing || !isLast)) { setNote(""); setPlaying(p => !p); }
  };
  useLayoutEffect(() => { keys.current = onKeyAction; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const t = e.target as Node | null;
      const own = !t || t === document.body || t === document.documentElement || !!rootRef.current?.contains(t) || !!barRef.current?.contains(t);
      if (!own) return;
      const k = traceKey(e, e.target);
      if (!k) return;
      e.preventDefault();
      keys.current(k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const bar: ReactNode = (
    <div ref={barRef} className={"lab-trace-bar is-nav" + (stale ? " is-stale" : "")} role="toolbar" aria-label="التحكم بالتشغيل المرئي" data-testid="lab-trace-nav">
      <div className="lab-trace-row">
        <button type="button" className="learning-trace-btn" onClick={() => onKeyAction("first")} disabled={at === (pool[0] ?? 0)} aria-keyshortcuts="Home">من البداية</button>
        <button type="button" className="learning-trace-btn" onClick={() => walkTo(before(at))} disabled={isFirst} aria-keyshortcuts="ArrowRight">الخطوة السابقة</button>
        <button type="button" className="learning-trace-btn is-next" onClick={() => walkTo(after(at))} disabled={isLast} aria-keyshortcuts="ArrowLeft">الخطوة التالية</button>
        <button type="button" className="learning-trace-btn is-play" aria-pressed={playing} onClick={() => { setNote(""); setPlaying(p => !p); }} disabled={!playing && isLast} aria-keyshortcuts="Space">
          {playing ? "⏸ إيقاف" : "▶ تشغيل تلقائي"}
        </button>
        <label className="lab-trace-speed">السرعة
          <select value={speed} onChange={e => setSpeed(e.target.value as Speed)}>
            {(Object.keys(SPEEDS) as Speed[]).map(k => <option key={k} value={k}>{SPEED_NAMES[k]}</option>)}
          </select>
        </label>
        <button type="button" className="learning-trace-btn" onClick={toBreak}>إلى نقطة التوقف التالية</button>
        <span className="learning-trace-counter">الخطوة <span dir="ltr">{at + 1} / {total}</span></span>
        {total > 12 && (
          <input type="range" className="learning-trace-slider" dir="ltr" min={1} max={total} value={at + 1} aria-label="انتقل إلى الخطوة"
            aria-valuetext={"الخطوة " + (at + 1) + " من " + total} onChange={e => { setWalk(null); setAt(Number(e.target.value) - 1); setNote(""); }} />
        )}
      </div>
      {stale && (
        <p className="lab-trace-stale" role="status" data-testid="lab-trace-stale">
          تغيّر الكود بعد التسجيل: الخطوات المعروضة للبرنامج السابق.
          {onRerun && <button type="button" className="learning-trace-btn is-next" onClick={onRerun}>أعد التشغيل المرئي</button>}
        </p>
      )}
      <p className="lab-trace-note" role="status" aria-live="polite">{note || (breakpoints.size ? "نقاط التوقف: السطر " + [...breakpoints].sort((a, b) => a - b).join("، ") + "." : "انقر رقم سطر في البرنامج لتضع نقطة توقّف.")}</p>
    </div>
  );
  const docked = !expanded && !!dock;

  const body = (
    <div ref={rootRef} className={"lab-trace" + (motion ? " has-motion" : "")} data-testid={expanded ? "csharp-trace-wide" : "csharp-trace"}>
      {docked ? createPortal(bar, dock) : bar}
      <div className="lab-trace-bar lab-trace-options" aria-label="خيارات التشغيل المرئي" role="group">
        <label className="lab-trace-check"><input type="checkbox" checked={opsOnly} onChange={e => setOps(e.target.checked)} /> عمليات المباني فقط</label>
        {retrace && (
          <label className="lab-trace-check" title="يرسم Stack و Queue الخاصّين بالكتاب كعقد مترابطة كما بُنيا">
            <input type="checkbox" checked={inside} disabled={recording} onChange={e => void lookInside(e.target.checked)} /> اكشف الداخل
          </label>
        )}
        <label className="lab-trace-check" title={reduced ? "نظامك يطلب تقليل الحركة، فالرسم ساكن." : "انزلاق ما تحرّك بين خطوة وأخرى"}>
          <input type="checkbox" checked={motion} disabled={reduced} onChange={e => setMotionPref(e.target.checked ? "on" : "off")} /> الحركة
        </label>
        <label className="lab-trace-check"><input type="checkbox" checked={predict} onChange={e => setGuess(e.target.checked)} /> توقّع قبل أن ترى</label>
        {hasCalls && <label className="lab-trace-check"><input type="checkbox" checked={showCalls} onChange={e => setShowCalls(e.target.checked)} /> شجرة الاستدعاءات</label>}
        <label className="lab-trace-check"><input type="checkbox" checked={showTable} onChange={e => { setShowTable(e.target.checked); setTableCopied(""); }} /> جدول التتبّع</label>
        {!expanded && <button type="button" className="learning-trace-btn" onClick={() => { setWalk(null); setExpanded(true); }}>توسيع</button>}
        <span className="lab-trace-keys" data-testid="lab-trace-keys">لوحة المفاتيح: <kbd>←</kbd> التالية · <kbd>→</kbd> السابقة · <kbd>Home</kbd> البداية · <kbd>End</kbd> النهاية · <kbd>مسافة</kbd> تشغيل / إيقاف</span>
      </div>
      <DsTraceView cfg={trace} epoch={epoch} at={at} controls={false} breakpoints={breakpoints} onToggleBreakpoint={toggle} motion={motion}
        hidden={isHidden(at)} onReveal={reveal} heap={heap} flow={flow} explain errorText={errorText} walk={walk} />
      {table && !isHidden(at) && (
        <section className="lab-trace-table" aria-label="جدول التتبّع" data-testid="lab-trace-table">
          <div className="lab-trace-table-head">
            <h4 className="learning-trace-heading">جدول التتبّع</h4>
            {methods.length > 1 && (
              <label className="lab-trace-speed">العملية
                <select value={method} onChange={e => { setTableMethod(e.target.value); setTableCopied(""); }} dir="ltr" data-testid="lab-trace-table-method">
                  {methods.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </label>
            )}
            <span className="stt-hint">{table.called ? "خطوات العملية " + table.method + " وحدها، كل استدعاء برقمه. " : ""}يُبنى مع الخطوات حتى الخطوة المعروضة. انقر سطرًا للانتقال إلى خطوته.</span>
            <button type="button" className="learning-trace-btn" aria-expanded={editColumns} aria-controls="lab-tt-columns" onClick={() => setEditColumns(o => !o)} data-testid="lab-tt-columns-toggle">الأعمدة…</button>
            <button type="button" className="learning-trace-btn" onClick={() => void copyTable()} disabled={!table.rows.length}>نسخ الجدول</button>
            <span className="stt-hint" role="status">{tableCopied === "ok" ? "نُسخ الجدول: الصقه في Word أو Excel." : tableCopied === "failed" ? "تعذّر النسخ تلقائيًا." : ""}</span>
          </div>
          {editColumns && <ColumnsPanel spec={tableSpec.spec} missing={tableSpec.missing} called={table.called} onChange={setSpec} onReset={() => { setTableCopied(""); onSpec(trace.lines, method, null); }} />}
          {table.columns.length === 0 && !table.rows.length ? <p className="stt-hint">{tableSpec.spec.columns.some(c => c.on) ? "لا أسطر حتى هذه الخطوة." : table.called ? "لم تعمل العملية " + table.method + " حتى هذه الخطوة، أو لا متغيّرات بسيطة فيها." : "لا متغيّرات بسيطة في العملية الرئيسية لعرضها في جدول."}</p> : (
            <div className="lab-trace-table-wrap">
              <table className="lab-tt">
                <thead><tr>{(["step", "line", "call", "depth"] as const).map(id => table.show[id] && <th key={id} scope="col">{TRACE_FIXED_NAMES[id]}</th>)}
                  {table.columns.map((c, j) => table.titles[j] ? <th key={c} scope="col" title={c}>{table.titles[j]} <span className="lab-tt-src" dir="ltr">{c}</span></th> : <th key={c} scope="col" dir="ltr">{c}</th>)}
                  {(["cond", "ret", "out"] as const).map(id => table.show[id] && <th key={id} scope="col">{TRACE_FIXED_NAMES[id]}</th>)}</tr></thead>
                <tbody>
                  {table.rows.map(r => (
                    <tr key={r.step} className={r.step === at ? "is-current" : undefined} aria-current={r.step === at ? "step" : undefined} onClick={() => move(r.step)}>
                      {table.show.step && <td><button type="button" className="lab-tt-go" onClick={e => { e.stopPropagation(); move(r.step); }} aria-label={"انتقل إلى الخطوة " + (r.step + 1)}>{r.step + 1}</button></td>}
                      {table.show.line && <td dir="ltr">{r.line}</td>}
                      {table.show.call && <td dir="ltr" className="lab-tt-call">#{r.call}</td>}
                      {table.show.depth && <td dir="ltr">{r.depth}</td>}
                      {r.cells.map((c, j) => <td key={j} dir="ltr" className={r.changed[j] && c !== null ? "is-changed" : undefined}>{c ?? ""}</td>)}
                      {table.show.cond && <td dir="ltr" className={r.test ? (r.test.value ? "is-true" : "is-false") : undefined}>{r.test ? (r.test.withValues ?? r.test.text) + " → " + (r.test.value ? "true" : "false") : ""}</td>}
                      {table.show.ret && <td dir="ltr" className={r.ret !== null ? "lab-tt-ret" : undefined}>{r.ret ?? ""}</td>}
                      {table.show.out && <td dir="ltr" className="lab-tt-out">{r.printed.trimEnd()}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {table.clipped && <p className="stt-hint" role="note">الجدول أطول من {TRACE_TABLE_MAX} سطرًا: عُرض أوّلها.</p>}
        </section>
      )}
      {calls && !isHidden(at) && (
        <section className="lab-trace-calls" aria-label="شجرة الاستدعاءات">
          <h4 className="learning-trace-heading">شجرة الاستدعاءات</h4>
          {calls.clipped && <p className="stt-hint" role="note">الاستدعاءات أكثر من {CALL_TREE_MAX}: تُعرض أول {CALL_TREE_MAX} استدعاءً.</p>}
          <CallTreeView tree={calls} />
        </section>
      )}
    </div>
  );

  return (
    <>
      {expanded ? <p className="stt-hint" role="note">التشغيل المرئي معروض في نافذة موسّعة.</p> : body}
      <Dialog open={expanded} title="التشغيل المرئي" onClose={() => { setWalk(null); setExpanded(false); }} size="lg" className="lab-trace-dialog">{expanded && body}</Dialog>
    </>
  );
}

/** V22: «الأعمدة…» — the columns of the method's table: shown or not, their order (↑ / ↓), a title of the user's own; the fixed
 *  columns; when a row is added; «استعد المقترح» returns the automatic table. Every change takes effect at once. */
function ColumnsPanel({ spec, missing, called, onChange, onReset }: { spec: TraceTableSpec; missing: TraceColumn[]; called: boolean;
  onChange: (s: TraceTableSpec) => void; onReset: () => void }) {
  const gone = (c: TraceColumn) => missing.some(m => m.method === c.method && m.text === c.text);
  const setCol = (i: number, c: TraceColumn | null) => onChange({ ...spec, columns: c ? spec.columns.map((x, j) => (j === i ? c : x)) : spec.columns.filter((_, j) => j !== i) });
  const swap = (i: number, j: number) => {
    const cols = [...spec.columns];
    [cols[i], cols[j]] = [cols[j], cols[i]];
    onChange({ ...spec, columns: cols });
  };
  const retitle = (i: number, text: string) => {
    // eslint-disable-next-line no-control-regex
    const t = text.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 40);
    const { title: _old, ...rest } = spec.columns[i];
    void _old;
    setCol(i, okTitle(t) ? { ...rest, title: t } : rest);
  };
  const fixed: TraceFixedId[] = called ? ["step", "line", "call", "depth", "cond", "ret", "out"] : ["step", "line", "cond", "out"];
  const toggleFixed = (id: TraceFixedId, on: boolean) => onChange({ ...spec, hide: on ? spec.hide.filter(h => h !== id) : [...spec.hide, id] });
  return (
    <section id="lab-tt-columns" className="lab-tt-columns" aria-label="أعمدة الجدول" data-testid="lab-tt-columns">
      <p className="stt-hint">اختر الأعمدة ورتّبها وسمّها. المقترح من تسجيل البرنامج، ويُحفظ اختيارك على هذا الجهاز فقط.</p>
      <ol className="lab-tt-col-list">
        {spec.columns.map((c, i) => {
          const head = columnHeader(c, spec.method), isGone = gone(c);
          return (
            <li key={c.method + "\u0000" + c.text} className={isGone ? "is-gone" : undefined}>
              <label className="lab-trace-check"><input type="checkbox" checked={c.on && !isGone} disabled={isGone} onChange={e => setCol(i, { ...c, on: e.target.checked })} /> <span dir="ltr">{head}</span></label>
              {isGone && <span className="stt-hint">غير موجود في هذا التسجيل</span>}
              <input type="text" className="lab-tt-title" value={c.title ?? ""} maxLength={40} placeholder="عنوان (اختياري)" aria-label={"عنوان العمود " + head} onChange={e => retitle(i, e.target.value)} />
              <button type="button" className="learning-trace-btn" disabled={i === 0} aria-label={"انقل " + head + " إلى الأعلى"} onClick={() => swap(i, i - 1)}>↑</button>
              <button type="button" className="learning-trace-btn" disabled={i === spec.columns.length - 1} aria-label={"انقل " + head + " إلى الأسفل"} onClick={() => swap(i, i + 1)}>↓</button>
              {isGone && <button type="button" className="learning-trace-btn" onClick={() => setCol(i, null)}>احذف</button>}
            </li>
          );
        })}
      </ol>
      <fieldset className="lab-tt-fixed">
        <legend>أعمدة ثابتة</legend>
        {fixed.map(id => <label key={id} className="lab-trace-check"><input type="checkbox" checked={!spec.hide.includes(id)} onChange={e => toggleFixed(id, e.target.checked)} /> {TRACE_FIXED_NAMES[id]}</label>)}
      </fieldset>
      <label className="lab-trace-speed">متى يُضاف سطر
        <select value={spec.rows} onChange={e => onChange({ ...spec, rows: e.target.value as TraceRowMode })} data-testid="lab-tt-rows">
          {TRACE_ROW_MODES.map(m => <option key={m} value={m}>{TRACE_ROW_NAMES[m]}</option>)}
        </select>
      </label>
      <button type="button" className="learning-trace-btn" onClick={onReset}>استعد المقترح</button>
    </section>
  );
}
