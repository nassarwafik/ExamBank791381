// DS-A2 — the AUTHORING helpers of the course «مبنى المعطيات» (docs/enterprise-data-structures-course.md).
//
// A unit is written once in scripts/ds-course/uNN.mjs with these helpers; scripts/build-ds-course.mjs turns it into the site's
// content files. Nothing here runs in the browser.
//
// Inline text: `…` = a left-to-right run (code, names, values) · **…** = bold · __…__ = a term. Write EVERY piece of code or
// punctuation-bearing value in `…`, also in exercise prompts, options, explanations and titles (see `iso` below).
// Provenance: what the book «مقدّمة في مباني المعلومات بلغة C#» says (its definitions, class tables, code, examples and exercises,
// shortened where the owner asked for a shorter text) is origin "book"; everything the author ADDS — the traces, the lab, the
// drawings, the exercises, «نحلّ معًا», the owner's own stack / queue question sheets, clarifications — is "teacher-enrichment".
// The X* helpers are the enrichment forms of the text helpers.
//
// Programs: TRACE records a C# program step by step with the course interpreter (cs-lite.mjs); `prove` on an exercise runs a
// program and compares its output. Every such program is ALSO compiled and run by the real C# compiler (prove-dotnet.mjs →
// proofs.json), and ds-course.proof.test.ts requires both outputs to be equal.
import { createHash } from "node:crypto";
import { run } from "./cs-lite.mjs";
import * as A from "../automata-course/dsl.mjs";

const { spans, plain, P, VIS, ADDED, TRUE_FALSE } = A;
export { spans, plain, P, VIS, ADDED, TRUE_FALSE };

/**
 * Code inside a PLAIN string (an exercise prompt, an option, an explanation, a table cell, a title): the reader shows such strings
 * as right-to-left text, where `st.Push(x);` would be reordered. A `…` run is therefore kept left-to-right with the Unicode
 * isolates U+2066 … U+2069 (invisible; the same idea as the U+200E marks in the summary booklet). Rich text (P, callouts, list
 * items) needs none: there a `…` run is a left-to-right span.
 */
export const LRI = "\u2066", PDI = "\u2069";
export const iso = s => (typeof s === "string" ? s.replace(/`([^`]+)`/g, LRI + "$1" + PDI) : s);
/** The text without its isolates (for comparing with a program's output). */
export const bare = s => s.replaceAll(LRI, "").replaceAll(PDI, "");
const isoExtra = extra => ({ ...extra, ...(extra.hints ? { hints: extra.hints.map(iso) } : {}) });
// the shared helpers, with code runs kept left-to-right wherever the content model holds a plain string
export const H = (text, level) => A.H(iso(text), level);
const callout = fn => (title, md) => (md === undefined ? fn(title) : fn(iso(title), md));
export const DEF = callout(A.DEF), NOTE = callout(A.NOTE), REM = callout(A.REM), TIP = callout(A.TIP), SUM = callout(A.SUM), CLAR = callout(A.CLAR);
export const LIST = (items, opts = {}) => A.LIST(items.map(it => (Array.isArray(it) ? [iso(it[0]), it[1]] : it)), { ...opts, ...(opts.title ? { title: iso(opts.title) } : {}) });
export const OL = (items, opts = {}) => LIST(items, { ...opts, variant: "ordered" });
export const TABLE = (headers, rows, opts = {}) => A.TABLE(headers.map(iso), rows.map(r => r.map(iso)), { ...opts, ...(opts.caption ? { caption: iso(opts.caption) } : {}) });
export const EX = ({ title, prompt, steps = [], result, explanation, mode }) => A.EX({ title: iso(title), prompt: iso(prompt), steps: steps.map(st => (typeof st === "string" ? iso(st) : { text: iso(st.text), note: iso(st.note) })), result: iso(result), explanation: iso(explanation), ...(mode ? { mode } : {}) });
export const GUIDED = ({ title, prompt, steps, result, explanation }) => A.GUIDED({ title: iso(title), prompt, steps, result, explanation: iso(explanation) });
export const MC = (prompt, options, explanation, extra = {}) => A.MC(iso(prompt), options.map(iso), iso(explanation), isoExtra(extra));
export const TF = (prompt, answer, explanation, extra = {}) => A.TF(iso(prompt), answer, iso(explanation), isoExtra(extra));
export const SHORT = (prompt, answer, explanation, extra = {}) => A.SHORT(iso(prompt), answer, iso(explanation), isoExtra(extra));
export const CLASSIFY = (prompt, groups, items, explanation, extra = {}) => A.CLASSIFY(iso(prompt), groups.map(iso), items.map(([t, g]) => [iso(t), g]), iso(explanation), isoExtra(extra));
export const MATCH = (prompt, pairs, explanation, extra = {}) => A.MATCH(iso(prompt), pairs.map(([l, r]) => [iso(l), iso(r)]), iso(explanation), isoExtra(extra));
export const ORDER = (prompt, inOrder, explanation, extra = {}) => A.ORDER(iso(prompt), inOrder.map(iso), iso(explanation), isoExtra(extra));
/** Word bank: the text may hold `code`; the [[answers]] and the distractors are words of the bank and stay as written. */
export const WORDS = (prompt, text, distractors, explanation, extra = {}) => A.WORDS(iso(prompt), iso(text), distractors, iso(explanation), isoExtra(extra));
export const PTABLE = (headers, rows, opts = {}) => A.PTABLE(headers.map(iso), rows.map(r => r.map(c => (typeof c === "string" ? iso(c) : c))), { ...opts, ...(opts.caption ? { caption: iso(opts.caption) } : {}) });

const enr = b => ({ ...b, origin: "teacher-enrichment" });
const x = fn => (...a) => ADDED(fn(...a));
// the same text helpers, for what the author adds
export const XP = x(P), XH = x(H), XDEF = x(DEF), XNOTE = x(NOTE), XREM = x(REM), XTIP = x(TIP), XSUM = x(SUM), XLIST = x(LIST), XOL = x(OL), XTABLE = x(TABLE), XEX = x(EX);

/**
 * DS0 — a block added to a page that learners already have: it takes the id `…-c01` and no number, so the numbered blocks after it keep
 * their ids (and the learners' answers). `key` = a letter other than b and two digits, unique on its page, never changed afterwards.
 */
export const ADD = (key, block) => ({ ...block, _own: key });

/** Removes the common indentation of a template literal and its first / last blank lines. */
export function dedent(text) {
  const lines = text.replace(/\t/g, "    ").split("\n");
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  const pad = Math.min(...lines.filter(l => l.trim()).map(l => l.match(/^ */)[0].length));
  return lines.map(l => l.slice(pad).trimEnd()).join("\n");
}
/** A C# listing of the book. */
export const CS = code => ({ type: "code", language: "csharp", dir: "ltr", code: dedent(code), origin: "book" });
/** A C# listing the author adds. */
export const XCS = code => enr({ type: "code", language: "csharp", dir: "ltr", code: dedent(code) });
/** Plain left-to-right text (a printed output, a formula). */
export const OUT = text => ({ type: "code", language: "text", dir: "ltr", code: dedent(text), origin: "book" });
export const XOUT = text => enr({ type: "code", language: "text", dir: "ltr", code: dedent(text) });

/** A class table of the book: rows [signature, description] (+ the efficiency when given). */
export const API = (name, rows, opts = {}) => {
  const eff = rows.some(r => r.length > 2);
  return TABLE(eff ? ["العملية", "الوصف", "النجاعة"] : ["العملية", "الوصف"], rows.map(r => (eff ? [r[0], r[1], r[2] ?? ""] : [r[0], r[1]])), { caption: opts.caption ?? "واجهة الفئة `" + name.replaceAll("`", "") + "`", ltr: eff ? [0, 2] : [0] });
};

