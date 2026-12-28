import { useId, useMemo, useState } from "react";
import type { LearningActivityProps } from "./engine";
import RichTextRenderer from "../reader/RichTextRenderer";
import { edgeKey, gridLayout, runAutomaton, type FaMachine } from "./automaton";
import { partialMachine, readBuildConfig, type BuildCompare, type BuildConfig } from "./automatonBuild";
import { buildScene, type Scene } from "./automatonScene";
import { Diagram } from "./automatonDiagram";
import { AutomatonPlayer } from "./AutomatonPlayer";
import "./automatonBuild.css";

/**
 * EDU-05 (docs/enterprise-edu05-aa-lesson.md) — `simulation / automaton-build / v1`: «نبني الآلة معًا».
 *
 * A finite automaton is built one decision at a time: each step adds its states and arrows to the drawing (the drawing keeps one
 * layout, so nothing already drawn moves) and to the transition table, where a missing arrow stays «؟». A step may ask first where its
 * arrow goes («توقّع»); the arrow is drawn after an answer or after «أظهر الجواب», with the reason either way. Once built, the machine
 * runs on words (the lessons' own player) and may be set beside a common mistake, both run on the same words.
 * It teaches; it marks nothing, stores nothing and sends nothing. No timers. The shell's «إعادة تعيين» starts again.
 */
export default function AutomatonBuildActivity({ block, commands, emit, reducedMotion }: LearningActivityProps) {
  const cfg = useMemo(() => readBuildConfig(block.config), [block.config]);
  if (!cfg) return <p className="learning-automaton-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  return <Builder key={commands.reset} cfg={cfg} blockId={block.id} emit={emit} reducedMotion={reducedMotion} />;
}

/** The answer given to a step's question: the state chosen, or null when the learner asked to see it. */
type Answers = Record<number, string | null>;

function Builder({ cfg, blockId, emit, reducedMotion }: { cfg: BuildConfig; blockId: string; emit: LearningActivityProps["emit"]; reducedMotion: boolean }) {
  const ids = "eb-fb-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [comparing, setComparing] = useState(false);
  const scene = useMemo(() => buildScene(cfg.machine, gridLayout(cfg.machine, cfg.layout)), [cfg]);
  const total = cfg.steps.length;
  const step = cfg.steps[at];
  const waiting = step.ask !== undefined && !(at in answers);
  const machine = useMemo(() => partialMachine(cfg, waiting ? at : at + 1), [cfg, at, waiting]);
  const shownEdges = new Set(machine.transitions.map(t => edgeKey(t.from, t.to)));
  const drawing: Scene = { ...scene, edges: scene.edges.filter(x => shownEdges.has(x.e.key)) };
  const now = waiting ? { active: [step.ask!.from], used: [] }
    : { active: step.states.length ? step.states : [...new Set(step.transitions.map(t => t.from))], used: step.transitions.map(t => edgeKey(t.from, t.to)) };
  const last = at === total - 1;

  const go = (n: number) => {
    setAt(n);
    emit({ type: "interaction", activityId: blockId, name: "automaton-build-step", detail: { step: n + 1, of: total } });
  };
  const answer = (choice: string | null) => {
    setAnswers({ ...answers, [at]: choice });
    emit({ type: "interaction", activityId: blockId, name: "automaton-build-predict", detail: { step: at + 1, right: choice === step.ask!.to } });
  };
  const chosen = answers[at];

  return (
    <div className="learning-autobuild" data-reduced-motion={reducedMotion ? "true" : "false"}>
      <div className="learning-automaton-controls">
        <button type="button" className="learning-automaton-btn" onClick={() => go(0)} disabled={at === 0}>ابدأ البناء من جديد</button>
        <button type="button" className="learning-automaton-btn" onClick={() => go(at - 1)} disabled={at === 0}>خطوة البناء السابقة</button>
        <button type="button" className="learning-automaton-btn is-next" onClick={() => go(at + 1)} disabled={last || waiting} aria-describedby={waiting ? ids + "-ask" : undefined}>خطوة البناء التالية</button>
        <span className="learning-automaton-counter">خطوة البناء {at + 1} من {total}</span>
      </div>

      <section className="learning-autobuild-step" aria-live="polite">
        <h4 className="learning-autobuild-title">{step.title}</h4>
        {step.ask && (
          <div className="learning-autobuild-ask" role="group" aria-labelledby={ids + "-ask"}>
            <p id={ids + "-ask"} className="learning-autobuild-question">توقّع: نحن في <bdi dir="ltr">{step.ask.from}</bdi> وقرأنا <bdi dir="ltr">{step.ask.symbol}</bdi>. إلى أي حالة ننتقل؟</p>
            <div className="learning-autobuild-choices">
              {machine.states.map(s => (
                <button key={s} type="button" dir="ltr" className={"learning-automaton-key" + (chosen === s ? " is-chosen" : "")} aria-pressed={chosen === s} disabled={!waiting} onClick={() => answer(s)}>{s}</button>
              ))}
              {waiting && <button type="button" className="learning-automaton-btn" onClick={() => answer(null)}>أظهر الجواب</button>}
            </div>
            {!waiting && (
              <p className={"learning-automaton-verdict " + (chosen === step.ask.to ? "is-accept" : chosen === null ? "is-shown" : "is-reject")}>
                {chosen === step.ask.to ? "✓ توقّع صحيح: " : chosen === null ? "الجواب: " : "✗ ليس هذا. الجواب: "}
                <bdi dir="ltr">{step.ask.to}</bdi>
              </p>
            )}
          </div>
        )}
        {!waiting && <p className="learning-automaton-note"><RichTextRenderer spans={step.text} /></p>}
        {!waiting && step.more && (
          <details className="learning-autobuild-more" key={at}>
            <summary>اشرح لي أكثر</summary>
            <p><RichTextRenderer spans={step.more} /></p>
          </details>
        )}
      </section>

      <div className="learning-autobuild-grid">
        <Diagram machine={machine} scene={drawing} step={now} ids={ids} live={false} />
        <PartialTable machine={machine} />
      </div>

      {last && !waiting && (
        <>
          {cfg.compare && (
            <div className="learning-autobuild-compare">
              <button type="button" className="learning-automaton-btn" aria-expanded={comparing} onClick={() => setComparing(!comparing)}>
                {comparing ? "أخفِ المقارنة" : "قارن مع الخطأ الشائع"}
              </button>
              {comparing && <Compare right={cfg.machine} scene={scene} compare={cfg.compare} ids={ids} />}
            </div>
          )}
          <section className="learning-autobuild-run" aria-label="شغّل الآلة التي بنيتها">
            <h4 className="learning-autobuild-title">شغّل الآلة التي بنيتها</h4>
            <AutomatonPlayer machine={cfg.machine} scene={scene} words={cfg.words} initialWord={cfg.word} reducedMotion={reducedMotion} />
          </section>
        </>
      )}
    </div>
  );
}

