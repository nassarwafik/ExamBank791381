import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { codeLine, lineIndents } from "./codeLine";
import { recText, type DsMark, type DsObj, type DsStep, type DsTrace, type DsVal } from "./ds";
import { lineWords, useTraceLines } from "./traceLines";
import { ChainDrawing, GridDrawing, MapDrawing, Marked, PlaceValueDrawing, QueueDrawing, RowDrawing, StackDrawing, TreeDrawing } from "./DsDraw";
import { freshOf, motionOf } from "./dsMotion";
import { chainGone, frameLeft, motionSentences, stepScene, tweenTag, tweensOf } from "./dsTransitions";
import { glideLine, useStepTweens } from "./useStepTweens";
import { treeWalkOf } from "./dsWalk";
import { conditionOf } from "../../studentTools/traceInsights";

/**
 * DS-A1 (docs/enterprise-data-structures-course.md) — a recorded C# program, one step at a time: the line that ran, one Arabic
 * sentence, the STRUCTURES drawn as they are now (a stack, a queue, a chain of cells with the names pointing at its cells, a
 * binary tree), the variables of every method on the call stack (the running one on top — recursion is a pile of frames) and
 * everything printed so far. Every step is DATA; nothing here interprets C#. No timers, no network, no persistence.
 */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The trace itself: `epoch` is the reset signal (a new value returns to the first step); `onStep` reports a move. Used by the
 * trace activity and inside the solution window (DsSolutionActivity).
 */
/**
 * Visual lab V4 (docs/enterprise-csharp-visual-lab-plan.md §12) — OPTIONAL, for the teacher's player only (the course passes none):
 * `at` = the step the player shows (it then owns the navigation: `controls={false}` hides this view's own buttons); `breakpoints` /
 * `onToggleBreakpoint` = a line number becomes a toggle; `motion` = what just entered / left is marked for the player's animation.
 */
/** Visual lab V10 (§20), the player only: the step's objects drawn as an object diagram (`node`); the arrays / Lists / Dictionaries
 *  it draws (`drawn`) are then not drawn a second time among the structures. The course passes none: its «الكائنات» list is unchanged. */
export type HeapDiagram = (step: DsStep, prev: DsStep | undefined, marks: ReadonlyMap<number, DsMark[]>) => { node: ReactNode; drawn: ReadonlySet<number> } | null;

/** Visual lab V12 (§22), the player only: the running methods drawn — frames, how each parameter was passed, a value returned. The
 *  course passes none. `text` writes a value as this view writes it. */
export type FlowDiagram = (step: DsStep, prev: DsStep | undefined, cfg: DsTrace, text: (v: DsVal) => string) => ReactNode | null;

/** CE4a (docs/enterprise-csharp-editor-review-ce.md §4), the player only: the step the player came from by ONE move of its walk
 *  (next / previous / auto-play; `id` new with each move) and the motion's length. With `motion`, the parts that moved slide from
 *  where they were (dsTransitions.ts). A jump (the slider, Home, End, a breakpoint) passes none: nothing slides. */
export type DsWalk = { from: number; id: number; ms: number };

