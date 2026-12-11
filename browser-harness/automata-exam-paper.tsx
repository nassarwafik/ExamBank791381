import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import AutomatonDesignResponse from "../src/questionTypes/student/AutomatonDesignResponse";
import PresentationRoot from "../src/presentation/PresentationRoot";
import { PRESENTATION_PRESETS } from "../src/presentation/presentationModel";
import { EXAM_THEMES } from "../src/examTheme";
import type { Answer } from "../src/answerState";
import "../src/design-tokens.css";
import "../src/design-tokens-dark.css";
import "../src/fonts.css";
import "../src/index.css";
import "../src/studentexam-pro.css";
import { initThemePreference } from "../src/ui/themePreference";

// AUTO-S7 (docs/enterprise-automata-lab-a4.md §33) — the exam question «تصميم أوتومات» where a student meets it: on the exam's PAPER.
// The paper is the app's own element — `.interactive-exam-page`, a light island in a dark page — once for every presentation preset
// (PresentationRoot: inside it the platform's colours follow the preset's validated palette, so a drawing's lines are the preset's
// «muted» on the preset's «surface») and once for every theme of an exam that has no presentation. Each paper holds the student's own
// renderer with a saved answer of three states, one of them accepting, so a state at rest and an accept ring are drawn in each.
// Driven by scripts/check-automata-lab-browser.mjs, which measures every drawing against its sheet; never shipped.
initThemePreference();

const question = { text: "صمّم أوتومات منتهيًا حتميًا كاملًا للكلمات التي تنتهي بـ 11.", marks: 5, presentationType: "automatonDesign", questionTypeVersion: 1,
  automatonDesign: { v: 1, machine: "DFA", alphabet: ["0", "1"], maxStates: 3, complete: true } };
const saved: Answer = { kind: "automatonDesign", machine: { states: ["q0", "q1", "q2"], start: "q0", accept: ["q2"],
  transitions: [["q0", "0", "q0"], ["q0", "1", "q1"], ["q1", "0", "q0"], ["q1", "1", "q2"], ["q2", "0", "q0"], ["q2", "1", "q2"]] } } as Answer;

export function Question({ id }: { id: string }) {
  const [answer, setAnswer] = useState<Answer | undefined>(saved);
  return <AutomatonDesignResponse q={question as never} id={id} labelPrefix="" answer={answer} onAnswer={setAnswer} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <h1>سؤال «تصميم أوتومات» في ورقة الامتحان</h1>
    {Object.keys(PRESENTATION_PRESETS).map(preset => (
      <section key={preset} data-testid="exam-paper" data-paper={"preset " + preset}>
        <h2>قالب العرض: {preset}</h2>
        <PresentationRoot presentation={{ schemaVersion: 1, preset }} className="interactive-exam-page"><Question id={"p-" + preset} /></PresentationRoot>
      </section>
    ))}
    {EXAM_THEMES.map(theme => (
      <section key={theme} data-testid="exam-paper" data-paper={"theme " + theme}>
        <h2>امتحان بلا قالب عرض — النمط: {theme}</h2>
        <div className={"interactive-exam-page exam-theme-" + theme} dir="rtl"><Question id={"t-" + theme} /></div>
      </section>
    ))}
  </StrictMode>
);