/** The transition table so far: a row per state drawn, «؟» where a complete automaton still needs an arrow. */
function PartialTable({ machine: m }: { machine: FaMachine }) {
  const missing = m.states.length * m.alphabet.length - m.transitions.length;
  return (
    <div className="learning-autobuild-tablewrap">
      <table className="learning-autobuild-table">
        <caption>{missing === 0 ? "✓ لا سهم ناقص" : "أسهم ناقصة: " + missing}</caption>
        <thead><tr><th scope="col">الحالة</th>{m.alphabet.map(a => <th key={a} scope="col" dir="ltr">{a}</th>)}</tr></thead>
        <tbody>
          {m.states.map(s => (
            <tr key={s}>
              <th scope="row"><bdi dir="ltr">{s}</bdi>{m.accept.includes(s) ? " (قبول)" : ""}</th>
              {m.alphabet.map(a => {
                const t = m.transitions.find(x => x.from === s && x.symbol === a);
                return <td key={a} dir="ltr" className={t ? undefined : "is-missing"}>{t ? t.to : <span aria-label="سهم ناقص">؟</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const verdict = (m: FaMachine, w: string) => runAutomaton(m, [...w]).verdict === "accept";
function Compare({ right, scene, compare, ids }: { right: FaMachine; scene: Scene; compare: BuildCompare; ids: string }) {
  const wrong = compare.machine;
  const other = useMemo(() => buildScene(wrong, gridLayout(wrong)), [wrong]);
  const differs = wrong.transitions.filter(t => !right.transitions.some(x => x.from === t.from && x.symbol === t.symbol && x.to === t.to));
  const mark = { active: [], used: differs.map(t => edgeKey(t.from, t.to)) };
  return (
    <>
      <p className="learning-automaton-note"><RichTextRenderer spans={compare.text} /></p>
      <div className="learning-autobuild-pair">
        <figure><figcaption>الآلة الصحيحة</figcaption><Diagram machine={right} scene={scene} step={{ active: [], used: [] }} ids={ids + "r"} live={false} /></figure>
        <figure><figcaption>الخطأ الشائع (السهم المختلف مميّز)</figcaption><Diagram machine={wrong} scene={other} step={mark} ids={ids + "w"} live={false} /></figure>
      </div>
      <div className="learning-autobuild-tablewrap">
        <table className="learning-autobuild-table">
          <caption>الكلمات نفسها على الآلتين</caption>
          <thead><tr><th scope="col">الكلمة</th><th scope="col">الآلة الصحيحة</th><th scope="col">الخطأ الشائع</th></tr></thead>
          <tbody>
            {compare.words.map(w => {
              const a = verdict(right, w), b = verdict(wrong, w);
              return <tr key={w} className={a !== b ? "is-different" : undefined}><th scope="row" dir="ltr">{w === "" ? "ε" : w}</th><td>{a ? "✓ مقبولة" : "✗ مرفوضة"}</td><td>{b ? "✓ مقبولة" : "✗ مرفوضة"}{a !== b ? " — خطأ" : ""}</td></tr>;
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
