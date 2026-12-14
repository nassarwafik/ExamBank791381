// BGB-A1 — the course «899271 حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md §10): one module per exam of نموذج 899271, one
// page per question (or item) of the track «موديلات حسابية» (الأتمتة) only — owner decision (2026-12-14): chapter 1 and the other two
// tracks of chapter 2 are not in this book. UNITS is the display order (newest first); each exam's `n` is its stable module number.
import e2024 from "./e2024.mjs";

export const COURSE = {
  id: "899271b",
  title: "899271 حلول امتحانات بجروت",
  subject: "علم الحاسوب",
  sourceNote: "امتحان بجروت نموذج 899271 (الترجمة إلى العربية)، مسار «موديلات حسابية»",
  batches: [
    { id: "b1", label: "امتحانات بجروت رسميّة (2024–2026)", units: [1] },
  ],
};

export const UNITS = [e2024];
