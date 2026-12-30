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
import p1 from "./p1.mjs";
import p2 from "./p2.mjs";
import { PROOFS as LAB2026 } from "./lab2026.mjs";
import { PROOFS as LAB2025 } from "./lab2025.mjs";
import { PROOFS as LAB2024 } from "./lab2024.mjs";
import { PROOFS as LAB2023 } from "./lab2023.mjs";
import { PROOFS as LAB2022 } from "./lab2022.mjs";
import { PROOFS as LAB2021 } from "./lab2021.mjs";
import { PROOFS as LAB2021B } from "./lab2021b.mjs";
import { PROOFS as LAB2020 } from "./lab2020.mjs";
import { PROOFS as LAB2019 } from "./lab2019.mjs";
import { PROOFS as LABP1 } from "./labp1.mjs";
import { PROOFS as LABP2 } from "./labp2.mjs";
import { withPremium } from "./premium/premium.mjs";
import { trainUnit, withTrainingLinks, trainingFor } from "./premium/train/index.mjs";
import m01 from "./premium/help-m01.mjs";
import m02 from "./premium/help-m02.mjs";
import m03 from "./premium/help-m03.mjs";
import m04 from "./premium/help-m04.mjs";
import m05 from "./premium/help-m05.mjs";
import m06 from "./premium/help-m06.mjs";
import m07 from "./premium/help-m07.mjs";
import m08 from "./premium/help-m08.mjs";
import m09 from "./premium/help-m09.mjs";
import m10 from "./premium/help-m10.mjs";
import m11 from "./premium/help-m11.mjs";

/** BNET2/BNET3 (docs/enterprise-bnet-excellence.md) — the help and the after-parts of every question page, by module. */
export const HELP = { m01, m02, m03, m04, m05, m06, m07, m08, m09, m10, m11 };

export const COURSE = {
  id: "791381b",
  title: "791381 حلول امتحانات بجروت",
  subject: "أنظمة محوسبة",
  sourceNote: "امتحان بجروت نموذج 791381 (الترجمة إلى العربية)",
  // BGB-P1 (§15): every exam's first page ends with «ما في هذا الامتحان» and «خريطة الأسئلة», derived from its pages
  examMap: true,
  // BNET1 (docs/enterprise-bnet1-verification.md): every page names its source — a page of a Bagrut exam, or a page of the book's own
  examSources: "pages",
  batches: [
    { id: "b1", label: "المبنى الجديد: قسم إلزامي وسؤال تخصّص (2024–2026)", units: [3, 2, 1] },
    { id: "b2", label: "ثلاثة فصول مع اختيار الأسئلة (2022–2023)", units: [4, 5] },
    { id: "b3", label: "المبنى القديم: سبعة أسئلة ببنود (2019–2021)", units: [6, 7, 8, 9] },
    // BGB-P1 (§15): two practice exams from the bank of the nine, with every answering form of the platform and the network lab
    { id: "b4", label: "امتحانات تدريبيّة من مخزن الأسئلة: أنواع أسئلة متنوّعة", units: [10, 11] },
    // BNET5: the book's own questions on the patterns of the nine exams, a lesson per topic
    { id: "b5", label: "تدريب حسب النمط — من إعداد الكتاب، ليس من امتحان بجروت", units: [12] },
  ],
};

// BNET1 — where each page comes from. The nine exams were transcribed from the owner's exam files; the two practice exams were written for this
// book, so every block of theirs — a drawing borrowed from an exam too — is the book's, and no page of theirs is called a question of an exam. Their pages
// are revision pages: the assistant points to the exam's own page, not to the question written on its pattern.
const official = u => ({ ...u, exam: { kind: "official", source: "امتحان " + u.title + "، نموذج 791381 (الترجمة إلى العربية)" } });
const practice = u => ({ ...u, practice: true, lessons: u.lessons.map(l => ({ ...l, pages: l.pages.map(({ from, ...p }) => ({ ...p, ...(from?.startsWith("بجروت ") ? { from } : {}), own: true, revision: true, blocks: p.blocks.map(b => (b.origin === "book" ? { ...b, origin: "teacher-enrichment" } : b)) })) })) });
// BNET4 — every drawing of an exam can be enlarged, and shown again beside the solution
const zoomable = units => units.map(u => ({ ...u, lessons: u.lessons.map(l => ({ ...l, pages: l.pages.map(p => ({ ...p, blocks: p.blocks.map(b => (b?._fig ? { ...b, zoom: true } : b)) })) })) }));
const EXAMS = [e2026, e2025, e2024, e2023, e2022, e2021, e2021b, e2020, e2019];
// BNET5 — «تدريب حسب النمط»: its pages are the book's, like the practice exams'. Each exam question leads to the training on its own pattern or topic, and back.
const training = trainUnit(EXAMS, HELP);
export const ALL_HELP = { ...HELP, m12: training.help };
export const UNITS = withPremium(zoomable([...withTrainingLinks(EXAMS, HELP).map(official), ...withTrainingLinks([p1, p2], HELP, trainingFor(EXAMS, HELP)).map(practice), practice(training.unit)]), ALL_HELP);

/** BGB3 — the near-miss networks of the «جرّب في المختبر» exercises (lab*.mjs), judged by the course test with the real judge. */
export const LAB_PROOFS = [...LAB2026, ...LAB2025, ...LAB2024, ...LAB2023, ...LAB2022, ...LAB2021, ...LAB2021B, ...LAB2020, ...LAB2019, ...LABP1, ...LABP2];