// ── programs ──────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * A program of the course: `code` is what the learner sees. When it has no Main (the book often prints one operation), `run`
 * is the hidden driver — the statements that build the given structure and call the operation. `lib` = hidden helper code the
 * shown code calls (operations or classes printed elsewhere on the page: CopyStack …), a string or a list of strings.
 */
export function program({ code, run: driver, lib, stdin, allowError, quiet }) {
  const shown = dedent(code);
  const hidden = driver ? dedent(driver) : null;
  const extra = lib ? [lib].flat().map(dedent).join("\n") : null;
  const source = shown + (extra ? "\n" + extra : "") + (hidden ? "\npublic static void __Run()\n{\n" + hidden + "\n}" : "");
  const id = createHash("sha256").update(JSON.stringify([shown, extra, hidden, stdin ?? ""])).digest("hex").slice(0, 16);
  return { id, code: shown, lib: extra, driver: hidden, stdin: stdin ?? "", source, shownLines: shown.split("\n").length, entry: hidden ? "__Run" : "Main", allowError: !!allowError, quiet: quiet ?? [] };
}
// CS-B2 (docs/enterprise-csharp-simulator-to-editor-csb.md §9) — the program «افتح في محرر C#» opens for a traced program.
/** As the on-device lab and the Runner decide whether a program brings its own class (tools/csharp-lab/Lab.cs DeclaresClass). */
export const DECLARES_CLASS = /\bclass\s+[A-Za-z_]/;
const HAS_MAIN = /\bstatic\s+[\w<>[\]]+\s+Main\s*\(/;
const TYPE_HEAD = /^(?:(?:public|private|protected|internal|static|abstract|sealed|partial)\s+)*(?:class|struct|interface|enum|record)\b/;
const indent4 = text => text.split("\n").map(l => (l.trim() ? "    " + l : l)).join("\n");
/** The text with its string / char literals and comments blanked (their length kept), so braces and words in them are not counted. */
function codeOnly(text) {
  return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, m => m.replace(/[^\n]/g, " "));
}
/** Whether every declaration at the top level of `text` is a type (a program complete with its classes; nothing outside a class). */
export function onlyTypes(text) {
  const src = codeOnly(text);
  let depth = 0, head = "", types = 0;
  for (const ch of src) {
    if (ch === "{") { if (depth === 0) { if (!TYPE_HEAD.test(head.trim())) return false; types++; head = ""; } depth++; }
    else if (ch === "}") { depth--; if (depth < 0) return false; }
    else if (depth === 0) { if (ch === ";") { if (head.trim()) return false; head = ""; } else head += ch; }
  }
  return depth === 0 && types > 0 && !head.trim();
}
/**
 * The program the C# editor of the book's tool bar runs for a course program — what «افتح في محرر C#» under its trace opens:
 *   • the shown code, then the hidden helpers (`lib`), then the hidden driver as `static void Main()` — every name the trace ran with,
 *     so the reader sees the operation AND the call that was traced, and can change either;
 *   • a program complete with its classes (nothing outside a class) is the program as shown;
 *   • when a class is declared beside members (an operation, the driver's Main), everything goes inside `public class Program { … }`
 *     written out — the lab adds that class only to a program that declares none. Otherwise the lab adds it, as for every book example.
 * prove-dotnet.mjs compiles and runs exactly this text, as the lab would, with the real C# compiler (proofs.json → `editor`).
 */