export default function DsTraceView({ cfg, epoch, onStep, at: atProp, controls = true, breakpoints, onToggleBreakpoint, motion = false, hidden, onReveal, heap, flow, explain = false, errorText, walk, follow = explain, visited = false }: {
  cfg: DsTrace; epoch: number; onStep?: (step: number, of: number) => void;
  at?: number; controls?: boolean; breakpoints?: ReadonlySet<number>; onToggleBreakpoint?: (line: number) => void; motion?: boolean;
  /** V4 part 2, «توقّع قبل أن ترى»: the structures, variables and objects of this step are covered until `onReveal` (a variable
   *  that refers to a stack says its contents, so it would give the answer away). */
  hidden?: boolean; onReveal?: () => void;
  heap?: HeapDiagram;
  flow?: FlowDiagram;
  /** Visual lab V15, the player only (the course passes none — its traces read and look as before): the tested condition written
   *  with the step's values and its result, a changed variable's value before («كانت»), what this step printed marked, the current
   *  line kept in sight; `errorText` = the run's error in Arabic, on the error step. */
  explain?: boolean; errorText?: string | null;
  walk?: DsWalk | null;
  /** DS2, the course's player: `follow` = the current line is scrolled into sight at every step (the studio's player; the course's page
   *  never moves by itself); `visited` = the cells of a binary tree the walk came to are marked, with the path to the current cell in words. */
  follow?: boolean; visited?: boolean;
}) {
  const place = useTraceLines();   // CE10b: how a line is said (its file's number in a program of several files)
  const [state, setState] = useState({ at: 0, epoch: 0 });
  const total = cfg.steps.length;
  const at = atProp !== undefined ? Math.max(0, Math.min(total - 1, atProp)) : state.epoch === epoch ? state.at : 0;

  const step = cfg.steps[Math.min(at, total - 1)];
  const prev = at > 0 ? cfg.steps[at - 1] : undefined;
  const test = explain && !hidden ? conditionOf(step, cfg, at) : null;
  const printed = explain && prev && step.out.length > prev.out.length ? step.out.slice(prev.out.length) : "";
  // V15: the line that ran stays in sight inside the program (the player's bar is sticky: each line keeps a margin under it)
  useEffect(() => {
    if (!follow) return;
    const li = codeRef.current?.querySelector<HTMLElement>(".learning-trace-line.is-current");
    if (li && typeof li.scrollIntoView === "function") li.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [follow, at, step.line]);
  const go = (n: number) => {
    const next = Math.max(0, Math.min(total - 1, n));
    setState({ at: next, epoch });
    onStep?.(next + 1, total);
  };
  // V11: a static field that refers to a structure names it too («Program.items»), as a variable of a method below the running one;
  // V9: the extras (grids, texts, place values) of rich traces only (a course trace has none of it)
  const { scene, extra } = stepScene(step, cfg);
  // CE4a: one move of the player's walk → the parts that moved slide (never while the step is covered: it slides when revealed)
  const rootRef = useRef<HTMLDivElement>(null);
  const walked = walk && !hidden && walk.from !== at && walk.from >= 0 && walk.from < total ? walk.from : null;
  const from = motion ? walked : null;
  useStepTweens(rootRef, from === null || !walk ? null : { id: walk.id + ":" + from + ">" + at, ms: walk.ms, of: () => tweensOf(cfg.steps[from], step, cfg) });
  // CE4b: what moved, in words (with or without motion); a method that returned leaves as a fading frame (motion only)
  const said = useMemo(() => (walked === null ? [] : motionSentences(cfg.steps[walked], step, cfg)), [walked, step, cfg]);
  const left = from === null ? null : frameLeft(cfg.steps[from], step);
  const gone = useMemo(() => (from === null ? null : chainGone(cfg.steps[from], step, cfg)), [from, step, cfg]);   // CE4c M8
  const indents = useMemo(() => lineIndents(cfg.lines), [cfg.lines]);
  const codeRef = useRef<HTMLOListElement>(null);
  const glideId = from === null || !walk ? null : walk.id + ":" + from + ">" + at;
  useLayoutEffect(() => {   // CE4c M15: the program counter glides from the line that ran before
    if (from === null || !walk) return;
    const a = glideLine(codeRef.current, cfg.steps[from].line, walk.ms);
    return () => a?.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glideId]);
  const tag = (t: string) => (motion ? t : undefined);   // the parts' keys: the player only (the course's markup is unchanged)
  const diagram = heap && !hidden ? heap(step, prev, new Map(scene.rows.map(r => [r.id, r.marks]))) : null;   // V10
  const rows = diagram ? scene.rows.filter(r => !diagram.drawn.has(r.id)) : scene.rows;
  const maps = diagram ? scene.maps.filter(m => !diagram.drawn.has(m.id)) : scene.maps;
  const moves = motion ? motionOf(prev, step) : null;
  const fresh = motion ? freshOf(prev, step) : null;
  // with motion a stack / queue drawing is a new element at every step, so its entry / exit animation starts again (the course,
  // without motion, keeps one element and its short colour transition)
  const before = new Map((prev?.objs ?? []).map(o => [o.id, o]));
  const changed = (id: number) => !!prev && !same(before.get(id), step.objs.find(o => o.id === id));
  const byId = new Map(step.objs.map(o => [o.id, o]));
  const seen = useMemo(() => (visited ? treeWalkOf(cfg, at) : null), [visited, cfg, at]);
  /** What a name holds, in words (a reference says what it points at; the drawing shows it). */
  const told = (v: DsVal): string => {
    if (v.t === "v") return v.s;
    if (v.t === "null") return "null";
    if (v.t === "arr") return "{" + v.items.join(", ") + "}";
    if (v.t === "rec") return recText(v, told);   // V11
    const o: DsObj | undefined = byId.get(v.id);
    if (!o) return "?";
    if (o.k === "stack" || o.k === "queue") return (o.k === "stack" ? "راصّة [" : "دور [") + o.items.join(",") + "]";
    if (o.k === "array" || o.k === "set" || o.k === "map" || o.k === "grid") return o.type + " #" + o.id;   // V5 / V9: drawn beside, named by the variable
    return o.k === "obj" ? o.type + " #" + o.id : "خلية " + o.v;
  };
  const frames = step.frames.map((f, i) => ({ f, i })).reverse();   // the running method on top
  const flowDrawing = flow && !hidden ? flow(step, prev, cfg, told) : null;   // V12
  /** V11: a struct's value as a small box of its fields (a field that changed in this step is lit; a struct inside, a box inside). */
  const recBox = (v: Extract<DsVal, { t: "rec" }>, old: DsVal | undefined): ReactNode => {
    const was = old?.t === "rec" && old.type === v.type ? new Map(old.fields) : undefined;
    return (
      <span className="lab-rec" dir="ltr">
        <span className="lab-rec-type">{v.type}</span>
        {v.fields.map(([n, x]) => {
          const hot = !!prev && !!was && !same(was.get(n), x);
          return (
            <span key={n} className={"lab-rec-field" + (hot ? " is-changed" : "")}>
              <span className="lab-rec-name">{n}</span>
              {x.t === "rec" ? recBox(x, was?.get(n)) : <span className="lab-rec-value">{x.t === "ref" ? "→ " + told(x) : told(x)}</span>}
            </span>
          );
        })}
      </span>
    );
  };
  /** One variable (or static field): its type (V9), name, value, and «تغيّر» when this step changed it. */
  const varRow = (name: string, v: DsVal, old: DsVal | undefined, type?: string | null, key?: string) => {
    const moved = !!prev && !same(old, v);
    return (
      <li key={name} className={"learning-trace-var" + (moved ? " is-changed" : "")}>
        {type && <span className="lab-var-type" dir="ltr">{type}</span>}
        <span className="learning-trace-name" dir="ltr">{name}</span>
        {v.t === "rec" ? <span className="learning-trace-box is-rec" data-tween={key}>{recBox(v, old)}</span>
          : <span className={"learning-trace-box" + (v.t === "ref" ? " is-ref" : "")} dir={v.t === "ref" ? undefined : "ltr"} data-tween={key}>{v.t === "ref" ? "→ " + told(v) : told(v)}</span>}
        {moved && <span className="learning-trace-tag">تغيّر</span>}
        {moved && explain && old && (old.t === "v" || old.t === "null") && (v.t === "v" || v.t === "null") && (
          <span className="lab-var-was" data-testid="lab-var-was">كانت <bdi dir="ltr">{told(old)}</bdi></span>
        )}
      </li>
    );
  };
  /** Another call of the same method has variables of its own: it has no value «before» (course: `flow`; the visual run: the frame's `call`). */
  const sameCall = (frame: number) => prev?.frames[frame]?.name === step.frames[frame]?.name && prev?.frames[frame]?.call === step.frames[frame]?.call
    && cfg.flow?.calls[at - 1]?.[frame] === cfg.flow?.calls[at]?.[frame];
  const was = (frame: number, name: string) => (sameCall(frame) ? prev?.frames[frame]?.vars.find(p => p[0] === name)?.[1] : undefined);
  const drawings = scene.stacks.length + scene.queues.length + scene.chains.length + scene.trees.length + rows.length + maps.length
    + extra.grids.length + extra.texts.length + extra.places.length;

  return (
    <div ref={rootRef} className="learning-trace learning-ds">
      {cfg.given && <p className="learning-ds-given"><span className="learning-trace-label">المعطى:</span> <Marked text={cfg.given} /></p>}
      {controls && <div className="learning-trace-controls">
        <button type="button" className="learning-trace-btn" onClick={() => go(at - 1)} disabled={at === 0}>الخطوة السابقة</button>
        <button type="button" className="learning-trace-btn is-next" onClick={() => go(at + 1)} disabled={at === total - 1}>الخطوة التالية</button>
        <span className="learning-trace-counter">الخطوة <span dir="ltr">{at + 1} / {total}</span></span>
        {total > 12 && (
          <input type="range" className="learning-trace-slider" dir="ltr" min={1} max={total} value={at + 1} aria-label="انتقل إلى الخطوة"
            aria-valuetext={"الخطوة " + (at + 1) + " من " + total} onChange={e => go(Number(e.target.value) - 1)} />
        )}
      </div>}
      <p className={"learning-trace-note" + (step.error ? " learning-ds-error" : "")} role="status" aria-live="polite">
        {step.line > 0 && <span className="learning-trace-noteline">{place(step.line).file ? lineWords(place, step.line) : <>السطر <span dir="ltr">{step.line}</span></>}: </span>}
        <Marked text={step.note || "ننفّذ السطر."} />
      </p>
      {said.length > 0 && (
        <p className="lab-trace-moved" role="status" aria-live="polite" data-testid="lab-trace-moved">
          <span className="learning-trace-label">ما تغيّر:</span> {said.join(" ")}
        </p>
      )}
      {test && (
        <p className={"lab-test " + (test.value ? "is-true" : "is-false")} data-testid="lab-trace-test">
          <span className="learning-trace-label">الشرط:</span> <code dir="ltr">{test.text}</code>
          {test.withValues && <> <span aria-hidden="true">←</span> <span className="lab-test-label">بالقيم:</span> <code dir="ltr">{test.withValues}</code></>}
          {" "}<span aria-hidden="true">←</span> <strong className="lab-test-verdict">{test.value ? "صحيح ✓" : "غير صحيح ✗"}</strong>
        </p>
      )}
      {explain && step.error && errorText && <p className="lab-error" role="alert" data-testid="lab-trace-error"><strong>خطأ أثناء التشغيل في {place(step.line).file ? lineWords(place, step.line) : <>السطر <bdi dir="ltr">{step.line}</bdi></>}:</strong> {errorText}</p>}
      {step.evals && !hidden && (
        <section className="lab-evals" aria-label="قيم التعابير في هذه الخطوة">
          <span className="learning-trace-label">قيم التعابير:</span>
          <ul className="lab-evals-list">
            {step.evals.map(([e, v], k) => <li key={k} className="lab-eval" dir="ltr"><code>{e}</code> → <strong>{v}</strong></li>)}
          </ul>
        </section>
      )}
      <div className="learning-trace-grid">
        <ol ref={codeRef} className="learning-trace-code is-whole" dir="ltr" tabIndex={0} aria-label="البرنامج">
          {cfg.lines.map((l, i) => {
            const current = i + 1 === step.line;
            // CE10b: a program of several files is listed file by file, each line with its number IN its file (none: a line the join added)
            const at = place(i + 1), prevFile = i > 0 ? place(i).file : null;
            const head = at.file && at.line !== null && at.file !== prevFile
              ? <li key={"f" + i} className="learning-trace-filehead" data-testid="lab-trace-filehead">{at.file}</li> : null;
            const no = at.line;   // one program: its own number
            return [head,
              <li key={i} className={"learning-trace-line" + (current ? " is-current" : "") + (current && step.error && explain ? " is-error" : "")} aria-current={current ? "step" : undefined}>
                {onToggleBreakpoint && no !== null ? (
                  <button type="button" className={"learning-trace-lineno is-toggle" + (breakpoints?.has(i + 1) ? " is-break" : "")} aria-pressed={!!breakpoints?.has(i + 1)}
                    aria-label={"نقطة توقّف على " + (at.file ? lineWords(place, i + 1) : "السطر " + (i + 1))} onClick={() => onToggleBreakpoint(i + 1)}>{no}</button>
                ) : <span className="learning-trace-lineno" aria-hidden="true">{no ?? ""}</span>}
                <code className="learning-trace-linecode" style={{ marginInlineStart: indents[i] }}>{codeLine(l.trimStart(), true)}</code>
                {current && motion && <span className="lab-pc" aria-hidden="true" />}
                {current && <span className="learning-trace-sr">(السطر الذي نُفّذ الآن)</span>}
              </li>];
          })}
        </ol>
        <div className="learning-trace-state">
          {cfg.stdin !== undefined && (
            <p className="learning-trace-stdin"><span className="learning-trace-label">المدخلات:</span> <span dir="ltr">{cfg.stdin.split("\n").join(" ")}</span></p>
          )}
          {hidden ? (
            <section className="learning-ds-structures lab-trace-guess" aria-label="مباني المعطيات" data-testid="lab-trace-guess">
              <h4 className="learning-trace-heading">مباني المعطيات والمتغيّرات الآن</h4>
              <p className="lab-trace-guess-ask">تغيّرت المباني في هذه الخطوة. توقّعوا كيف أصبحت، ثم اكشفوا.</p>
              <button type="button" className="learning-trace-btn is-next" onClick={onReveal}>اكشف</button>
            </section>
          ) : drawings > 0 && (
            <section className="learning-ds-structures" aria-label="مباني المعطيات">
              <h4 className="learning-trace-heading">مباني المعطيات الآن</h4>
              <div className="learning-ds-row">
                {scene.stacks.map(s => <StackDrawing key={motion ? s.id + ":" + at : s.id} items={s.items} labels={s.labels} changed={changed(s.id)} motion={moves?.get(s.id)} tag={tag(tweenTag.stack(s.id))} />)}
                {scene.queues.map(q => <QueueDrawing key={motion ? q.id + ":" + at : q.id} items={q.items} labels={q.labels} changed={changed(q.id)} motion={moves?.get(q.id)} tag={tag(tweenTag.queue(q.id))} />)}
              </div>
              {(extra.places.length > 0 || extra.texts.length > 0 || extra.grids.length > 0) && (
                <div className="learning-ds-row">
                  {extra.places.map(p => <PlaceValueDrawing key={p.name + p.base} name={p.name} base={p.base} value={p.value} digits={p.digits} hot={p.hot} />)}
                  {extra.texts.map(t => <RowDrawing key={"s" + t.name} kind="string" type="string" items={t.chars} labels={[{ name: t.name }]} indexed marks={t.marks} tag={tag(tweenTag.text(t.name))} />)}
                  {extra.grids.map(g => <GridDrawing key={g.id} type={g.type} rows={g.rows} labels={g.labels} mark={g.mark} />)}
                </div>
              )}
              {(rows.length > 0 || maps.length > 0) && (
                <div className="learning-ds-row">
                  {rows.map(r => <RowDrawing key={r.id} kind={r.k} type={r.type} items={r.items} labels={r.labels} indexed={r.indexed} marks={r.marks} tag={tag(tweenTag.row(r.id))} />)}
                  {maps.map(m => <MapDrawing key={m.id} type={m.type} keys={m.keys} items={m.items} labels={m.labels} />)}
                </div>
              )}
              {scene.chains.map((c, i) => <ChainDrawing key={"c" + i} cells={c.nodes.map(n => ({ key: n.id, v: n.v, labels: n.labels, hi: changed(n.id), fresh: fresh?.has(n.id) }))} end={c.end} join={c.join} tag={tag(tweenTag.chain(i))} gone={gone?.get(i)} />)}
              {scene.trees.map((t, i) => <TreeDrawing key={"t" + i} cells={t.nodes.map(n => ({ key: n.id, v: n.v, x: n.x, depth: n.depth, parent: n.parent, labels: n.labels, hi: changed(n.id), fresh: fresh?.has(n.id), walk: seen?.path.includes(n.id) ? "path" : seen?.seen.has(n.id) ? "seen" : undefined }))} tag={tag(tweenTag.tree(i))} />)}
              {seen && seen.path.length > 0 && (
                <p className="learning-ds-walk" data-testid="ds-tree-walk">
                  <span className="learning-trace-label">المسار إلى الخلية الحالية:</span> <bdi dir="ltr">{seen.path.map(id => (byId.get(id) as { v?: string } | undefined)?.v ?? "?").join(" → ")}</bdi>
                  {" · "}<span className="learning-trace-label">خلايا وصلنا إليها:</span> <bdi dir="ltr">{seen.seen.size}</bdi>
                </p>
              )}
            </section>
          )}
          {!hidden && <section className="learning-trace-memory" aria-label="المتغيّرات">
            <h4 className="learning-trace-heading">{step.frames.length > 1 ? "مكدّس الاستدعاءات والمتغيّرات" : "المتغيّرات"}</h4>
            {left && walk && (   // CE4b M12: the method that just returned, fading out above the frame it returned to
              <div key={"left:" + walk.id} className="learning-trace-frame lab-frame-leaving" style={{ animationDuration: walk.ms + "ms" }} aria-hidden="true" data-testid="lab-frame-leaving">
                <p className="learning-trace-framename"><span dir="ltr">{left.name}</span>{left.ret !== undefined && <> ↩ <bdi dir="ltr">{left.ret}</bdi></>}</p>
              </div>
            )}
            {frames.map(({ f, i }) => (
              <div key={i} className={"learning-trace-frame" + (i === step.frames.length - 1 ? " is-top" : "")} data-tween={tag(tweenTag.frame(i))}>
                <p className="learning-trace-framename"><span dir="ltr">{f.name}</span>{step.frames.length > 1 && i === step.frames.length - 1 ? " — تعمل الآن" : ""}</p>
                {f.vars.length === 0 ? <p className="learning-trace-none">لا متغيرات</p> : (
                  <ul className="learning-trace-vars">
                    {f.vars.map(([name, v], j) => varRow(name, v, was(i, name), f.types?.[j], tag(tweenTag.value(i, name))))}
                  </ul>
                )}
              </div>
            ))}
            {step.statics?.map(t => {   // V11: the static fields of the writer's types (the visual run only)
              const before = prev?.statics?.find(x => x.name === t.name);
              return (
                <div key={"static:" + t.name} className="learning-trace-frame lab-statics">
                  <p className="learning-trace-framename"><span dir="ltr">{t.name}</span> — الحقول الثابتة</p>
                  <ul className="learning-trace-vars">
                    {t.vars.map(([name, v]) => varRow(name, v, before ? before.vars.find(p => p[0] === name)?.[1] : v))}
                  </ul>
                </div>
              );
            })}
          </section>}
          {!hidden && !diagram && scene.objects.length > 0 && (
            <section className="learning-trace-heap" aria-label="الكائنات">
              <h4 className="learning-trace-heading">الكائنات</h4>
              {scene.objects.map(o => (
                <div key={o.id} className="learning-trace-object">
                  <p className="learning-trace-framename" dir="ltr">#{o.id} {o.type}</p>
                  <ul className="learning-trace-vars">
                    {o.fields.map(([name, v]) => (
                      <li key={name} className="learning-trace-var"><span className="learning-trace-name" dir="ltr">{name}</span><span className="learning-trace-box" dir={v.t === "ref" ? undefined : "ltr"}>{v.t === "ref" ? "→ " + told(v) : told(v)}</span></li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
          <section className="learning-trace-output" aria-label="الناتج">
            <h4 className="learning-trace-heading">الناتج</h4>
            <pre className="learning-trace-out" dir="ltr" tabIndex={0} role="region" aria-label="الناتج حتى الآن">{printed
              ? <>{step.out.slice(0, step.out.length - printed.length)}<mark key={at} className={"lab-out-new" + (from === at - 1 ? " is-fresh" : "")} data-testid="lab-trace-printed">{printed}</mark></>
              : step.out || " "}</pre>
            {printed && <p className="lab-out-note">المظلَّل طُبع في هذه الخطوة.</p>}
          </section>
        </div>
      </div>
      {flowDrawing && (   // V12: the methods running now, drawn (while a method called another)
        <section className="learning-trace-heap lab-flow-section" aria-label="الاستدعاءات">
          <h4 className="learning-trace-heading">العمليات والدوال الآن</h4>
          {flowDrawing}
        </section>
      )}
      {diagram && (   // V10: under the program and its state, the whole width — a diagram of several columns needs it
        <section className="learning-trace-heap lab-og-section" aria-label="الكائنات">
          <h4 className="learning-trace-heading">الكائنات</h4>
          {diagram.node}
        </section>
      )}
    </div>
  );
}
