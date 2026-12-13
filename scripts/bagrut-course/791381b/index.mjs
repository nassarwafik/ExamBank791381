// BGB1 — the course «791381 حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md): one module per Bagrut exam of نموذج 791381,
// one page per question (or item). UNITS is the display order (newest exam first); each exam's `n` is its stable module number.
import e2024 from "./e2024.mjs";

export const COURSE = {
  id: "791381b",
  title: "791381 حلول امتحانات بجروت",
  subject: "أنظمة محوسبة",
  sourceNote: "امتحان بجروت نموذج 791381 (الترجمة إلى العربية)",
  batches: [
    { id: "b1", label: "المبنى الجديد: قسم إلزامي وسؤال تخصّص (2024–2026)", units: [1] },
  ],
};

export const UNITS = [e2024];
