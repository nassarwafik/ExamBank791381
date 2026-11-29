// CE2 (docs/enterprise-csharp-editor-review-ce.md §13) — the C# compiler's messages, READ from the text both C# runners already return:
// the on-device lab (tools/csharp-lab/Lab.cs: Roslyn's own Diagnostic text, the program parsed as "Program.cs") and the server's Runner
// (csc on "Program.cs"). Both give the learner's OWN line numbers. One message per line, in Roslyn's standard form:
//     Program.cs(12,17): error CS1002: ; expected
// Only the learner's file is read: a message about the book's classes ("CourseLibrary.cs(…)") or without a position ("Program.cs: error
// LAB0001: …") is left as text — never placed on a line it does not belong to. Nothing is guessed: a line that is not exactly this
// form is not a message. Pure: no React, no DOM.

export type CompilerMessage = { line: number; column: number; severity: "error" | "warning"; code: string; message: string };

const FORM = /^\s*Program\.cs\((\d{1,6}),(\d{1,6})\):\s+(error|warning)\s+([A-Z]{2,4}\d{4}):\s*(.*)$/;
/** At most this many are read (a long cascade of errors adds nothing past the first ones). */
export const COMPILER_MESSAGES_MAX = 50;

/** The positioned messages about the learner's program, in their order; duplicates (same place, same code) once. */
export function compilerMessagesOf(stderr: string): CompilerMessage[] {
  const out: CompilerMessage[] = [];
  const seen = new Set<string>();
  for (const raw of stderr.split(/\r?\n/)) {
    const m = FORM.exec(raw);
    if (!m) continue;
    const line = Number(m[1]), column = Number(m[2]);
    if (line < 1 || column < 1) continue;
    const key = line + ":" + column + ":" + m[4];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ line, column, severity: m[3] as "error" | "warning", code: m[4], message: m[5].trim() });
    if (out.length >= COMPILER_MESSAGES_MAX) break;
  }
  return out;
}

/** The text offset of (line, column) — 1-based, as the compiler counts — in `source`, clamped to the program. */
export function offsetOf(source: string, line: number, column: number): number {
  const lines = source.split("\n");
  const l = Math.min(Math.max(1, line), lines.length);
  let offset = 0;
  for (let i = 0; i < l - 1; i++) offset += lines[i].length + 1;
  return offset + Math.min(Math.max(1, column), lines[l - 1].length + 1) - 1;
}

/** Where the mark under an error ends (exclusive, 1-based): the word (or the one character) that starts at its column; past the line's
 *  end, its last character — so a «; expected» after the last token marks that token's end, never nothing. */
export function markEnd(lineText: string, column: number): { start: number; end: number } {
  if (!lineText.length) return { start: 1, end: 1 };
  const start = Math.min(column, lineText.length);
  const word = /^[\p{L}\p{N}_]+/u.exec(lineText.slice(start - 1));
  return { start, end: start + (word ? word[0].length : 1) };
}
