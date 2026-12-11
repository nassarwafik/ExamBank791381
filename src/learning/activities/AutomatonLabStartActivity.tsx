import { useMemo } from "react";
import type { LearningActivityProps } from "./engine";
import { readLabStartConfig } from "./automatonLabStart";
import { KIND_TEXT } from "./automatonScene";
import { useLabStartOpener } from "../../studentTools/automataLabHandoff";

/**
 * AUTO-B2 (docs/enterprise-automata-lab-a4.md §36; owner decision 2026-12-11) — `simulation / automaton-lab-start / v1`:
 * «ابنِها في مختبر الآلات». A page whose task asks to build a machine and shows none gets this block: one button that opens the book's
 * automata lab on an EMPTY machine of the task's kind and input alphabet (data only — the lab makes the machine; no lab code here).
 * A machine the learner is already building in the lab is never replaced by this button: the lab keeps it and offers the empty one.
 * The block checks nothing, stores nothing and sends nothing. Where the page's tool bar holds no automata lab for that kind (or there
 * is no tool bar: an exam never registers this block), it says so instead of showing a button that does nothing.
 */
export default function AutomatonLabStartActivity({ block, emit }: LearningActivityProps) {
  const cfg = useMemo(() => readLabStartConfig(block.config), [block.config]);
  const openStart = useLabStartOpener(cfg?.machine);
  if (!cfg) return <p className="learning-automaton-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  const what = <>{KIND_TEXT[cfg.machine]}، <bdi dir="ltr">{"Σ = {" + cfg.alphabet.join(", ") + "}"}</bdi></>;
  if (!openStart) {
    return (
      <p className="learning-automaton-tolab is-start" data-testid="automaton-lab-start-off" role="note">
        <span className="learning-automaton-tolab-note">تُبنى هذه الآلة ({what}) في «مختبر الآلات» من شريط أدوات الكتاب، حين يكون المختبر متاحًا لهذا النوع من الآلات.</span>
      </p>
    );
  }
  const toLab = () => {
    openStart({ kind: cfg.machine, alphabet: cfg.alphabet });
    emit({ type: "interaction", activityId: block.id, name: "open-lab" });
  };
  return (
    <p className="learning-automaton-tolab is-start" data-testid="automaton-lab-start">
      <button type="button" className="learning-automaton-btn" onClick={toLab}>ابنِها في مختبر الآلات</button>
      <span className="learning-automaton-tolab-note">يفتح المختبر بآلة فارغة ({what}): ابنِها هناك وجرّبها على كلماتك. إن كانت في المختبر آلة تعمل عليها فستبقى كما هي.</span>
    </p>
  );
}
