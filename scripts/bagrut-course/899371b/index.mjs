// BGB-C1 — the course «899371 حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md §10): one module per Bagrut exam of نموذج 899371
// (علم الحاسوب، C#), one page per question. UNITS is the display order (newest exam first); each exam's `n` is its stable module number.
import e2024 from "./e2024.mjs";

export const COURSE = {
  id: "899371b",
  title: "899371 حلول امتحانات بجروت",
  subject: "علم الحاسوب",
  sourceNote: "امتحان بجروت نموذج 899371 (الترجمة إلى العربية)",
  batches: [
    { id: "b1", label: "امتحانات البجروت الرسمية", units: [1] },
  ],
};

export const UNITS = [e2024];
