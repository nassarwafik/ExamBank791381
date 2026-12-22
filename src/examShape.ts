// P2 (initial bundle headroom) — the exam-shape test the app shell needs before any exam editor loads. It lives apart from
// examTypes.ts because examTypes builds its frozen production snapshots from the Question Type Catalog at module load: a shell
// import of examTypes kept the whole catalog in the initial JavaScript. examTypes re-exports this, so every caller is unchanged.
import type { StructuredExam } from "./examTypes";

// A structured exam is any exam object carrying a `sections` array. A legacy flat exam (questions[]
// only) returns false and keeps its existing editor.
export const isStructuredExam = (exam: unknown): exam is StructuredExam =>
  !!exam && typeof exam === "object" && Array.isArray((exam as { sections?: unknown }).sections);