export function editorSource(prog) {
  const head = prog.code.split("\n")[0];
  if (prog.driver && HAS_MAIN.test(prog.code + "\n" + (prog.lib ?? ""))) throw new Error("editorSource: a program with a hidden driver must not declare Main: " + head);
  if (!prog.driver && !HAS_MAIN.test(prog.code)) throw new Error("editorSource: a program without a hidden driver needs its own Main: " + head);
  if (!prog.driver && !prog.lib && onlyTypes(prog.code)) return prog.code;
  const body = [prog.code, prog.lib, prog.driver ? "static void Main()\n{\n" + indent4(prog.driver) + "\n}" : null].filter(Boolean).join("\n\n");
  if (!DECLARES_CLASS.test(body)) return body;
  if (/\b(?:class|struct|interface|enum|record)\s+Program\b/.test(codeOnly(body))) throw new Error("editorSource: a type named Program beside members cannot go inside class Program: " + head);
  return "public class Program\n{\n" + indent4(body) + "\n}";
}

/** Runs a program with the course interpreter. */
export function execute(prog, maxSteps = 400) {
  return run(prog.source, { shown: prog.shownLines, entry: prog.entry, stdin: prog.stdin, maxSteps, allowError: prog.allowError, quiet: prog.quiet });
}
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The compact step list the activity reads: frames / objects are written only when they changed. */
function compact(steps, out) {
  let f = null, h = null;
  return steps.map(s => {
    const o = { l: s.line, n: s.note, o: s.out.length };
    if (!out.startsWith(s.out)) throw new Error("a step's output is not a prefix of the final output");
    if (!sameJson(s.frames, f)) { o.f = s.frames; f = s.frames; }
    if (!sameJson(s.objs, h)) { o.h = s.objs; h = s.objs; }
    if (s.error) o.e = true;
    return o;
  });
}

/**
 * DS2 — the calls of a RECURSIVE run, for «شجرة الاستدعاءات»: per step the numbers of the calls on the stack (null = as the step
 * before), and [step, value] for every step that returns one. A key of its own beside the steps, so a reader that does not know it
 * reads the trace as before. Written only when a method ran inside itself.
 */
function flowOf(steps) {
  const recursive = steps.some(s => { const names = s.frames.map(f => f.name); return new Set(names).size < names.length; });
  if (!recursive) return null;
  let last = null;
  return {
    calls: steps.map(s => { if (sameJson(s.calls, last)) return null; last = s.calls; return s.calls; }),
    returns: steps.flatMap((s, i) => (s.ret === undefined ? [] : [[i, s.ret]])),
  };
}
const flowConfig = steps => { const flow = flowOf(steps); return flow ? { flow } : {}; };

/**
 * «تتبّع البرنامج على مبنى المعطيات» (simulation / ds-trace / v1) on a program. `given` says, in words, what the hidden driver
 * prepared (shown above the trace). CS-B2: `program` is the whole program for the C# editor (`editorSource`: the code, the hidden
 * helpers and the driver as Main). `max` = the longest trace allowed (default 150 steps; keep examples short). `quiet` = names
 * of helper operations that run without steps of their own (CopyStack, IsOpenBracket …). DS2: `cases` = the same code on other inputs
 * ([{ label, run, given, stdin?, allowError? }] — an empty structure, one cell …), chosen in the player; `input` names the first one.
 */
export function TRACE({ title, code, run: driver, lib, stdin, given, description, max = 150, allowError, quiet, input, cases = [] }) {
  const one = c => {
    const prog = program({ code, run: c.run, lib, stdin: c.stdin, allowError: c.allowError, quiet });
    const r = execute(prog, c.max ?? max);
    if (!r.steps.length) throw new Error("TRACE «" + title + "»: the program has no step in the shown code");
    return { prog, out: r.out, error: r.error, steps: r.steps.length, config: { code: prog.code, program: editorSource(prog), ...(c.given ? { given: c.given } : {}), ...(prog.stdin ? { stdin: prog.stdin } : {}), out: r.out, ...flowConfig(r.steps), steps: compact(r.steps, r.out) } };
  };
  const main = one({ run: driver, stdin, given, allowError });
  if (cases.length && !input) throw new Error("TRACE «" + title + "»: with `cases`, `input` names the first input");
  const more = cases.map(c => ({ label: c.label, ...one(c) }));
  return enr({
    type: "simulation", simulationType: "ds-trace", version: 1, title: iso(title ?? "تتبّع البرنامج خطوة بخطوة"),
    ...(description ? { description: iso(description) } : {}),
    capabilities: { fullscreen: true, reset: true, interactive: true },
    config: { ...main.config, ...(more.length ? { input, cases: more.map(({ label, config: { code: _same, ...c } }) => ({ label, ...c })) } : {}) },
    fallback: { text: "تتبّع تفاعلي لبرنامج C# خطوة بخطوة (" + main.steps + " خطوة)" + (main.out.trim() ? "؛ ناتج البرنامج: " + main.out.trim().replace(/\n/g, " ↵ ") : "") + "." },
    _prog: main.prog, _out: main.out, _error: main.error, ...(more.length ? { _cases: more } : {}),
  });
}
/**
 * DS2 — «منحنيات النموّ» (simulation / ds-growth / v1): how the number of operations of several programs grows with n. The counts are
 * never typed: each program counts its own operations and prints them, and that very program is proven by the real C# compiler.
 *   what      what is counted, in words («عدد المقارنات»)
 *   ns        the sizes measured, ascending
 *   programs  [{ name, order: "O(n)", code (a method `static … Name(int n)` that RETURNS its count), call: n => "CountX(" + n + ")" }]
 */
