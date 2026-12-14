// BGB — the AUTHORING helpers of the Bagrut exam-solution books «حلول امتحانات بجروت» (docs/enterprise-bagrut-exam-books.md).
//
// An exam is written once, compactly, in scripts/bagrut-course/<courseId>/eYYYY….mjs with these helpers;
// scripts/build-bagrut-course.mjs turns it into the site's content files (manifest + one module per exam). Nothing here runs in
// the browser.
//
// Two kinds of block, never mixed:
//   • the EXAM itself — its words, drawings and printed listings — origin "book", sourced by the page to the exam PDF page;
//   • the ANSWERING — one practice block per thing the student answers, origin "teacher-enrichment", always in REVEAL mode: the
//     student answers, the answer turns green or red, the right answer and the worked solution show at once (owner, 2026-12-13:
//     «الطلاب ضعيفة تريد اجابة فورية»). The key and the solution stay on the server until the student answers.
//
// Inline text: `…` = a left-to-right run (an address, a command, a protocol name with marks) · **…** = bold.
import { plain, spans, dedent } from "../web-course/dsl.mjs";

export { plain, dedent };

const book = b => ({ ...b, origin: "book" });
const enr = b => ({ ...b, origin: "teacher-enrichment" });
const letters = ["أ", "ب", "ج", "د", "هـ", "و"];

// ── the exam (origin "book") ────────────────────────────────────────────────────────────────────────────────────────────
/** A paragraph of the exam as printed. */
export const STEM = md => book({ type: "text", spans: spans(md) });
/** A drawing of the exam: `sha` is the file name (sha256-16) of the protected image of this course, `alt` names every label. */
export const FIG = (sha, alt) => ({ _fig: sha, ...book({ type: "diagram", alt: plain(alt) }) });
/** A listing printed in the exam (router commands, an output): left-to-right, untouched. */
export const LISTING = code => book({ type: "code", language: "cli", dir: "ltr", code: dedent(code) });
/** A table printed in the exam (`ltr`: the indexes of its left-to-right columns). BGB-C1: `solver: true` — a table the solver adds
 *  (an example to trace), origin "teacher-enrichment". */
export const TABLE = (headers, rows, opts = {}) => (opts.solver ? enr : book)({
  type: "table", headers: headers.map(plain), rows: rows.map(r => r.map(plain)),
  ...(opts.ltr ? { columnDirs: headers.map((_, i) => (opts.ltr.includes(i) ? "ltr" : "rtl")) } : {}),
});

// ── the answering (origin "teacher-enrichment", reveal) ───────────────────────────────────────────────────────────────────
const solution = text => {
  const t = dedent(text);
  if (!t) throw new Error("BGB: every answer carries its worked solution");
  return plain(t);
};
/**
 * A multiple-choice question as printed: `options` in the exam's order (lettered أ ب ج د, or numbered 1–4 when `numbered`),
 * `right` the 0-based index of the right one, `why` the worked solution shown after any answer.
 */
export const MC = (prompt, options, right, why, opts = {}) => {
  if (!Number.isInteger(right) || right < 0 || right >= options.length) throw new Error("BGB: MC «right» must index an option: " + prompt);
  return enr({
    type: "practice", reveal: true,
    question: {
      kind: "multipleChoice", prompt: plain(prompt),
      options: options.map((o, i) => ({ id: "o" + (i + 1), text: (opts.numbered ? i + 1 + ". " : letters[i] + ". ") + plain(o), ...(i === right ? { correct: true } : {}) })),
      feedback: { explanation: solution(why) },
    },
  });
};
/** One statement of a «صحيح / غير صحيح» question: `answer` true = صحيح. */
export const TF = (statement, answer, why) => {
  if (typeof answer !== "boolean") throw new Error("BGB: TF needs true / false: " + statement);
  return enr({ type: "practice", reveal: true, question: { kind: "trueFalse", prompt: plain(statement), answer, feedback: { explanation: solution(why) } } });
};
/**
 * A written answer (a number, an address, a command): `answer` is the one shown as the right answer, `accept` other spellings
 * that are just as right («conf t»). Compared without case and extra spaces; Arabic-Indic digits count as digits.
 */
export const INPUT = (prompt, answer, why, accept = []) => {
  if (typeof answer !== "string" || !answer.trim()) throw new Error("BGB: INPUT needs its answer: " + prompt);
  return enr({
    type: "practice", reveal: true,
    question: { kind: "shortInput", prompt: plain(prompt), answer, ...(accept.length ? { accept } : {}), feedback: { explanation: solution(why) } },
  });
};
/** A note of the solver beside the exam (never the exam's words): a «tip» callout. */
export const NOTE = (title, md) => enr({ type: "callout", kind: "tip", title: plain(title), spans: spans(md) });

// ── BGB-C1: the programming books (899371b) ─────────────────────────────────────────────────────────────────────────────
// A C# block of the course is a program panel in the Reader (highlighting, line numbers, «نسخ الكود») and, while the book's tool bar
// offers the C# editor that runs, «افتح في محرر C#» — the student tries the program in the editor on the same page.
/** A C# listing printed in the exam (a piece of program to trace), as printed. */
export const CS = code => book({ type: "code", language: "csharp", dir: "ltr", code: dedent(code) });
/** A heading the solver adds above the worked program («الحل المقترح»). */
export const HEAD = text => enr({ type: "heading", level: 3, text: plain(text) });
/**
 * The worked solution of a writing question: a WHOLE program (its methods / classes and a `Main` that runs them on the exam's own
 * example), so «افتح في محرر C#» opens a program that runs as it is. `expect` (authoring only, never in the content) is what the
 * program prints — scripts/prove-bagrut-csharp.mjs compiles and runs every such program and compares; `random: true` for a program
 * whose output is random (it is only compiled and run). A written program has no automatic check: the exam's own answers to check
 * (what is printed, a value, how many times) are MC / TF / INPUT beside it.
 */
export const SOLUTION = (code, expect, opts = {}) => {
  if (typeof expect !== "string" && !opts.random) throw new Error("BGB-C1: a worked program states what it prints (or random: true)");
  return { _expect: opts.random ? null : expect, ...(opts.stdin ? { _stdin: opts.stdin } : {}), ...enr({ type: "code", language: "csharp", dir: "ltr", code: dedent(code) }) };
};

// ── structure ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** One page = one question (or one item «بند» of a question). `pdf`: the page of the exam PDF that prints it. */
export const Q = (title, pdf, blocks, opts = {}) => ({ title, pdf, blocks, ...opts });
