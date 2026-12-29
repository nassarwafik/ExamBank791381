// BGB-A1 — the course «899271 حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-book-899271b.md): one module per exam of نموذج 899271, one
// page per question (or item) of the track «موديلات حسابية» (الأتمتة) only — owner decision (2026-12-14): chapter 1 and the other two
// tracks of chapter 2 are not in this book. UNITS is the display order (the official exams newest first, then the mock exams — owner decision
// 2026-12-14: their own section, translated from Hebrew); each exam's `n` is its stable module number.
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
import { withFigures } from "./figures.mjs";
import { withHelp } from "./help.mjs";
import { withGivens } from "./givens.mjs";

export const COURSE = {
  id: "899271b",
  title: "899271 حلول امتحانات بجروت الموديلات الحسابية",
  subject: "علم الحاسوب",
  isolateNotation: true,   // EDU-01 — `1#111` in a title or an explanation is shown in its own order (scripts/automata-course/rtl.mjs)
  examSources: true,       // EDU-09 — every exam names its kind and its source, and its first page says what is the exam's and what is the book's
  synonyms: true,          // EDU-17 — the table of the terms on every exam's first page, and the teaching book's names as search terms
  batches: [
    { id: "b1", label: "امتحانات بجروت رسميّة (2024–2026)", units: [3, 2, 1] },
    { id: "b2", label: "امتحانات تجريبية (ليست بجروت رسميّة، مترجمة من العبريّة)", units: [4, 5, 6, 7, 8, 9, 10] },
  ],
};

// EDU-17 — every question page shows what is given (givens.mjs)
export const UNITS = withGivens(withHelp(withFigures([e2026, e2025, e2024, t1, t2, t3, t4, t5, t6, t7])));
