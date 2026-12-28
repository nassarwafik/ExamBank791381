import { useMemo } from "react";
import type { LearningActivityProps } from "./engine";
import { gridLayout, readAutomatonConfig } from "./automaton";
import { buildScene } from "./automatonScene";
import { AutomatonPlayer } from "./AutomatonPlayer";
import { AutoRun, RunDetails } from "./AutomatonRunDetails";
import { useLabMachineOpener } from "../../studentTools/automataLabHandoff";

/**
 * AUTO-A1 (docs/enterprise-automata-simulator-a1.md) — `simulation / automaton-trace / v1`: «تتبّع الآلة خطوة بخطوة».
 *
 * The learner writes a word (by keyboard, or with one button per alphabet symbol on a phone) or taps an example word, then walks
 * through the run one step at a time:
 *   • the state diagram with the current state(s) lit and the arrow just used marked (an NFA lights every possible state);
 *   • the word with the symbols already read;
 *   • the stack beside it for a push-down automaton, the tape and its head for a Turing machine;
 *   • one Arabic sentence per step, and at the end «مقبولة» / «مرفوضة» in words (never by colour alone);
 *   • the transition table (an accessible equivalent of the drawing), the moves of this step marked.
 * The machine is data (automaton.ts reads and runs it); nothing from content is executed. EDU-06 adds the run playing
 * by itself at the learner's press (never with reduced motion), its record, an NFA's paths and a proven endless run. No network, no persistence:
 * the shell's reset returns to the block's first word and step.
 */
// The player itself (the word, the steps, the drawing, the stack / tape, the table) is AutomatonPlayer.tsx, shared with the automata
// lab tool (AUTO-A4). The shell's «إعادة تعيين» remounts it (its key), which returns to the block's first word and step.
// AUTO-B1 (docs/enterprise-automata-lab-a4.md §35; owner request 2026-12-11) — «افتح في مختبر الآلات» under the simulator, where the
// page's tool bar holds an automata lab that allows this machine's kind (a course book; never an exam): a COPY of the machine opens
// there — to change it, add states, run many words — and this simulator stays as it is. The hand-over carries data only (types here).

export default function AutomatonTraceActivity({ block, commands, emit, reducedMotion }: LearningActivityProps) {
  const cfg = useMemo(() => readAutomatonConfig(block.config), [block.config]);
  const scene = useMemo(() => (cfg ? buildScene(cfg.machine, gridLayout(cfg.machine, cfg.layout)) : null), [cfg]);
  const openInLab = useLabMachineOpener(cfg?.machine.kind);
  if (!cfg || !scene) return <p className="learning-automaton-empty" role="note">هذا النشاط التفاعلي غير متوفر حاليًا.</p>;
  const toLab = () => {
    if (!openInLab) return;
    openInLab({ machine: cfg.machine, ...(cfg.layout ? { layout: cfg.layout } : {}), words: cfg.words });
    emit({ type: "interaction", activityId: block.id, name: "open-lab" });
  };
  return (
    <>
      <AutomatonPlayer key={commands.reset} machine={cfg.machine} scene={scene} words={cfg.words} initialWord={cfg.word} reducedMotion={reducedMotion}
        controls={view => <AutoRun view={view} reducedMotion={reducedMotion} />} details={view => <RunDetails view={view} meanings={block.config?.meanings} />}
        onStep={(step, of) => emit({ type: "interaction", activityId: block.id, name: "automaton-step", detail: { step, of } })}
        onRun={(length, verdict) => emit({ type: "interaction", activityId: block.id, name: "automaton-run", detail: { length, verdict } })} />
      {openInLab && (
        <p className="learning-automaton-tolab" data-testid="automaton-to-lab">
          <button type="button" className="learning-automaton-btn" onClick={toLab}>افتح في مختبر الآلات</button>
          <span className="learning-automaton-tolab-note">نسخة من هذه الآلة للتدرّب: غيّرها وجرّب عليها ما تشاء. المحاكاة هنا لا تتغيّر.</span>
        </p>
      )}
    </>
  );
}
