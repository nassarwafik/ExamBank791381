// BGB-C1 — the course «899371 حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md §10): one module per exam of نموذج 899371
// (علم الحاسوب، C#), one page per question. UNITS is the display order; each exam's `n` is its stable module number.
//   b1 — the official Ministry exams (Arabic translation), newest first;
//   b2 — mock exams and a sample exam, written in Hebrew and translated into Arabic by the teacher (owner decision C4);
//   b3 — practice questionnaires of shioorim.co.il (not official Bagrut exams, as the site itself says), translated likewise.
import e2026 from "./e2026.mjs";
import e2025 from "./e2025.mjs";
import e2024 from "./e2024.mjs";
import e2023 from "./e2023.mjs";
import emock1 from "./emock1.mjs";
import esample from "./esample.mjs";
import emock3 from "./emock3.mjs";
import epractice1 from "./epractice1.mjs";
import epractice2 from "./epractice2.mjs";
import epractice3 from "./epractice3.mjs";
import { withExtra } from "./extra.mjs";
import { EXTRA } from "./extra/index.mjs";

export const COURSE = {
  id: "899371b",
  title: "899371 حلول امتحانات بجروت",
  subject: "علم الحاسوب",
  sourceNote: "علم الحاسوب، نموذج 899371 (النصّ بالعربية)",
  examSources: "pages",   // CS4 — every page says whether it is of an official exam, of a mock one, or of the book's own
  batches: [
    { id: "b1", label: "امتحانات البجروت الرسمية", units: [4, 2, 1, 3] },
    { id: "b2", label: "امتحانات تجريبية ونموذج امتحان (مترجمة إلى العربية)", units: [5, 6, 7] },
    { id: "b3", label: "أسئلة تدريب إضافية — ليست امتحانات بجروت رسمية (مترجمة إلى العربية)", units: [8, 9, 10] },
  ],
};

/** [exam, its kind]: only the Ministry's own exams are official. */
const EXAMS = [[e2026, "official"], [e2025, "official"], [e2024, "official"], [e2023, "official"], [emock1, "mock"], [esample, "mock"], [emock3, "mock"], [epractice1, "mock"], [epractice2, "mock"], [epractice3, "mock"]];
export const UNITS = withExtra(EXAMS.map(([u, kind]) => ({ ...u, exam: { kind, source: COURSE.sourceNote + " — " + u.title } })), EXTRA);
