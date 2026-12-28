import { useMemo } from "react";
import { drawnEdges, gridLayout, readAutomatonConfig } from "./automaton";
import { buildScene } from "./automatonScene";
import { Diagram } from "./automatonDiagram";
import type { ActivityCheckResult } from "./engine";

/**
 * BGB-A1 (docs/enterprise-bagrut-exam-book-899271b.md) — the RIGHT MACHINE of a «صمّم الآلة» exercise in REVEAL mode, as the server sent it
 * with its verdict on the learner's machine (never before): drawn like every machine of the book, and listed arrow by arrow in text (the
 * drawing's text alternative, and the phone's easiest way to read it). The machine is read by the book's own strict reader: anything it
 * refuses is simply not shown. No state of its own.
 */
export default function RevealedMachine({ reveal, ids, correct }: { reveal: ActivityCheckResult["reveal"]; ids: string; correct: boolean }) {
  const machine = useMemo(() => (reveal?.machine ? readAutomatonConfig({ automaton: reveal.machine })?.machine ?? null : null), [reveal]);
  const scene = useMemo(() => (machine ? buildScene(machine, gridLayout(machine)) : null), [machine]);
  if (!machine || !scene) return null;
  const fa = machine.kind === "DFA" || machine.kind === "NFA";   // «q0 → q1 بالرمز a»; a push-down / Turing arrow keeps its label «… : ادفع a,⏊/S»
  return (
    <section className="learning-autodesign-reveal" aria-label="الآلة الصحيحة" data-testid="revealed-machine">
      <p className="learning-autodesign-revealhead">
        {!correct ? "الآلة الصحيحة (الحل المقترح):"
          : fa ? "آلة الحل المقترح — آلتك صحيحة حتى لو كانت مختلفة عنها:"
          // a push-down / Turing machine is judged on the words up to a bounded length only: passing is not a proof
          : "آلة الحل المقترح — آلتك اجتازت الفحص على الكلمات المجرَّبة، فقارنها بها:"}
      </p>
      <Diagram machine={machine} scene={scene} step={{ active: [], used: [] }} ids={ids} live={false} />
      <p className="learning-autodesign-help">
        البداية <span dir="ltr">{machine.start}</span>، {machine.accept.length ? <>القبول {machine.accept.map((q, i) => <span key={q}>{i ? "، " : ""}<bdi dir="ltr">{q}</bdi></span>)}.</> : "لا حالة قبول."}
      </p>
      <ul className="learning-autodesign-revealrows" aria-label="أسهم الآلة الصحيحة">
        {drawnEdges(machine).map(e => (
          <li key={e.key}>
            <span dir="ltr" className="learning-autodesign-mono">{e.from + " → " + e.to}</span>
            {fa ? " بالرمز " : " : "}
            {machine.kind === "PDA"
              ? e.labels.map((l, i) => <span key={i}>{i ? " ، " : ""}<PushLabel label={l} /></span>)
              : <span dir="ltr" className="learning-autodesign-mono">{e.labels.join(fa ? "، " : " ، ")}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** «ادفع a,⏊/S», «بلا تغيير c,A/»: the Arabic word, then the symbols isolated left-to-right — so a trailing «/» stays where it is written. */
function PushLabel({ label }: { label: string }) {
  const m = /^(.*\S)\s+(\S+)$/.exec(label);
  if (!m) return <span dir="ltr" className="learning-autodesign-mono">{label}</span>;
  return <>{m[1] + " "}<bdi dir="ltr" className="learning-autodesign-mono">{m[2]}</bdi></>;
}