export function GROWTH({ title, description, what, ns, programs, note }) {
  const series = programs.map(p => {
    const method = /(\w+)\s*\(int n\)/.exec(p.code)?.[1];
    const prog = program({ code: p.code, lib: p.lib, run: ns.map(n => "Console.WriteLine(" + (p.call ? p.call(n) : method + "(" + n + ")") + ");").join("\n"), quiet: [method, ...(p.quiet ?? [])] });
    const r = execute(prog, 5000);
    const counts = r.out.trim().split("\n").map(Number);
    if (r.error || counts.length !== ns.length || !counts.every(c => Number.isInteger(c) && c >= 0)) throw new Error("GROWTH «" + title + "» / " + p.name + ": " + (r.error ?? r.out));
    return { config: { name: p.name, order: p.order, code: prog.code, counts }, prog, out: r.out };
  });
  return enr({
    type: "simulation", simulationType: "ds-growth", version: 1, title: iso(title), ...(description ? { description: iso(description) } : {}),
    capabilities: { fullscreen: true, reset: true, interactive: true },
    config: { what, ns, series: series.map(x => x.config), ...(note ? { note } : {}) },
    fallback: { text: iso(what + " عند n = " + ns.at(-1) + ": " + series.map(x => x.config.name + " (" + x.config.order + ") " + x.config.counts.at(-1)).join("؛ ") + ".") },
    _proves: series.map(x => ({ type: "output", prog: x.prog, out: x.out })),
  });
}
/** Every traced program of an authored block: its own, and the ones of a trace's other inputs. `config` is what the activity reads. */
export const tracedOf = b => (b._prog ? [{ prog: b._prog, config: b.simulationType === "ds-trace" ? b.config : b.config.trace }, ...(b._cases ?? [])] : []);
/** Every program an authored block is proven with. */
export const provesOf = b => [b._prove, ...(b._proves ?? [])].filter(Boolean);
/** The output of a program (for writing an answer key from the run itself — still proven against real C#). */
export const output = spec => execute(program(spec)).out;

// CS-B3 (docs/enterprise-csharp-simulator-to-editor-csb.md §10) — the program «افتح في محرر C#» opens for a «مختبر المبنى»: a STARTER
// that builds the very structure the lab starts with, under the lab's own name, and prints it. A lab runs no program, so there is
// none to copy: the tool writes one from the lab's values, with the book's idioms (stackOf / queueOf / chainOf / treeOf below, the
// ones every hidden driver of the course uses), and states what it must print — computed from the VALUES, not from the program:
//   • a stack / a queue: `Console.WriteLine(name)` — the class's own ToString, the line the lab shows («[3,2,1]», head first);
//   • a chain: its values from the first cell, each followed by a space; `p` starts at the first cell, as the lab's «p = Head»;
//   • a tree: its values in pre-order (the book's PreOrder); a search tree: in order (the book's InOrder) — so ascending.
// The program is proven like every program of the course (interpreter and real compiler: it prints exactly that), and its editor
// form is compiled as the on-device lab compiles it (proofs.json → `editor`).
/** The name the activity gives a lab whose author gave none (src/learning/activities/ds.ts readDsLab). */
export const LAB_DEFAULT_NAME = { stack: "s", queue: "q", chain: "chain", tree: "t", bst: "t" };
export const LAB_STARTER_HINT = "// جرّب هنا العمليات التي نفّذتها في المختبر، ثم شغّل البرنامج.";
const STARTER_LINE_MAX = 100;
const WALKS = {
  pre: { name: "PreOrder", body: ["Console.Write(bt.GetValue() + \" \");", "PreOrder(bt.GetLeft());", "PreOrder(bt.GetRight());"] },
  in: { name: "InOrder", body: ["InOrder(bt.GetLeft());", "Console.Write(bt.GetValue() + \" \");", "InOrder(bt.GetRight());"] },
};
const walkOf = (t, how) => (t === null || t === undefined ? [] : !Array.isArray(t) ? [t] : how === "pre" ? [t[0], ...walkOf(t[1], how), ...walkOf(t[2], how)] : [...walkOf(t[1], how), t[0], ...walkOf(t[2], how)]);
/** { code, out }: the starter program of a lab and what it must print. */
export function labStarter(structure, opts = {}) {
  const name = opts.name ?? LAB_DEFAULT_NAME[structure], type = opts.type ?? "int";
  if (!name) throw new Error("labStarter: unknown structure " + structure);
  if (["p", "Pos", "Left", "Right"].includes(name)) throw new Error("labStarter: the lab's name «" + name + "» is a name the starter program uses");
  const main = lines => "static void Main()\n{\n" + indent4(lines.join("\n")) + "\n}";
  if (structure === "stack" || structure === "queue") {
    const values = opts.values ?? [];
    const build = structure === "stack" ? stackOf(name, type, [...values].reverse()) : queueOf(name, type, values);
    return { code: main([build, LAB_STARTER_HINT, "Console.WriteLine(" + name + ");"]), out: "[" + (structure === "stack" ? [...values].reverse() : values).join(",") + "]\n" };
  }
  if (structure === "chain") {
    const values = opts.values ?? [];
    const print = ["Node<" + type + "> Pos = " + name + ";", "while (Pos != null)", "{", "    Console.Write(Pos.GetValue() + \" \");", "    Pos = Pos.GetNext();", "}", "Console.WriteLine();"];
    return { code: main([chainOf(name, type, values), "Node<" + type + "> p = " + name + ";", LAB_STARTER_HINT, ...print]), out: values.map(v => v + " ").join("") + "\n" };
  }
  if (structure !== "tree" && structure !== "bst") throw new Error("labStarter: unknown structure " + structure);
  const tree = opts.tree ?? null;
  const walk = WALKS[structure === "bst" ? "in" : "pre"];
  // a long tree is built from its two subtrees first, so no line runs far past the editor's width
  let build = [treeOf(name, tree)];
  if (build[0].length > STARTER_LINE_MAX && Array.isArray(tree)) build = [treeOf("Left", tree[1]), treeOf("Right", tree[2]), "BinNode<int> " + name + " = new BinNode<int>(Left, " + tree[0] + ", Right);"];
  const method = "static void " + walk.name + "(BinNode<int> bt)\n{\n" + indent4(["if (bt == null)", "    return;", ...walk.body].join("\n")) + "\n}";
  return { code: method + "\n\n" + main([...build, LAB_STARTER_HINT, walk.name + "(" + name + ");", "Console.WriteLine();"]), out: walkOf(tree, structure === "bst" ? "in" : "pre").map(v => v + " ").join("") + "\n" };
}

