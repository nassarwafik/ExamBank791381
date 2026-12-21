// Shared question-text/table handling — originally defined only in StudentExamPage.tsx. Moved
// here so other read-only views (Exam Builder draft, Manual Review, Analytics drill-down, exam
// question preview) can render the same markdown-style "| ... |" tables embedded in a question's
// `text` field instead of dumping the raw text (which looks garbled once it contains a table).
// Keep the legacy interactive prompt contract separate from read-only formatting.

// Phase 20G.3 — the table parsing / row-option authority now lives in the pure legacyTableSemantics module (shared with the server grader);
// re-exported here unchanged so every existing importer keeps working.
import { lazy, Suspense } from "react";
import { lazyWithRetry } from "./lazyWithRetry";
import type { QuestionTextBlockProps } from "./questionTextVisibility";
export { parseTable, resolveTableRowOptions } from "./legacyTableSemantics";
export type { ParsedTable, RowOption, RowField, TableRowOptionsSource } from "./legacyTableSemantics";

export function promptText(text: string): string {
  const p = text.indexOf("\n|");
  return p >= 0 ? text.slice(0, p).trim() : text;
}

// The teacher's read-only rendering lives in ./QuestionTextBlock.tsx, its own chunk: it is teacher-only, and this module is in the
// initial bundle (scripts/check-bundle-budget.mjs). This wrapper keeps the import of every existing caller (App.tsx's builder draft
// and availability preview) and loads it with the one-shot stale-chunk recovery; until it arrives the caller shows the student's
// legacy prompt as is. Views that are lazy chunks already import ./QuestionTextBlock directly.
const QuestionTextBlockView = lazy(lazyWithRetry(() => import("./QuestionTextBlock"), "teacher-question-text"));
export function QuestionTextBlock(props: QuestionTextBlockProps) {
  return <Suspense fallback={<p>{promptText(props.text || "")}</p>}><QuestionTextBlockView {...props} /></Suspense>;
}
