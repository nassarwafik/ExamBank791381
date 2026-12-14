import type { ClipboardEvent } from "react";

// A lab exercise's text (its intro, goals, hints, explanation) wraps every command and address in invisible direction marks
// (U+2066 … U+2069), so they read left to right inside the Arabic text. Copied as is, those marks travel with the command: pasted
// into the lab's terminal or an address field, the line looks right but is refused. So a copy from the exercise's text puts on the
// clipboard the selected text WITHOUT the direction marks (docs/enterprise-bagrut-exam-books.md §12.5). What is shown never changes,
// and a copy from a text field (the terminal's own input, an address field) is left to the browser.
const DIRECTION_MARKS = /[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** The text without its invisible direction marks. Pure. */
export const withoutDirectionMarks = (text: string): string => text.replace(DIRECTION_MARKS, "");

/** `onCopy` of an exercise's text: the plain selected text, without direction marks, when it carries any. */
export function copyWithoutDirectionMarks(e: ClipboardEvent<HTMLElement>): void {
  const target = e.target as Element | null;
  if (target && typeof target.closest === "function" && target.closest("input, textarea, [contenteditable='true']")) return;
  const selected = typeof window !== "undefined" ? window.getSelection()?.toString() ?? "" : "";
  const plain = withoutDirectionMarks(selected);
  if (!selected || plain === selected || !e.clipboardData) return;
  e.clipboardData.setData("text/plain", plain);
  e.preventDefault();
}
