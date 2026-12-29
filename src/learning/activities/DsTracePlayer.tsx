import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import DsTraceView, { type DsWalk } from "./DsTraceView";
import type { DsTrace } from "./ds";
import { changesStructures, PLAY_SPEEDS, walkMs } from "./dsMotion";
import { lineQuestion, withCalls, type LineQuestion } from "./dsWalk";
import { Marked } from "./DsDraw";
import { callTreeOf, type RefName } from "../../studentTools/callTree";
import CallTreeView from "../../studentTools/CallTreeView";
import { traceKey } from "../../studentTools/traceInsights";
import { usePrefersReducedMotion } from "../../ui/usePrefersReducedMotion";
import { oneOf, useDevicePref } from "../../ui/devicePrefs";
import "../../studentTools/labTrace.css";

/**
 * DS2 (docs/enterprise-ds2-visualizers.md) — the course's player of a recorded program: the page's own trace view (DsTraceView) driven by
 * run / pause, next / previous, from the start, a speed, «توقّع الخطوة التالية» and, for a recursive program, the tree of its calls.
 *   • Data only: every step was recorded by the authoring tool and proven against the real C# compiler; nothing here interprets C#.
 *   • A timer runs only between «تشغيل» and its end, a pause, a question or the unmount; nothing plays by itself.
 *   • The page never scrolls by itself, and no motion with prefers-reduced-motion.
 *   • Nothing is sent or stored but two device preferences (the speed, whether the call tree shows).
 */
type Speed = keyof typeof PLAY_SPEEDS;
const SPEEDS: [Speed, string][] = [["show", "بطيء جدًا"], ["slow", "بطيء"], ["normal", "عادي"], ["fast", "سريع"]];
type Asked = LineQuestion & { chosen?: number };
/** In the call tree a cell is called by its value, as in the drawing and the variables; never by the recorder's number. */
const cellName: RefName = (id, objs) => {
  const o = objs.find(x => x.id === id);
  return !o ? "؟" : o.k === "bin" || o.k === "node" ? "خلية " + o.v : o.k === "stack" ? "راصّة" : o.k === "queue" ? "دور" : o.type;
};

type Props = { cfg: DsTrace; epoch: number; onStep?: (step: number, of: number) => void;
  /** what goes under the player, for the run it shows now (the button «افتح في محرر C#») */ after?: (trace: DsTrace) => ReactNode };
export default function DsTracePlayer(props: Props) {
  return <Inputs key={props.epoch} {...props} />;   // the shell's reset: the first input, at the first step
}

/** «غيّر المعطى»: the same program on another recorded input (each one a run of its own, proven like the first). */
function Inputs({ cfg, epoch, onStep, after }: Props) {
  const [pick, setPick] = useState(0);
  const runs = [{ label: cfg.input ?? "", trace: cfg }, ...(cfg.cases ?? [])];
  const trace = runs[pick].trace;
  return (
    <>
      {runs.length > 1 && (
        <div className="ds-player-inputs" role="group" aria-label="غيّر المعطى">
          <span className="learning-trace-label">غيّر المعطى:</span>
          {runs.map((r, i) => <button key={i} type="button" className="learning-trace-btn" aria-pressed={i === pick} onClick={() => setPick(i)}><Marked text={r.label} /></button>)}
        </div>
      )}
      <Player key={pick} cfg={trace} epoch={epoch} onStep={onStep} />
      {after?.(trace)}
    </>
  );
}

