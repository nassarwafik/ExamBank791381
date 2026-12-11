import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AutomatonDesignActivity from "../src/learning/activities/AutomatonDesignActivity";
import MachineDesignActivity from "../src/learning/activities/MachineDesignActivity";
import AutomatonTraceActivity from "../src/learning/activities/AutomatonTraceActivity";
import LearningActivityHost from "../src/learning/activities/LearningActivityHost";
import CourseToolDock from "../src/studentTools/CourseToolDock";
import type { SimulationBlock } from "../src/learning/content/types";
import "../src/design-tokens.css";
import "../src/design-tokens-dark.css";
import "../src/fonts.css";
import "../src/index.css";
import "../src/learning/activities/activities.css";
import { initThemePreference } from "../src/ui/themePreference";

// AUTO-S7 (§33) — as src/main.tsx: the dark value of every token, and the device's stored «المظهر» on <html data-theme>. The page is light
// unless the check stores the dark choice before it opens (the app's own key), so every measure can be taken in both looks.
initThemePreference();

// AUTO-A7 — the real-browser harness of «صمّم الآلة» with the lab: one of the book's design exercises (a complete DFA, at most 3 states)
// beside the 899271 book's own tool bar, mounted as the reader mounts it (CourseToolDock). No check seam: the server's judge is not in
// this page. Driven by scripts/check-automata-lab-browser.mjs; never shipped.
const block: SimulationBlock = {
  id: "design-1", type: "simulation", origin: "teacher-enrichment", simulationType: "automaton-design", version: 1, title: "صمّم الآلة",
  capabilities: { fullscreen: true, reset: true, interactive: true },
  config: { task: { intro: "صمّم أوتومات حتميًا كاملًا للكلمات التي تنتهي بـ 1.", machine: "DFA", alphabet: ["0", "1"], maxStates: 3, complete: true } },
};
// AUTO-A10 — a push-down «صمّم الآلة» exercise (the book's aⁿb²ⁿ task), served: the task only, no check seam
const pdaBlock: SimulationBlock = {
  id: "machine-1", type: "simulation", origin: "teacher-enrichment", simulationType: "machine-design", version: 1, title: "صمّم الآلة: aⁿb²ⁿ",
  capabilities: { fullscreen: true, reset: true, interactive: true },
  config: { task: { intro: "صمّم أوتومات مكدّس حتميًا يقبل اللغة {aⁿb²ⁿ | 0 ≤ n}.", machine: "PDA", alphabet: ["a", "b"], maxStates: 6, examples: { accept: ["", "abb"], reject: ["ab"] } } },
};
// AUTO-A10b — a Turing machine «صمّم الآلة» that COMPUTES (the answer between two $), served: the task only, no check seam
const tmBlock: SimulationBlock = {
  id: "machine-2", type: "simulation", origin: "teacher-enrichment", simulationType: "machine-design", version: 1, title: "صمّم الآلة: f(x) = x + 2",
  capabilities: { fullscreen: true, reset: true, interactive: true },
  config: { task: { intro: "صمّم آلة تورنغ تحسب f(x) = x + 2.", machine: "TM", alphabet: ["1"], maxStates: 8, mode: "compute", leftEnd: true, maxLength: 10, examples: { compute: [{ word: "111", answer: "11111" }] } } },
};
// AUTO-B1 (§35) — a SIMULATOR of the book («تتبّع الآلة خطوة بخطوة») on the same page: a non-deterministic automaton («تنتهي بـ ab») with its
// example words, and a Turing machine — under each, «افتح في مختبر الآلات» while the tool bar's lab allows its kind
const simBlock: SimulationBlock = {
  id: "sim-1", type: "simulation", origin: "teacher-enrichment", simulationType: "automaton-trace", version: 1, title: "تتبّع الآلة خطوة بخطوة",
  capabilities: { fullscreen: true, reset: true, interactive: true },
  config: { automaton: { kind: "NFA", states: ["q0", "q1", "q2"], alphabet: ["a", "b"], start: "q0", accept: ["q2"], transitions: [["q0", "a", "q0"], ["q0", "b", "q0"], ["q0", "a", "q1"], ["q1", "b", "q2"]] }, words: ["ab", "aab", "ba", ""], word: "ab" },
};
const simTmBlock: SimulationBlock = {
  id: "sim-2", type: "simulation", origin: "teacher-enrichment", simulationType: "automaton-trace", version: 1, title: "تتبّع آلة تورنغ",
  capabilities: { fullscreen: true, reset: true, interactive: true },
  config: { automaton: { kind: "TM", states: ["q0", "q1", "qa"], alphabet: ["a"], start: "q0", accept: ["qa"], blank: "∆", leftEnd: "├",
    transitions: [{ from: "q0", read: "a", write: "a", move: "R", to: "q1" }, { from: "q1", read: "a", write: "a", move: "R", to: "q0" }, { from: "q0", read: "∆", write: "∆", move: "L", to: "qa" }] }, words: ["aa", "a"], word: "aa" },
};
// AUTO-B2 (§36) — «ابنِها في مختبر الآلات» as the reader shows it (in the activity frame): a page's task to build a push-down automaton, and
// another to build a Turing machine over {1, #} — each opens the tool bar's lab on the task's empty machine
const startPda: SimulationBlock = {
  id: "start-1", type: "simulation", origin: "teacher-enrichment", simulationType: "automaton-lab-start", version: 1, title: "ابنِها في مختبر الآلات",
  description: "ابنِ أوتومات المكدّس لكل لغة من L2 إلى L5 في المختبر، وجرّب كل واحد على كلمات من اللغة وأخرى من خارجها.",
  capabilities: { interactive: true }, config: { machine: "PDA", alphabet: ["a", "b"] },
  fallback: { text: "رابط تفاعلي: يفتح «مختبر الآلات» بآلة فارغة." },
};
const startTm: SimulationBlock = { ...startPda, id: "start-2", title: "ابنِ آلة السؤال 1 في مختبر الآلات", description: "للسؤال 1: المدخل أعداد بالتمثيل الأحادي يفصل بينها الرمز #.", config: { machine: "TM", alphabet: ["1", "#"] } };
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <article style={{ maxWidth: 760, margin: "0 auto", padding: 16, lineHeight: 1.8 }}>
      <h1>تمرين: صمّم الآلة</h1>
      <AutomatonDesignActivity block={block} courseId="899271" reducedMotion fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} />
      <h2>تمرين: صمّم أوتومات مكدّس</h2>
      <section data-testid="machine-design"><MachineDesignActivity block={pdaBlock} courseId="899271" reducedMotion fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} /></section>
      <h2>تمرين: صمّم آلة تورنغ تحسب دالة</h2>
      <section data-testid="machine-design-tm"><MachineDesignActivity block={tmBlock} courseId="899271" reducedMotion fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} /></section>
      <h2>محاكاة من الكتاب</h2>
      <section data-testid="simulator"><AutomatonTraceActivity block={simBlock} courseId="899271" reducedMotion fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} /></section>
      <section data-testid="simulator-tm"><AutomatonTraceActivity block={simTmBlock} courseId="899271" reducedMotion fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={() => {}} /></section>
      <h2>مسألة من الكتاب بلا محاكٍ</h2>
      <section data-testid="lab-start"><LearningActivityHost block={startPda} courseId="899271" /></section>
      <section data-testid="lab-start-tm"><LearningActivityHost block={startTm} courseId="899271" /></section>
    </article>
    <CourseToolDock courseId="899271" />
  </StrictMode>
);