/** «مختبر مبنى المعطيات» (simulation / ds-lab / v1). structure: "stack" | "queue" | "chain" | "bst" | "tree". */
export function LAB(structure, opts = {}) {
  const NAMES = { stack: "مختبر الراصّة", queue: "مختبر الدور", chain: "مختبر سلسلة الخلايا", bst: "مختبر شجرة البحث الثنائية", tree: "مختبر الشجرة الثنائية" };
  const tree = structure === "bst" || structure === "tree";
  const starter = labStarter(structure, opts);
  const prog = program({ code: starter.code });
  const ran = execute(prog);
  if (ran.error || ran.out !== starter.out) throw new Error("LAB «" + (opts.title ?? NAMES[structure]) + "»: the starter program does not print the lab's structure: " + JSON.stringify(ran.error ?? ran.out) + " ≠ " + JSON.stringify(starter.out));
  return enr({
    type: "simulation", simulationType: "ds-lab", version: 1, title: iso(opts.title ?? NAMES[structure]),
    ...(opts.description ? { description: iso(opts.description) } : {}),
    capabilities: { fullscreen: true, reset: true, interactive: true },
    config: { structure, ...(opts.name ? { name: opts.name } : {}), ...(tree ? { tree: opts.tree ?? null } : { valueType: opts.type ?? "int", values: opts.values ?? [] }), program: editorSource(prog) },
    fallback: { text: opts.fallback ?? NAMES[structure] + ": نشاط تفاعلي تنفّذ فيه عمليات المبنى وترى الرسم يتغيّر." },
    _starter: prog, _prove: { type: "output", prog, out: starter.out, loose: true },
  });
}

/**
 * A drawing (interactive-diagram / ds-figure / v1). panels: { kind: "stack" | "queue", items, label? } (stack items from the head
 * down; queue items from the head) · { kind: "chain", items, pointers?: [[name, index]], hi?: [index], label? } ·
 * { kind: "tree", tree: [value, left, right], pointers?: [[name, "LR"]], hi?: ["L"], facts?: true, label? }.
 */
export function FIG(title, panels, opts = {}) {
  const said = p => (p.kind === "tree" ? "شجرة ثنائية" : p.kind === "chain" ? "سلسلة خلايا: " + p.items.join(" ← ") + " ← null" : (p.kind === "stack" ? "راصّة من الرأس إلى القاع: " : "دور من الرأس إلى النهاية: ") + (p.items.join("، ") || "فارغ")) + (p.label ? " (" + p.label + ")" : "");
  return enr({
    type: "interactive-diagram", interactionType: "ds-figure", version: 1, title: iso(title),
    ...(opts.description ? { description: iso(opts.description) } : {}),
    capabilities: { fullscreen: true },
    config: { panels: panels.map(p => (p.label ? { ...p, label: iso(p.label) } : p)) },
    fallback: { text: iso(opts.fallback ?? "رسم: " + panels.map(said).join("؛ ") + ".") }   /* plain text: a caption's `code` must not show its marks */,
  });
}

/**
 * Attaches a proof to an exercise: the program's real output must be `out` (the proof test runs it on the interpreter AND compares
 * with the real compiler's recorded output). For a multiple-choice question the correct option must contain `out` (or be
 * contained in it) unless `loose: true`; for a short answer the key must equal it.
 */
