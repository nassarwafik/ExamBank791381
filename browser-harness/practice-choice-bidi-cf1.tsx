// CF1 (docs/enterprise-content-fixes-cf1.md §3) — real-browser harness (certification only; never shipped). The reader's in-page
// exercise (src/learning/reader/PracticeBlockView.tsx, the real component, with StructuredPracticeInput) for every book block of the
// content audit's text-direction finding (CA-07: 41 choice texts in 13 blocks of 791381, 791381s and 899371), plus control blocks whose
// Arabic choices begin with a Latin term. Each block is mounted three times, as the reader mounts it: interactive (the authored key),
// static (a served block with no server to ask), and in reveal mode. RTL page, the production and reader stylesheets.
// scripts/check-practice-choice-bidi-browser-cf1.mjs measures where Chromium really draws the characters of every choice.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../src/design-tokens.css";
import "../src/design-tokens-dark.css";
import "../src/fonts.css";
import "../src/index.css";
import "../src/learning/reader/reader.css";
import "../src/learning/reader/reader-enterprise-l2a.css";
import "../src/learning/reader/reader-enterprise-l2b.css";
import "../src/learning/reader/reader-enterprise-l2c.css";
import "../src/learning/reader/reader-enterprise-l3b.css";
import "../src/learning/reader/reader-enterprise-l1.css";
import PracticeBlockView from "../src/learning/reader/PracticeBlockView";
import type { ContentBlock, ContentModule, PracticeBlock } from "../src/learning/content/types";
import n01 from "../src/learning/content/791381/modules/m01";
import n03 from "../src/learning/content/791381/modules/m03";
import n05 from "../src/learning/content/791381/modules/m05";
import s01 from "../src/learning/content/791381s/modules/m01";
import s15 from "../src/learning/content/791381s/modules/m15";
import s25 from "../src/learning/content/791381s/modules/m25";
import c01 from "../src/learning/content/899371/modules/m01";
import c02 from "../src/learning/content/899371/modules/m02";
import c03 from "../src/learning/content/899371/modules/m03";
import c05 from "../src/learning/content/899371/modules/m05";
import c06 from "../src/learning/content/899371/modules/m06";
import c08 from "../src/learning/content/899371/modules/m08";
import c10 from "../src/learning/content/899371/modules/m10";
import c11 from "../src/learning/content/899371/modules/m11";

// [course, module, block id]: the 13 blocks of CA-07, then the controls (Arabic choices that begin with a Latin term).
const BLOCKS: [string, ContentModule, string][] = [
  ["791381", n03, "m03-l01-p04-q2"], ["791381", n05, "m05-l01-p01-q1"],
  ["791381s", s15, "m15-l02-p01-q06"], ["791381s", s25, "m25-l02-p01-q03"],
  ["899371", c01, "m01-l04-p01-q03"], ["899371", c01, "m01-l04-p02-q06"], ["899371", c01, "m01-l04-p02-q08"], ["899371", c02, "m02-l04-p02-q10"],
  ["899371", c03, "m03-l04-p01-q01"], ["899371", c05, "m05-l04-p02-q10"], ["899371", c06, "m06-l04-p02-q06"], ["899371", c06, "m06-l04-p02-q10"],
  ["899371", c08, "m08-l04-p02-q07"], ["899371", c10, "m10-l04-p02-q08"], ["899371", c10, "m10-l04-p02-q10"], ["899371", c11, "m11-l04-p02-q09"],
  ["791381", n01, "m01-l02-p01-q2"], ["791381s", s01, "m01-l02-p01-q05"], ["791381s", s01, "m01-l02-p01-q09"],
];
const find = (m: ContentModule, id: string): PracticeBlock => {
  for (const l of m.lessons) for (const p of l.pages ?? []) for (const b of p.blocks as ContentBlock[]) if (b.id === id && b.type === "practice") return b;
  throw new Error("no practice block " + id);
};
// The block's choice texts (what the check measures), and the index of a wrong option of a multiple-choice block (clicked in reveal mode).
const textsOf = (b: PracticeBlock): string[] => {
  const q = b.question as unknown as Record<string, { text?: string }[] | undefined>;
  return [...new Set(["options", "items", "left", "right"].flatMap(k => (q[k] ?? []).map(o => o.text ?? "")).filter(Boolean))];
};
const wrongOf = (b: PracticeBlock): number | undefined => (b.question.kind === "multipleChoice" ? b.question.options.findIndex(o => o.correct !== true) : undefined);
const blocks = BLOCKS.map(([course, m, id]) => ({ course, block: find(m, id) }));

const page = (
  <main className="learning-reader-page" dir="rtl" style={{ padding: "12px", maxWidth: "820px", margin: "0 auto" }}>
    {blocks.map(({ course, block }) => (["interactive", "static", "reveal"] as const).map(mode => (
      <section key={block.id + mode} data-block={block.id} data-course={course} data-mode={mode} data-texts={JSON.stringify(textsOf(block))}
        data-wrong={mode === "reveal" ? wrongOf(block) : undefined} style={{ marginBlock: "12px" }}>
        {mode === "static"
          ? <PracticeBlockView question={block.question} serverCheck />
          : <PracticeBlockView question={block.question} reveal={mode === "reveal"} />}
      </section>
    )))}
  </main>
);

createRoot(document.getElementById("root")!).render(<StrictMode>{page}</StrictMode>);
