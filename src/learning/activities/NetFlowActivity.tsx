import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { arabicCount, type ArabicCountForms } from "../arabicCount";
import type { LearningActivityProps } from "./engine";
import { PLAY_SPEEDS } from "./dsMotion";
import { linkBetween, messageAt, readNetFlow, type NetFlowAsk, type NetFlowConfig, type NetFlowNode, type NetFlowStep } from "./netFlow";
import { isolateLtr } from "../../ui/ltrIsland";
import "./netLab.css";

/** Commands, addresses and field names inside an Arabic sentence keep their own direction. */
const STEPS: ArabicCountForms = { zero: "بلا خطوات", one: "خطوة واحدة", two: "خطوتان", few: "{n} خطوات", many: "{n} خطوة", other: "{n} خطوة" };
const LTR = /[A-Za-z0-9*/](?:(?:[A-Za-z0-9*.:/_#>=+ −-]|\([a-z-]+\))*[A-Za-z0-9*#>])?/g;
const say = (text: string) => isolateLtr(text, LTR);

/**
 * NET4 (docs/enterprise-net4-simulators.md) — `simulation / net-flow / v1`, «تتبّع الرزمة»: a message moves through a drawn network one
 * step at a time. The learner picks a case (one that works, one with a fault), runs it alone or by hand, may be asked to predict the next
 * step first, and reads at each step what happened, why, and which fields of the message changed. A case with a fault ends with its
 * repair. Data only; a timer runs only between «تشغيل» and its end, a pause or a question; nothing is stored, sent or marked.
 */
type Speed = "slow" | "normal" | "fast";
const SPEEDS: [Speed, string][] = [["slow", "بطيء"], ["normal", "عادي"], ["fast", "سريع"]];
/** A step of the network is read, not only seen: three times a program step's pace. */
const stepMs = (s: Speed) => PLAY_SPEEDS[s] * 8;
type Run = { epoch: number; scenario: number; at: number; playing: boolean; asked: boolean; chosen: number | null; answers: ReadonlyMap<string, boolean> };
const begin = (epoch: number, scenario = 0, answers: Run["answers"] = new Map()): Run => ({ epoch, scenario, at: -1, playing: false, asked: false, chosen: null, answers });

export default function NetFlowActivity({ block, commands, emit, reducedMotion }: LearningActivityProps) {
  const cfg = useMemo(() => readNetFlow(block.config), [block.config]);
  const [kept, setRun] = useState<Run>(() => begin(commands.reset));
  const [speed, setSpeed] = useState<Speed>("normal");
  const [predict, setPredict] = useState(true);
  const run = kept.epoch === commands.reset ? kept : begin(commands.reset);
  const steps = useMemo(() => cfg?.scenarios[run.scenario]?.steps ?? [], [cfg, run.scenario]);
  const last = steps.length - 1;
  const waiting = run.asked && run.chosen === null;

  useEffect(() => {
    if (!run.playing || waiting || run.at >= last) return;
    const t = setTimeout(() => setRun(forward(run, steps, predict)), run.at < 0 ? 0 : stepMs(speed));
    return () => clearTimeout(t);
  }, [run, steps, last, waiting, predict, speed]);

  if (!cfg) return <p className="learning-activity-note" role="note">هذه المحاكاة غير متوفرة حاليًا.</p>;
  const scenario = cfg.scenarios[run.scenario];
  const step = run.at >= 0 ? steps[run.at] : undefined;
  const next = steps[run.at + 1];
  const done = run.at === last;
  const right = [...run.answers.values()].filter(Boolean).length;
  const go = (to: Run, name: string) => { setRun(to); emit({ type: "interaction", activityId: block.id, name, detail: { scenario: scenario.id, step: to.at + 1 } }); };
  const answer = (i: number) => {
    const key = scenario.id + ":" + (run.at + 1);
    go({ ...run, chosen: i, playing: false, answers: run.answers.has(key) ? run.answers : new Map(run.answers).set(key, i === next!.ask!.answer) }, "net-flow-predict");
  };

  return (
    <div className="netlab" dir="rtl">
      {cfg.scenarios.length > 1 && (
        <div className="netlab-row" role="group" aria-label="اختر الحالة">
          {cfg.scenarios.map((s, i) => (
            <button key={s.id} type="button" className="learning-trace-btn" aria-pressed={i === run.scenario} onClick={() => go(begin(commands.reset, i, run.answers), "net-flow-scenario")}>{s.label}</button>
          ))}
        </div>
      )}
      <Drawing cfg={cfg} step={step} still={reducedMotion} label={block.title} beat={run.scenario + ":" + run.at} />

      <div className="netlab-row" role="group" aria-label="التحكم بالمحاكاة">
        <button type="button" className="learning-trace-btn is-next" disabled={done || waiting} onClick={() => go({ ...run, playing: !run.playing }, "net-flow-play")}>{run.playing ? "إيقاف مؤقت" : "تشغيل"}</button>
        <button type="button" className="learning-trace-btn" disabled={run.at < 0} onClick={() => go({ ...run, at: run.at - 1, playing: false, asked: false, chosen: null }, "net-flow-back")}>السابق</button>
        <button type="button" className="learning-trace-btn is-next" disabled={done || waiting} onClick={() => go({ ...forward(run, steps, predict), playing: false }, "net-flow-next")}>التالي</button>
        <button type="button" className="learning-trace-btn" disabled={run.at < 0 && !run.asked} onClick={() => go(begin(commands.reset, run.scenario, run.answers), "net-flow-restart")}>من البداية</button>
        <span className="learning-trace-counter">{run.at < 0 ? arabicCount(steps.length, STEPS) : `الخطوة ${run.at + 1} من ${steps.length}`}</span>
      </div>
      <div className="netlab-row">
        <label className="learning-trace-speed">السرعة
          <select value={speed} onChange={e => setSpeed(e.target.value as Speed)}>{SPEEDS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select>
        </label>
        {cfg.scenarios.some(s => s.steps.some(t => t.ask)) && (
          <label className="learning-trace-check"><input type="checkbox" checked={predict} onChange={e => { setPredict(e.target.checked); if (waiting) setRun({ ...run, asked: false }); }} /> اسألني قبل الخطوة</label>
        )}
        {run.answers.size > 0 && <span className="learning-trace-counter">توقّعات صحيحة: {right} من {run.answers.size}</span>}
      </div>

      <div aria-live="polite">{run.asked && next?.ask && <Question ask={next.ask} chosen={run.chosen} onChoose={answer} title="توقّع: ماذا يحدث الآن؟" />}</div>

      <div aria-live={run.playing ? "off" : "polite"}>
        {step ? <StepView key={run.at} steps={steps} at={run.at} /> : !run.asked && <p className="learning-trace-note">اضغط «التالي» لتتقدّم خطوة خطوة، أو «تشغيل» لتراها وحدها.</p>}
        {done && scenario.repair && (
          <div className="netlab-repair">
            <p><strong>ما نراه:</strong> {say(scenario.repair.symptom)}</p>
            <p><strong>السبب:</strong> {say(scenario.repair.cause)}</p>
            <p><strong>التصحيح:</strong></p>
            <pre dir="ltr" tabIndex={0} aria-label="أوامر التصحيح"><code>{scenario.repair.commands.join("\n")}</code></pre>
            <p><strong>كيف نتحقّق؟</strong> {say(scenario.repair.check)}</p>
          </div>
        )}
      </div>
      {done && cfg.challenge && <Challenge key={commands.reset + ":" + run.scenario} ask={cfg.challenge} />}
      <p className="netlab-limits">محاكاة تعليمية مبسّطة، وليست جهاز Cisco حقيقيًا.{cfg.limits ? <> {say(cfg.limits)}</> : null}</p>
    </div>
  );
}

/** One move forward: a question first when the learner wants it, else the step itself. */
function forward(run: Run, steps: readonly NetFlowStep[], predict: boolean): Run {
  const next = steps[run.at + 1];
  if (!next) return { ...run, playing: false };
  if (predict && next.ask && !run.asked) return { ...run, asked: true, chosen: null };
  return { ...run, at: run.at + 1, asked: false, chosen: null, playing: run.playing && run.at + 1 < steps.length - 1 };
}

function Question({ ask, chosen, onChoose, title }: { ask: NetFlowAsk; chosen: number | null; onChoose: (i: number) => void; title: string }) {
  const ok = chosen === ask.answer;
  return (
    <div className="learning-trace-predict" role="group" aria-label={title}>
      <p className="learning-trace-predict-line"><strong>{title}</strong></p>
      <p className="learning-trace-predict-line">{say(ask.question)}</p>
      <div className="netlab-options">
        {ask.options.map((o, i) => <button key={i} type="button" className="learning-trace-btn" aria-pressed={chosen === i} aria-disabled={chosen !== null} onClick={() => { if (chosen === null) onChoose(i); }}>{say(o)}</button>)}
      </div>
      <div aria-live="polite">
        {chosen !== null && <p className={"learning-trace-said " + (ok ? "is-right" : "is-wrong")}><strong>{ok ? "صحيح." : "غير صحيح."}</strong> {!ok && <>الجواب: {say(ask.options[ask.answer])}. </>}{say(ask.why)}</p>}
      </div>
    </div>
  );
}

function Challenge({ ask }: { ask: NetFlowAsk }) {
  const [chosen, setChosen] = useState<number | null>(null);
  return <Question ask={ask} chosen={chosen} onChoose={setChosen} title="تحدٍّ" />;
}

function StepView({ steps, at }: { steps: readonly NetFlowStep[]; at: number }) {
  const step = steps[at], { message, fields } = messageAt(steps, at);
  return (
    <div className="netlab-step">
      <p className="learning-trace-note">{say(step.note)}</p>
      {step.end && <p className={"netlab-end is-" + step.end}>{step.end === "delivered" ? "✓ تمّ بنجاح" : "✕ لم ينجح"}</p>}
      <div className="netlab-panels">
        {fields.length > 0 && (
          <div className="netlab-scroll" role="region" aria-label="حقول الرسالة" tabIndex={0}>
            <table className="netlab-table"><caption>{message ? <>الرسالة: <bdi>{message}</bdi></> : "الرسالة"}</caption><tbody>
              {fields.map(f => <tr key={f.name} className={f.changed ? "is-changed" : undefined}><th scope="row" dir={/^[A-Za-z]/.test(f.name) ? "ltr" : "rtl"}>{f.name}</th><td dir="ltr">{f.value}</td><td>{f.changed ? "تغيّر" : ""}</td></tr>)}
            </tbody></table>
          </div>
        )}
        {step.table && (
          <div className="netlab-scroll" role="region" aria-label={step.table.title} tabIndex={0}>
            <table className="netlab-table"><caption>{step.table.title}</caption>
              <thead><tr>{step.table.headers.map((h, i) => <th key={i} scope="col"><bdi>{h}</bdi></th>)}</tr></thead>
              <tbody>{step.table.rows.map((r, i) => <tr key={i} className={i === step.table!.mark ? "is-changed" : undefined}>{r.map((c, j) => <td key={j}><bdi>{c}</bdi>{j === 0 && i === step.table!.mark ? " ◀" : ""}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

const HALF = { w: 32, h: 15 };
function Drawing({ cfg, step, still, label, beat }: { cfg: NetFlowConfig; step?: NetFlowStep; still: boolean; label: string; beat: string }) {
  const at = new Map(cfg.nodes.map(n => [n.id, n]));
  const active = new Set(step?.to?.map(t => linkBetween(cfg, step.at, t)));
  const words = step ? (step.to?.length ? `من ${at.get(step.at)!.label} إلى ${step.to.map(t => at.get(t)!.label).join(" و")}` : `عند ${at.get(step.at)!.label}`) : "";
  return (
    <figure className="netlab-figure">
      <svg className="netlab-svg" viewBox={`0 0 360 ${cfg.height}`} role="img" aria-label={label + (words ? ": " + words : "")}>
        {cfg.zones?.map((z, i) => <g key={i}><rect className="netlab-zone" x={z.x} y={z.y} width={z.w} height={z.h} rx="10" /><text className="netlab-zonelabel" x={z.x + z.w / 2} y={z.y + 13} textAnchor="middle">{z.label}</text></g>)}
        {cfg.links.map((l, i) => <Link key={i} a={at.get(l.a)!} b={at.get(l.b)!} link={l} on={active.has(l)} />)}
        {cfg.nodes.map(n => <Device key={n.id} n={n} on={step?.at === n.id} reached={!!step?.to?.includes(n.id)} dropped={step?.end === "dropped" && step.at === n.id} />)}
        {step?.to?.map(t => <Packet key={beat + t} from={at.get(step.at)!} to={at.get(t)!} still={still} />)}
      </svg>
      <figcaption className="netlab-where">{words || "الشبكة قبل الإرسال"}</figcaption>
    </figure>
  );
}

function Link({ a, b, link, on }: { a: NetFlowNode; b: NetFlowNode; link: NetFlowConfig["links"][number]; on: boolean }) {
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
  /** where the line leaves the box, then a little further: the port's place, beside the line */
  const edge = Math.min(Math.abs(ux) > 0.001 ? HALF.w / Math.abs(ux) : 1e9, Math.abs(uy) > 0.001 ? HALF.h / Math.abs(uy) : 1e9);
  const port = (n: NetFlowNode, dir: 1 | -1, name = "") => ({ x: n.x + dir * ux * (edge + Math.max(17, name.length * 3 + 4)) + (Math.abs(uy) > 0.7 ? 18 : 0), y: n.y + dir * uy * (edge + 9) + (Math.abs(uy) > 0.7 ? 4 : -5) });
  const pa = port(a, 1, link.aPort), pb = port(b, -1, link.bPort);
  return (
    <g>
      <line className={"netlab-link" + (link.kind ? " is-" + link.kind : "") + (on ? " is-on" : "")} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      {link.aPort && <text className="netlab-port" x={pa.x} y={pa.y} textAnchor="middle">{link.aPort}</text>}
      {link.bPort && <text className="netlab-port" x={pb.x} y={pb.y} textAnchor="middle">{link.bPort}</text>}
      {link.label && <text className="netlab-port is-label" x={(a.x + b.x) / 2 - (Math.abs(uy) > 0.7 ? 26 : 0)} y={(a.y + b.y) / 2 + (Math.abs(uy) > 0.7 ? 4 : 14)} textAnchor="middle">{link.label}</text>}
    </g>
  );
}

function Device({ n, on, reached, dropped }: { n: NetFlowNode; on: boolean; reached: boolean; dropped: boolean }) {
  const round = n.kind === "router" || n.kind === "cloud";
  return (
    <g className={"netlab-device is-" + n.kind + (on ? " is-on" : "") + (reached ? " is-reached" : "")}>
      <rect className="netlab-box" x={n.x - HALF.w} y={n.y - HALF.h} width={HALF.w * 2} height={HALF.h * 2} rx={round ? HALF.h : 4} />
      <text className="netlab-name" x={n.x} y={n.y + 4} textAnchor="middle">{n.label}</text>
      {n.sub?.map((s, i) => <text key={i} className="netlab-sub" x={n.x} y={n.y + HALF.h + 12 + i * 12} textAnchor="middle">{s}</text>)}
      {dropped && <text className="netlab-cross" x={n.x + HALF.w - 2} y={n.y - HALF.h + 4} textAnchor="middle">✕</text>}
    </g>
  );
}

/** The message: an envelope that travels the link; with reduced motion it stands at the middle of the link. */
function Packet({ from, to, still }: { from: NetFlowNode; to: NetFlowNode; still: boolean }) {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  return (
    <g className={"netlab-packet" + (still ? "" : " is-moving")} style={still ? undefined : { "--fx": `${from.x}px`, "--fy": `${from.y}px`, "--tx": `${from.x + (to.x - from.x) * 0.62}px`, "--ty": `${from.y + (to.y - from.y) * 0.62}px` } as CSSProperties}
      transform={still ? `translate(${mid.x} ${mid.y})` : undefined}>
      <rect x="-9" y="-6" width="18" height="12" rx="2" /><path d="M-9 -6 L0 1 L9 -6" />
    </g>
  );
}
