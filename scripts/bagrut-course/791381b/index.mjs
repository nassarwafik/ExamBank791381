// BGB1 — the course «791381 حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md): one module per Bagrut exam of نموذج 791381,
// one page per question (or item). UNITS is the display order (newest exam first); each exam's `n` is its stable module number.
// BGB2 — the remaining exams, grouped by the exam's structure: the new structure (2024–2026), the three chapters with a choice of
// questions (2022–2023), and the old structure of seven questions with items (2019–2021). The graphics specialisation is left out (D1).
import e2026 from "./e2026.mjs";
import e2025 from "./e2025.mjs";
import e2024 from "./e2024.mjs";
import e2023 from "./e2023.mjs";
import e2022 from "./e2022.mjs";
import e2021 from "./e2021.mjs";
import e2021b from "./e2021b.mjs";
import e2020 from "./e2020.mjs";
import e2019 from "./e2019.mjs";
import { PROOFS as LAB2026 } from "./lab2026.mjs";
import { PROOFS as LAB2025 } from "./lab2025.mjs";
import { PROOFS as LAB2024 } from "./lab2024.mjs";
import { PROOFS as LAB2023 } from "./lab2023.mjs";
import { PROOFS as LAB2022 } from "./lab2022.mjs";
import { PROOFS as LAB2021 } from "./lab2021.mjs";
import { PROOFS as LAB2021B } from "./lab2021b.mjs";
import { PROOFS as LAB2020 } from "./lab2020.mjs";
import { PROOFS as LAB2019 } from "./lab2019.mjs";

export const COURSE = {
  id: "791381b",
  title: "791381 حلول امتحانات بجروت",
  subject: "أنظمة محوسبة",
  sourceNote: "امتحان بجروت نموذج 791381 (الترجمة إلى العربية)",
  batches: [
    { id: "b1", label: "المبنى الجديد: قسم إلزامي وسؤال تخصّص (2024–2026)", units: [3, 2, 1] },
    { id: "b2", label: "ثلاثة فصول مع اختيار الأسئلة (2022–2023)", units: [4, 5] },
    { id: "b3", label: "المبنى القديم: سبعة أسئلة ببنود (2019–2021)", units: [6, 7, 8, 9] },
  ],
};

export const UNITS = [e2026, e2025, e2024, e2023, e2022, e2021, e2021b, e2020, e2019];

/** BGB3 — the near-miss networks of the «جرّب في المختبر» exercises (lab*.mjs), judged by the course test with the real judge. */
export const LAB_PROOFS = [...LAB2026, ...LAB2025, ...LAB2024, ...LAB2023, ...LAB2022, ...LAB2021, ...LAB2021B, ...LAB2020, ...LAB2019];
