// BGB-D1 — the course «9899271 امتحانات بجروت مبنى المعطيات» (docs/enterprise-bagrut-exam-book-9899271.md): the FIRST chapter
// (مبنى المعطيات) of the Bagrut exams of نموذج 899271, one module per exam, one page per question. UNITS is the display order; each
// exam's `n` is its stable module number. The course id 9899271 is the owner's own (2026-12-14).
//   b1 — the official Ministry exams (Arabic translation), newest first;
//   b2 — the seven mock exams (מבחן מתכונת, GOOL בגרויות / GuyAI), written in Hebrew and translated into Arabic (owner decision).
import e2026 from "./e2026.mjs";
import e2025 from "./e2025.mjs";
import e2024 from "./e2024.mjs";

export const COURSE = {
  id: "9899271",
  title: "9899271 امتحانات بجروت مبنى المعطيات",
  subject: "علم الحاسوب",
  sourceNote: "علم الحاسوب، نموذج 899271، الفصل الأوّل: مبنى المعطيات",
  batches: [
    { id: "b1", label: "امتحانات بجروت رسميّة (2024–2026)", units: [3, 2, 1] },
  ],
};

export const UNITS = [e2026, e2025, e2024];