export const proved = (block, spec) => ({ ...block, _prove: { type: "output", prog: program(spec), out: spec.out, loose: !!spec.loose } });

/** The same, for «how many times does this statement run?»: the number of trace steps on the line whose text is `line`. */
export const provedCount = (block, spec, line, count) => ({ ...block, _prove: { type: "count", prog: program(spec), line, count } });

// ── hidden-driver snippets: the «given» structure of a question ───────────────────────────────────────────────────────
const csLit = (v, type) => (type === "char" ? "'" + v + "'" : type === "string" ? "\"" + v + "\"" : String(v));
/** A stack given from its HEAD down: stackOf("st", "int", [11, 3, 5]) → 11 is the head. */
export const stackOf = (name, type, topFirst) => [`Stack<${type}> ${name} = new Stack<${type}>();`, ...[...topFirst].reverse().map(v => `${name}.Push(${csLit(v, type)});`)].join("\n");
/** A queue given from its HEAD to its tail. */
export const queueOf = (name, type, headFirst) => [`Queue<${type}> ${name} = new Queue<${type}>();`, ...headFirst.map(v => `${name}.Insert(${csLit(v, type)});`)].join("\n");
/** A chain of cells given from its first cell. */
export const chainOf = (name, type, values) => `Node<${type}> ${name} = ${values.reduceRight((next, v) => `new Node<${type}>(${csLit(v, type)}${next ? ", " + next : ""})`, "") || "null"};`;
/** A binary tree of ints written [value, left, right] (a bare value is a leaf). */
export const treeOf = (name, tree) => {
  const e = t => (t === null || t === undefined ? "null" : !Array.isArray(t) ? `new BinNode<int>(${t})` : t[1] == null && t[2] == null ? `new BinNode<int>(${t[0]})` : `new BinNode<int>(${e(t[1])}, ${t[0]}, ${e(t[2])})`);
  return `BinNode<int> ${name} = ${e(tree)};`;
};

// ── DS-A3: questions by difficulty, solved ones and homework with a solution window ───────────────────────────────────
/** The three difficulty levels, easiest first. Questions of a page are written in this order. */
export const LEVELS = ["سهل", "متوسط", "متقدّم"];
/** The heading of a question on a «… محلولة» or «وظيفة: …» page: «سؤال 3 · متوسط — title». */
export function QH(n, level, title) {
  if (!LEVELS.includes(level)) throw new Error("QH: the level is one of " + LEVELS.join(" / "));
  return enr({ type: "heading", level: 3, text: iso("سؤال " + n + " · " + level + (title ? " — " + title : "")), _question: { n, level } });
}
/**
 * The «الحل» button of a homework question (guided / ds-solution / v1): pressing it opens a window with the solution.
 *   steps      the reasoning, one sentence per step (inline markup) — at least one
 *   answer     the final answer in one line (optional)
 *   code       the solution's C# code (for a writing question)
 *   checklist  what a correct solution must contain (plain strings with `code` runs)
 *   trace      { code?, run?, lib?, given?, quiet?, max? } — the recorded trace shown in the window; `code` defaults to the
 *              solution's code. The program is proven like every TRACE.
 *   prove      { code?, run, lib?, out } — when there is code but no trace: the program must print `out` (so no solution code
 *              is ever shown without having been compiled and run).
 * DS2 adds:
 *   hints        2–4 plain strings, from a nudge to almost the way, shown one at a time BEFORE the button
 *   after        figure panels: the structures after the run
 *   efficiency   the degree and its reason, in one or two sentences
 *   tests        [{ given, run, out, lib?, allowError? }] — edge cases: each is run with the solution's code and must print `out`; the
 *                table shows `given` and that output (`result` replaces the shown text, for an output that needs words)
 *   mistakes     common mistakes, one sentence each
 *   alternative  { why, code?, run?, lib?, out? } — another way; its code needs a `run` and its `out`
 */