function Player({ cfg, epoch, onStep }: { cfg: DsTrace; epoch: number; onStep?: (step: number, of: number) => void }) {
  const total = cfg.steps.length;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useDevicePref<Speed>("dsTraceSpeed", "slow", oneOf(SPEEDS.map(([k]) => k)));
  const [predict, setPredict] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [revealed, setRevealed] = useState<ReadonlySet<number>>(new Set());
  const [answers, setAnswers] = useState<ReadonlyMap<number, boolean>>(new Map());   // by step: the first answer counts, once
  const score = { right: [...answers.values()].filter(Boolean).length, of: answers.size };
  const [treePref, setTreePref] = useDevicePref<"on" | "off">("dsCallTree", "on", oneOf(["on", "off"] as const));
  const [walk, setWalk] = useState<DsWalk | null>(null);
  const moves = useRef(0);
  const motion = !usePrefersReducedMotion();

  const recursive = useMemo(() => withCalls(cfg), [cfg]);
  const tree = useMemo(() => (recursive && treePref === "on" ? callTreeOf(recursive, at, cellName) : null), [recursive, treePref, at]);
  const isLast = at >= total - 1;
  const hidden = predict && !revealed.has(at) && changesStructures(cfg, at);

  const show = useCallback((to: number, how: DsWalk | null) => {
    setWalk(how); setAt(to); setAsked(null);
    onStep?.(to + 1, total);
  }, [onStep, total]);
  /** One move forward: with «توقّع», a decision is asked first. true = moved. */
  const forward = useCallback((auto: boolean): boolean => {
    if (at >= total - 1) return false;
    const q = predict ? lineQuestion(cfg, at, at + 1) : null;
    if (q && !(asked && asked.to === q.to && asked.chosen !== undefined)) { setAsked(q); return false; }
    show(at + 1, { from: at, id: ++moves.current, ms: walkMs(auto, PLAY_SPEEDS[speed]) });
    return true;
  }, [at, total, predict, cfg, asked, show, speed]);

  // one tick = one move; it stops at the last step, at a question and at a covered step
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => {
      const moved = forward(true);
      if (!moved || at + 1 >= total - 1 || (predict && !revealed.has(at + 1) && changesStructures(cfg, at + 1))) setPlaying(false);
    }, PLAY_SPEEDS[speed]);
    return () => clearTimeout(t);
  }, [playing, speed, forward, at, total, predict, revealed, cfg]);

  const jump = (to: number) => { setPlaying(false); show(Math.max(0, Math.min(total - 1, to)), null); };
  const back = () => { if (at === 0) return; setPlaying(false); show(at - 1, { from: at, id: ++moves.current, ms: walkMs(false, PLAY_SPEEDS[speed]) }); };
  const next = () => { setPlaying(false); if (hidden) setRevealed(r => new Set(r).add(at)); forward(false); };
  const choose = (line: number) => {
    if (!asked || asked.chosen !== undefined) return;
    setAsked({ ...asked, chosen: line });
    setAnswers(m => (m.has(asked.to) ? m : new Map(m).set(asked.to, line === asked.right)));
  };
  const onKey = (e: KeyboardEvent) => {
    const k = traceKey(e, e.target);
    if (!k) return;
    e.preventDefault();
    if (k === "next") next(); else if (k === "prev") back(); else if (k === "first") jump(0); else if (k === "last") jump(total - 1);
    else if (k === "play") setPlaying(p => !p && !isLast);
  };

  return (
    <div className={"lab-trace ds-player" + (motion ? " has-motion" : "")}>
      <div className="lab-trace-bar is-nav learning-trace-controls ds-player-bar" role="toolbar" aria-label="التحكم بالتتبّع" onKeyDown={onKey}>
        <div className="lab-trace-row">
          <button type="button" className="learning-trace-btn is-play" aria-pressed={playing} disabled={!playing && isLast} onClick={() => setPlaying(p => !p)}>{playing ? "⏸ إيقاف مؤقّت" : "▶ تشغيل"}</button>
          <button type="button" className="learning-trace-btn" onClick={back} disabled={at === 0}>الخطوة السابقة</button>
          <button type="button" className="learning-trace-btn is-next" onClick={next} disabled={isLast}>الخطوة التالية</button>
          <button type="button" className="learning-trace-btn" onClick={() => jump(0)} disabled={at === 0}>من البداية</button>
          <span className="learning-trace-counter">الخطوة <span dir="ltr">{at + 1} / {total}</span></span>
          {total > 12 && (
            <input type="range" className="learning-trace-slider" dir="ltr" min={1} max={total} value={at + 1} aria-label="انتقل إلى الخطوة"
              aria-valuetext={"الخطوة " + (at + 1) + " من " + total} onChange={e => jump(Number(e.target.value) - 1)} />
          )}
        </div>
      </div>
      <div className="lab-trace-bar ds-player-options" role="group" aria-label="خيارات التتبّع">
        <label className="lab-trace-speed">السرعة
          <select value={speed} onChange={e => setSpeed(e.target.value as Speed)}>{SPEEDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
        </label>
        {total > 3 && <label className="lab-trace-check"><input type="checkbox" checked={predict} onChange={e => { setPredict(e.target.checked); setAsked(null); setRevealed(new Set()); setAnswers(new Map()); }} /> توقّع الخطوة التالية</label>}
        {recursive && <label className="lab-trace-check"><input type="checkbox" checked={treePref === "on"} onChange={e => setTreePref(e.target.checked ? "on" : "off")} /> شجرة الاستدعاءات</label>}
        {predict && score.of > 0 && <span className="learning-trace-counter" role="status">توقّعات صحيحة: <bdi dir="ltr">{score.right} / {score.of}</bdi></span>}
      </div>
      {asked && (
        <section className="lab-trace-guess ds-player-ask" aria-label="توقّع الخطوة التالية">
          <p className="lab-trace-guess-ask">{asked.back ? "انتهى الاستدعاء. إلى أي سطر يعود البرنامج؟" : "أي سطر ينفّذه البرنامج الآن؟"}</p>
          <div className="ds-player-options-list" role="group" aria-label="الأسطر">
            {asked.options.map(l => (
              <button key={l} type="button" className={"learning-trace-btn ds-player-line" + (asked.chosen === undefined ? "" : l === asked.right ? " is-right" : l === asked.chosen ? " is-wrong" : "")}
                aria-disabled={asked.chosen !== undefined} aria-pressed={asked.chosen === l} onClick={() => choose(l)}>
                <span className="ds-player-lineno">السطر {l}</span> <code dir="ltr">{(cfg.lines[l - 1] ?? "").trim() || " "}</code>
              </button>
            ))}
          </div>
          <div role="status" aria-live="polite">
            {asked.chosen !== undefined && (
              <p className={"ds-player-verdict " + (asked.chosen === asked.right ? "is-right" : "is-wrong")}>
                <strong>{asked.chosen === asked.right ? "✓ توقّع صحيح." : "✗ ليس هذا السطر. السطر الصحيح هو " + asked.right + "."}</strong> <Marked text={"السبب من الخطوة السابقة: " + (cfg.steps[at].note || "ننفّذ الأسطر بالترتيب.") + (asked.call ? " والسطر " + asked.right + " يستدعي `" + asked.call + "`، لذلك تعرض الخطوة التالية بداية هذا الاستدعاء." : "")} />
              </p>
            )}
          </div>
          <button type="button" className="learning-trace-btn is-next" onClick={() => show(asked.to, { from: at, id: ++moves.current, ms: walkMs(false, PLAY_SPEEDS[speed]) })}>{asked.chosen === undefined ? "أظهر الخطوة بلا توقّع" : "انتقل إلى الخطوة"}</button>
        </section>
      )}
      <DsTraceView cfg={cfg} epoch={epoch} at={at} controls={false} motion={motion} walk={walk} explain follow={false} visited={!!recursive}
        hidden={hidden} onReveal={() => setRevealed(r => new Set(r).add(at))} />
      {tree && tree.total > 1 && !hidden && (
        <section className="lab-trace-calls" aria-label="شجرة الاستدعاءات">
          <h4 className="learning-trace-heading">شجرة الاستدعاءات</h4>
          <p className="ds-player-legend">الملوّن: يعمل الآن · <span aria-hidden="true">⏳</span> ينتظر نتيجة · علامة <bdi dir="ltr">=</bdi> قيمة أعادها استدعاء انتهى.</p>
          <CallTreeView tree={tree} />
        </section>
      )}
    </div>
  );
}
