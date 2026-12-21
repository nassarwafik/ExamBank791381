// Review fix 5 (#963, RF5-963-2) — real-browser harness (certification only; never shipped). The teacher's read-only question text
// (src/QuestionTextBlock.tsx, the real component) inside the markup of the five teacher views that show it — Exam Builder draft,
// availability preview, question import, Manual Review, analytics drill-down — on the PRODUCTION stylesheets, RTL page, synthetic
// text. scripts/check-question-text-bidi-browser-rf5.mjs measures where Chromium really draws each line's characters: a command or
// code line must read left to right (its leading "(", "|" or "||" left of its first word), an Arabic line right to left. happy-dom
// lays nothing out, so only a browser shows the order.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../src/design-tokens.css";
import "../src/design-tokens-dark.css";
import "../src/fonts.css";
import "../src/index.css";
import "../src/project794589.css";
import "../src/App.css";
import "../src/platform.css";
import "../src/page-parts.css";
import "../src/shell.css";
import "../src/dashboard-pro.css";
import "../src/builder-pro.css";
import "../src/studentexam-pro.css";
import "../src/review-pro.css";
import "../src/assignments-pro.css";
import "../src/studentportal-pro.css";
import "../src/login-pro.css";
import QuestionTextBlock from "../src/QuestionTextBlock";

// The visible paragraph holds an Arabic line, a configuration line that starts with "(", and an Arabic line; the continuation after
// the table (shown apart, in a note) holds two lines that start with "|" and "||".
const TEXT = [
  "اكتب الأمر الذي يعرض المنافذ العاملة:",
  "(config)# show ip interface brief",
  "ثم أجب عن السؤال التالي.",
  "| جهاز | منفذ |",
  "| R77 | G0/1 |",
  "| include up",
  "|| vlan == 20)",
  "اشرح الناتج.",
].join("\n");
const block = <QuestionTextBlock text={TEXT} question={{ type: "shortAnswer" }} />;

// Rendered as one element tree (no local component), so the file declares nothing for fast refresh to track.
const page = (
  <main style={{ padding: "12px" }}>
    <section data-view="builder" className="question-content"><div className="question-text-panel"><div className="question-text">{block}</div></div></section>
    <section data-view="availability" className="availability-preview-list"><article className="availability-preview-item">{block}</article></section>
    <section data-view="import"><ul><li className="availability-preview-item import-question-item">{block}</li></ul></section>
    <section data-view="review" className="review-overlay" dir="rtl" style={{ position: "static" }}><div className="review-modal rv-workspace" style={{ position: "static" }}>
      <article className="review-question rv-q"><div className="review-qtext">{block}</div></article></div></section>
    <section data-view="analytics" className="students-table-wrap"><table className="students-table analytics-table"><tbody><tr><td>1</td>
      <td className="analytics-question-text">{block}</td></tr></tbody></table></section>
  </main>
);

createRoot(document.getElementById("root")!).render(<StrictMode>{page}</StrictMode>);