export function SOLUTION({ title = "الحل", steps, answer, code, checklist, trace, prove, note, hints, after, efficiency, tests, mistakes, alternative, quiet, lib }) {
  if (!Array.isArray(steps) || !steps.length) throw new Error("SOLUTION «" + title + "»: at least one step");
  const shown = code ? dedent(code) : undefined;
  if (shown && !trace && !prove) throw new Error("SOLUTION «" + title + "»: code needs a `trace` or a `prove` (it must be compiled and run)");
  let traced = null, proof = null;
  if (trace) {
    const prog = program({ code: trace.code ?? code, run: trace.run, lib: trace.lib, stdin: trace.stdin, quiet: trace.quiet, allowError: trace.allowError });
    const r = execute(prog, trace.max ?? 150);
    if (!r.steps.length) throw new Error("SOLUTION «" + title + "»: the trace has no step in the shown code");
    traced = { prog, out: r.out, config: { code: prog.code, program: editorSource(prog), ...(trace.given ? { given: trace.given } : {}), ...(prog.stdin ? { stdin: prog.stdin } : {}), out: r.out, ...flowConfig(r.steps), steps: compact(r.steps, r.out) } };
  }
  const proves = [];
  const proven = (label, spec) => {
    if (typeof spec.run !== "string" || typeof spec.out !== "string") throw new Error("SOLUTION «" + title + "» / " + label + ": needs `run` and `out`");
    const p = { type: "output", prog: program({ code: spec.code ?? code, run: spec.run, lib: spec.lib ?? lib, quiet: spec.quiet ?? quiet, allowError: spec.allowError }), out: spec.out, loose: true };
    const got = execute(p.prog, 2000).out;
    if (bare(got).trim() !== bare(spec.out).trim()) throw new Error("SOLUTION «" + title + "» / " + label + ": the program prints " + JSON.stringify(got) + ", not " + JSON.stringify(spec.out));
    proves.push(p);
  };
  for (const x of tests ?? []) proven("test " + x.given, x);
  if (alternative?.code) proven("alternative", alternative);
  const extra = {
    ...(hints?.length ? { hints } : {}), ...(after?.length ? { after: after.map(p => (p.label ? { ...p, label: iso(p.label) } : p)) } : {}), ...(efficiency ? { efficiency } : {}),
    ...(tests?.length ? { tests: tests.map(x => ({ given: x.given, result: x.result ?? "`" + x.out.trim().replace(/\n/g, " ↵ ") + "`" })) } : {}),
    ...(mistakes?.length ? { mistakes } : {}), ...(alternative ? { alternative: { why: alternative.why, ...(alternative.code ? { code: dedent(alternative.code) } : {}) } } : {}),
  };
  if (prove) proof = { type: "output", prog: program({ code: prove.code ?? code, run: prove.run, lib: prove.lib, stdin: prove.stdin, quiet: prove.quiet }), out: prove.out, loose: true };
  return enr({
    type: "guided", guidedType: "ds-solution", version: 1, title: iso(title),
    steps: steps.map((st, i) => ({ id: "s" + (i + 1), text: spans(st) })),
    ...(answer ? { result: spans(answer) } : {}), ...(note ? { explanation: plain(iso(note)) } : {}),
    capabilities: { interactive: true },
    config: { ...(shown ? { code: shown } : {}), ...(checklist?.length ? { checklist } : {}), ...(traced ? { trace: traced.config } : {}), ...extra },
    fallback: { text: "حل السؤال: " + steps.map(plain).join(" ") },
    ...(traced ? { _prog: traced.prog, _out: traced.out } : {}), ...(proof ? { _prove: proof } : {}), ...(proves.length ? { _proves: proves } : {}),
  });
}

// ── DS3: the exercise bank ───────────────────────────────────────────────────────────────────────────────────────────
/** The four levels of the bank, easiest first. */
export const BANK_LEVELS = ["مبتدئ", "متوسط", "متقدّم", "مستوى البجروت"];
/**
 * One writing exercise of the bank, as blocks: its heading, the task, the card (المعطى، المطلوب، الحفاظ على الأصل), the structures before
 * and after on the example, and the «الحل» window with hints, solution, efficiency and edge cases (all of SOLUTION's options).
 *   level  one of BANK_LEVELS · title · ask (inline markup) · signature (the C# header) · input, output (inline) ·
 *   keep   true = the original must stay as it was · false = it may change (say how in `keepNote`)
 *   before, after  figure panels of the example (after: what the learner compares with; omit when the output says it all)
 */
export function EXERCISE({ level, title, ask, signature, input, output, keep, keepNote, before, after, figure = "المثال: قبل وبعد", ...sol }) {
  if (!BANK_LEVELS.includes(level)) throw new Error("EXERCISE «" + title + "»: the level is one of " + BANK_LEVELS.join(" / "));
  for (const [k, v] of Object.entries({ ask, signature, input, output, efficiency: sol.efficiency })) if (typeof v !== "string" || !v) throw new Error("EXERCISE «" + title + "»: missing " + k);
  if (!(sol.hints?.length >= 2)) throw new Error("EXERCISE «" + title + "»: two hints at least");
  if (!(sol.tests?.length >= 2)) throw new Error("EXERCISE «" + title + "»: two edge cases at least");
  if (typeof keep !== "boolean") throw new Error("EXERCISE «" + title + "»: say whether the original must be kept");
  const panels = [...(before ?? []), ...(after ?? [])];
  return [
    enr({ type: "heading", level: 3, text: iso(level + " — " + title), _bank: { level } }),
    XP(ask),
    XCS(signature),
    XTABLE(["", "التفصيل"], [["المعطى", input], ["المطلوب", output], ["هل يجب أن يبقى المبنى الأصلي؟", /^المعطى عدد/.test(keepNote ?? "") ? keepNote : (keep ? "نعم، يجب أن يكون بعد العملية كما كان قبلها." : "لا، يجوز أن يتغيّر.") + (keepNote ? " " + keepNote : "")]]),
    ...(panels.length ? [FIG(figure, panels)] : []),
    ...checkProgram(title, sol, signature),
    SOLUTION({ title: "حل: " + title, ...sol }),
  ];
}
/** The top-level declarations of `text` that are types (a class the question gives), and the rest (the operations). */
function splitTypes(text) {
  const src = codeOnly(text), types = [], ops = [];
  let depth = 0, from = 0;
  for (let i = 0; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) { const part = text.slice(from, i + 1); (TYPE_HEAD.test(codeOnly(part).trim()) ? types : ops).push(part.trim()); from = i + 1; }
  }
  return { types: types.join("\n\n"), ops };
}
/** The solution with one of its operations answering at once: [what, the text] of each. */
function idleAnswers(ops, rest) {
  return ops.flatMap(op => {
    const m = /^(?:(?:public|private|static)\s+)*([\w<>[\]]+)\s+(\w+)\s*\(([^)]*)\)\s*\{/.exec(op);
    if (!m || m[1] === "void") return [];
    const [head, type, name, params] = m;
    const given = params.split(",").map(p => p.trim().split(/\s+/)).filter(p => p[0] === type).map(p => p[1]);
    const fixed = type === "bool" ? ["true", "false"] : type === "int" || type === "double" ? ["0", "1", "-1"] : type === "string" ? ['""'] : ["null"];
    return [...fixed, ...given].map(v => [name + ": return " + v + ";", rest.replace(op, () => head + "\n    return " + v + ";\n}")]);
  });
}
const HERE = "// ← اكتب هنا العملية المطلوبة";
/**
 * DS6 — the learner checks the program they WROTE: a complete program with a place for the operation, the helpers and classes it needs,
 * and a `Main` with the exercise's own example first, then up to three of the edge cases, and the output each must print (edge cases
 * alone let an operation pass that does nothing). It never holds the solution. What is proven, here and
 * by the real compiler, is the text AS THE LEARNER GETS IT with the operation written at its place, and nothing hidden beside it.
 */
