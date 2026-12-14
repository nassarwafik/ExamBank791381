// BGB-D1 — the course «9899271 امتحانات بجروت مبنى المعطيات» (docs/enterprise-bagrut-exam-book-9899271.md): the FIRST chapter
// (مبنى المعطيات) of the Bagrut exams of نموذج 899271, one module per exam, one page per question. UNITS is the display order; each
// exam's `n` is its stable module number. The course id 9899271 is the owner's own (2026-12-14).
//   b1 — the official Ministry exams (Arabic translation), newest first;
//   b2 — the seven mock exams (מבחן מתכונת, GOOL בגרויות / GuyAI), written in Hebrew and translated into Arabic (owner decision).
import e2026 from "./e2026.mjs";
import e2025 from "./e2025.mjs";
import e2024 from "./e2024.mjs";
import t1 from "./t1.mjs";
import t2 from "./t2.mjs";
import t3 from "./t3.mjs";
import t4 from "./t4.mjs";
import t5 from "./t5.mjs";
import t6 from "./t6.mjs";
import t7 from "./t7.mjs";

export const COURSE = {
  id: "9899271",
  title: "899271 حلول امتحانات بجروت مبنى المعطيات",
  subject: "علم الحاسوب",
  sourceNote: "علم الحاسوب، نموذج 899271، الفصل الأوّل: مبنى المعطيات",
  batches: [
    { id: "b1", label: "امتحانات بجروت رسميّة (2024–2026)", units: [3, 2, 1] },
    { id: "b2", label: "امتحانات تجريبية (ليست بجروت رسميّة، مترجمة من العبريّة)", units: [4, 5, 6, 7, 8, 9, 10] },
  ],
};

export const UNITS = [e2026, e2025, e2024, t1, t2, t3, t4, t5, t6, t7];
