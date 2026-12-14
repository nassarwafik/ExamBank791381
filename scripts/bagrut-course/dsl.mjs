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
/**
 * BGB3 Review Fix 4 — a note FOR THE TEACHER about the answer above it (a misprint, what is accepted, the answer decided). It names the
 * answer, so it is never a callout on the page (visible before the student answers): the generator appends it to the worked solution
 * of the nearest practice block before it on the same page — or of the one whose prompt starts with `to` (Review Fix 5) — which the
 * server sends only after an answer to that block (§12.8, §12.9).
 */
export const TEACHER = (md, to) => {
  // Review Fix 5 — a note about one answer of a question with several is aimed at that answer: `to` is the start of its prompt (a
  // note placed after the last blank, about the first, was shown with the last one's solution: answering it first gave the first away)
  if (to !== undefined && (typeof to !== "string" || !to.trim())) throw new Error("BGB: TEACHER aims at an answer by the start of its prompt");
  return { _teacher: [{ md: dedent(md), ...(to !== undefined ? { to: plain(to) } : {}) }] };
};
/** Review Fix 5 — several notes at one place in the page (one block number), each aimed at its answer: [[to, md], …]. */
export const TEACHERS = (...notes) => ({ _teacher: notes.map(([to, md]) => TEACHER(md, to)._teacher[0]) });
/** TN1 — a block of the page (e.g. a NOTE about the exam's text, which the student needs) that ALSO carries a TEACHER note for the
 *  answer before it (or the one `to` names): the block keeps its slot and its id, the note joins that answer's worked solution. */
export const TEACHER_TOO = (block, md, to) => ({ ...block, _teacher: TEACHER(md, to)._teacher });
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

// ── BGB-A1 (899271b, الأتمتة): the machines ───────────────────────────────────────────────────────────────────────────
// A question «ابنوا / أكمِلوا الآلة» is answered in the book's own «صمّم الآلة» exercise (AUTO-A3 for a finite automaton, AUTO-A10 for a
// push-down automaton or a Turing machine): the SERVER judges the learner's machine against the reference, and — REVEAL, owner decision
// 2026-12-14 — answers every judged machine with the reference machine and the worked solution. The reference never reaches the
// browser before an answer. `lang` / `fn` (authoring only, never emitted) are the declared language / function: the course's proof test
// checks the reference against them, the examples against them, and that the reference passes the real judge under the task's rules.
// A machine printed in the exam may also be offered to run step by step (`TRACE`, the book's simulator «تتبّع الآلة خطوة بخطوة»).
export { dfa, nfa, pda, tm } from "../automata-course/dsl.mjs";
import { DESIGN, DESIGN_MACHINE, SIM, LAB_START } from "../automata-course/dsl.mjs";

/** «ابنِها في مختبر الآلات»: an empty machine of the kind and alphabet in the book's lab — for a machine too big for «صمّم الآلة» (more
 *  than 12 states); nothing is checked, the solution machine follows on its own page (TRACE). */
export const BUILD_IN_LAB = ({ machine, alphabet, description, title }) => LAB_START({ machine, alphabet, title: title ?? "ابنِها في مختبر الآلات", description: plain(description) });

/** «الكلمة w تتبع للّغة L» (صحيح / غير صحيح): `lang` (authoring only) lets the course test prove the answer on the word itself. */
export const WORD_IN = (lang, w, answer, why, statement) =>
  ({ ...TF(statement ?? ("الكلمة `" + (w || "ε") + "` تتبع للّغة L."), answer, why), _prove: { lang, word: w } });

/** A formula printed in the exam (a language, a tape): left-to-right, untouched. */
export const FORMULA = text => book({ type: "code", language: "text", dir: "ltr", code: dedent(text) });

/** «ابنوا أوتومات منتهيًا…»: the learner builds a DFA / an NFA; `reference` a dfa()/nfa(), `lang` a predicate of the language. */
export const BUILD_FA = ({ intro, machine, alphabet, maxStates, complete, accept = [], reject = [], reference, lang, langMax, why, hints, title }) => {
  const b = DESIGN({ intro: plain(intro), machine, alphabet, maxStates, complete, accept, reject, reference, lang, langMax, explanation: solution(why), hints: hints?.map(plain), title: title ?? "ابنِ الآلة وافحصها" });
  return { ...b, reveal: true };
};
/** «ابنوا أوتومات راصّة / آلة تورنغ…»: `reference` a pda()/tm(); `lang` (recognize) or `fn` with mode "compute". */
/** `shallow` (authoring only): the language's shortest word is longer than the judge's bounded length, so the judge cannot tell a wrong
 *  machine — the page must say so to the learner; the course test then checks only that the reference itself is judged right. */
export const BUILD_MACHINE = ({ intro, reference, maxStates, mode, maxLength, accept = [], reject = [], compute = [], lang, fn, langMax, why, hints, title, shallow }) => {
  const b = DESIGN_MACHINE({ intro: plain(intro), reference, maxStates, mode, maxLength, accept, reject, compute, lang, fn, langMax, explanation: solution(why), hints: hints?.map(plain), title: title ?? "ابنِ الآلة وافحصها" });
  return { ...b, reveal: true, ...(shallow ? { _shallow: true } : {}) };
};
/** A machine of the exam to run step by step (enrichment over the exam's drawing): the simulator with a few words to try. */
/** `tapes` (authoring only): [input, the tape after it, without ├ and the blanks at its ends] — the course test runs each one. */
export const TRACE = (machine, { words, title, description, layout, lang, langMax, tapes } = {}) =>
  SIM(machine, { title: title ?? "شغّل الآلة خطوة بخطوة", ...(description ? { description: plain(description) } : {}), ...(words ? { words } : {}), ...(layout ? { layout } : {}), ...(lang ? { lang, langMax } : {}), ...(tapes ? { tapes } : {}), bookOnly: true });

// ── structure ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** One page = one question (or one item «بند» of a question). `pdf`: the page of the exam PDF that prints it. */
export const Q = (title, pdf, blocks, opts = {}) => ({ title, pdf, blocks, ...opts });