function checkProgram(title, sol, signature) {
  const same = t => t && (t.code ?? sol.code) === sol.code && !t.allowError;
  const example = same(sol.prove) ? [{ given: "مثال", ...sol.prove }] : same(sol.trace) && sol.trace.run ? [{ given: "مثال", run: sol.trace.run, lib: sol.trace.lib }] : [];
  const cases = [...example, ...sol.tests.filter(same).slice(0, 3)].map(t => {   // `printed`: what this case alone prints
    const printed = execute(program({ code: sol.code, run: t.run, lib: t.lib ?? sol.lib, quiet: sol.quiet }), 6000).out;
    return { ...t, printed, out: t.out ?? printed };
  });
  if (!cases.length || !sol.code) return [];
  const body = cases.map(t => "{   // " + t.given.replace(/[`*]/g, "") + "\n" + indent4(dedent(t.run) + (t.printed.endsWith("\n") ? "" : "\nConsole.WriteLine();")) + "\n    // المتوقّع:\n" + t.out.trim().split("\n").map(l => "    //   " + l).join("\n") + "\n}").join("\n");
  const { types, ops } = splitTypes(dedent(sol.code));
  // an operation the question itself prints (a tracing question) is given; when nothing is left to write there is nothing to check
  const flat = s => s.replace(/\/\/[^\n]*/g, "").replace(/\s+/g, ""), printed = flat(signature);
  const write = ops.filter(o => !printed.includes(flat(o))), rest = write.join("\n\n");
  if (!write.length) return [];
  const libs = [...new Set([sol.lib, ...cases.map(t => t.lib)].flat().filter(Boolean).map(l => dedent(l)))];
  const ready = [...libs, ...ops.filter(o => printed.includes(flat(o)))].join("\n\n");
  const given = [ready && "// جاهز: يجوز أن تستعمله\n" + ready, types].filter(Boolean).join("\n\n");
  const text = editorSource(program({ code: HERE, lib: given || undefined, run: body }));
  const at = text.split("\n").find(l => l.trim() === HERE), pad = at.slice(0, at.indexOf("/"));
  const filled = text.replace(at, () => rest.split("\n").map(l => (l.trim() ? pad + l : l)).join("\n"));
  const prog = program({ code: filled, quiet: sol.quiet }), got = execute(prog, 6000).out;
  const out = cases.map(t => t.out.trim()).join("\n");
  const lines = s => bare(s).split("\n").map(l => l.trim()).filter(Boolean).join("\n");
  if (lines(got) !== lines(out)) throw new Error("EXERCISE «" + title + "»: the check program prints " + JSON.stringify(got) + ", not " + JSON.stringify(out));
  // a check that an operation doing nothing passes checks nothing: each fixed answer, and each parameter given back, must be told apart
  for (const [idle, code] of idleAnswers(write, rest)) {
    let same = false;
    try { same = lines(execute(program({ code: text.replace(at, () => code), quiet: sol.quiet }), 6000).out) === lines(out); } catch { /* it stops: told apart */ }
    if (same) throw new Error("EXERCISE «" + title + "»: the check program accepts `" + idle + "`");
  }
  const tree = /\d\([^)]*[,\d-]/.test(out);
  return [
    { ...XP("**افحص حلّك:** افتح البرنامج التالي في محرّر C#، واكتب عمليتك في المكان المشار إليه، ثم اضغط «تشغيل». قارن ما طُبع بالأسطر التي تحت كلمة «المتوقّع»." + (tree ? " الشجرة تُكتب هكذا: `5(3,9)` تعني أنّ قيمة الخلية 5، وابنها الأيسر 3، وابنها الأيمن 9. والعلامة `-` تعني أنّه لا يوجد ابن (أو أنّ الشجرة فارغة)." : "")), _own: "k" },
    { ...XCS(text), _own: "k", _prove: { type: "output", prog, out: got, loose: true } },
  ];
}
/** The blocks of a page of the bank, checked to go from the easiest level to the hardest. */
export function BANK(...exercises) {
  const at = exercises.map(e => BANK_LEVELS.indexOf(e[0]._bank.level));
  if (at.some((v, i) => i && v < at[i - 1])) throw new Error("BANK: the exercises go from the easiest level to the hardest");
  return exercises.flat();
}
