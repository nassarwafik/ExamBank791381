// RT1 — «محرّر زمن التشغيل»: the ANALYSIS. It reads the program (csParse), decides what the input is (n, an array of length n, a chain
// of n cells …), runs the counter (runtimeCount) for many sizes n in the worst and in the best case, and turns the counts into what the
// chapter «تحليل نجاعة الألغوريثمات» asks for: the operations of each line, the running-time function T(n), the order O(…), how many
// times each loop turns, the recurrence of a recursive method, and every assumption made on the way.

import { CsError, parseProgram, type Expr, type Method, type Program, type Stmt, type TypeRef } from "./csParse";
import { BudgetError, Counter, PARTS, RunError, type CaseKind, type CountResult, type Input, type Part, type TreeShape, type Val } from "./runtimeCount";
import { estimateOrder, fitFormula, orderOf, type Formula, type OrderClass, type Sample } from "./runtimeFit";

export type InputKind = "int" | "real" | "array" | "array2" | "string" | "chain" | "stack" | "queue" | "tree" | "other";
export type IntRole = "n" | "n-1" | "half" | "zero" | "one" | "unknown";
export type InputDef = { name: string; kind: InputKind; role: IntRole; shape: TreeShape };

export const ROLE_TEXT: Record<IntRole, string> = {
  n: "n (حجم الإدخال)", "n-1": "n − 1", half: "n / 2", zero: "0", one: "1", unknown: "قيمة غير معروفة",
};

export type Prepared =
  | { ok: true; program: Program; methods: string[]; entry: string | null; inputs: InputDef[] }
  | { ok: false; line: number; message: string };

const INT = new Set(["int", "long", "short", "byte", "uint", "ulong"]);
const REAL = new Set(["double", "float", "decimal"]);
const KNOWN_STATIC = new Set(["Console", "Math", "int", "double", "long", "string", "Convert", "char", "bool"]);

export function prepare(code: string, entryChoice?: string | null): Prepared {
  let program: Program;
  try { program = parseProgram(code); } catch (e) {
    if (e instanceof CsError) return { ok: false, line: e.line, message: e.message };
    throw e;
  }
  const methods = program.methods.map(m => m.name);
  const dup = program.methods.find((m, i) => methods.indexOf(m.name) !== i);
  if (dup) return { ok: false, line: dup.line, message: "العملية " + dup.name + " معرَّفة مرّتين (المحلّل لا يدعم عمليات بالاسم نفسه)." };
  const statements = program.top.some(s => s.k !== "decl");
  if (!statements && methods.length === 0) return { ok: false, line: 1, message: "لا يوجد كود لتحليله: اكتب مقطعًا أو عملية." };
  let entry: string | null;
  if (entryChoice !== undefined && (entryChoice === null ? statements : methods.includes(entryChoice))) entry = entryChoice;
  else entry = defaultEntry(program, statements);
  return { ok: true, program, methods, entry, inputs: inputsFor(program, entry) };
}

function defaultEntry(program: Program, statements: boolean): string | null {
  if (statements) return null;
  const called = new Set<string>();
  for (const m of program.methods) walk(m.body, x => { if (x.k === "call" && x.callee.k === "id" && x.callee.name !== m.name) called.add(x.callee.name); });
  const free = program.methods.filter(m => !called.has(m.name));
  const pick = free.find(m => m.name !== "Main") ?? free[0] ?? program.methods[0];
  return pick.name;
}

/** Every expression of a statement (deeply), in order. */
function walk(s: Stmt | Expr | null | undefined, f: (e: Expr) => void): void {
  if (!s) return;
  const visit = (x: unknown): void => {
    if (!x || typeof x !== "object") return;
    if (Array.isArray(x)) { x.forEach(visit); return; }
    const o = x as { k?: string };
    if (o.k && isExpr(o.k)) f(o as Expr);
    for (const [key, v] of Object.entries(o)) if (key !== "line" && key !== "k" && key !== "type") visit(v);
  };
  visit(s);
}
const EXPR_KINDS = new Set(["num", "str", "chr", "bool", "null", "id", "bin", "un", "assign", "inc", "cond", "call", "member", "index", "new", "cast"]);
const isExpr = (k: string) => EXPR_KINDS.has(k);

function kindOfType(t: TypeRef): InputKind {
  if (t.ranks.length) return t.ranks[0] >= 2 ? "array2" : "array";
  if (t.name === "string") return "string";
  if (t.name === "Node") return "chain";
  if (t.name === "Stack") return "stack";
  if (t.name === "Queue") return "queue";
  if (t.name === "BinNode") return "tree";
  if (INT.has(t.name)) return "int";
  if (REAL.has(t.name)) return "real";
  return "other";
}

/** The inputs: the entry method's parameters, and the names its code (or the fragment) uses without declaring them. */
export function inputsFor(program: Program, entry: string | null): InputDef[] {
  const m = entry ? program.methods.find(x => x.name === entry) : undefined;
  const defs: InputDef[] = (m?.params ?? []).map(p => ({ name: p.name, kind: kindOfType(p.type), role: "unknown", shape: "balanced" }));
  const body: Stmt[] = m ? [m.body] : program.top;
  const declared = new Set<string>([...defs.map(d => d.name), ...program.top.filter(s => s.k === "decl").flatMap(s => (s as { vars: { name: string }[] }).vars.map(v => v.name))]);
  const methods = new Set(program.methods.map(x => x.name));
  for (const [name, kind] of freeNames(body, declared, methods)) defs.push({ name, kind, role: "unknown", shape: "balanced" });
  return defaultRoles(defs);
}

function defaultRoles(defs: InputDef[]): InputDef[] {
  const hasCollection = defs.some(d => d.kind !== "int" && d.kind !== "real" && d.kind !== "other");
  for (const d of defs) {
    if (d.kind !== "int" && d.kind !== "real") continue;
    if (/^(n|N|size|len|length|count|num)$/.test(d.name)) d.role = "n";
    else if (hasCollection && /^(s|start|low|lo|left|from|first|begin|l|i|st)$/.test(d.name)) d.role = "zero";
    else if (hasCollection && /^(e|end|high|hi|right|last|r|j|en)$/.test(d.name)) d.role = "n-1";
  }
  if (!hasCollection && !defs.some(d => d.role === "n")) {
    const first = defs.find(d => d.kind === "int" || d.kind === "real");
    if (first) first.role = "n";
  }
  return defs;
}

/** Names used but never declared, with what their use says they are (indexed → array, .GetNext() → chain …). */
function freeNames(body: Stmt[], declaredOuter: Set<string>, methods: Set<string>): Map<string, InputKind> {
  const found = new Map<string, InputKind>();
  const scopes: Set<string>[] = [new Set(declaredOuter)];
  const known = (n: string) => scopes.some(s => s.has(n));
  const note = (name: string, kind: InputKind) => {
    const was = found.get(name);
    if (!was || was === "int") found.set(name, kind);
  };
  const expr = (e: Expr | null | undefined): void => {
    if (!e) return;
    switch (e.k) {
      case "id": if (!known(e.name) && !methods.has(e.name) && !KNOWN_STATIC.has(e.name)) note(e.name, "int"); return;
      case "index":
        if (e.obj.k === "id" && !known(e.obj.name)) note(e.obj.name, e.idx.length >= 2 ? "array2" : "array");
        else expr(e.obj);
        e.idx.forEach(expr); return;
      case "member":
        if (e.obj.k === "id" && !known(e.obj.name) && !KNOWN_STATIC.has(e.obj.name) && e.name === "Length") note(e.obj.name, "array");
        else expr(e.obj);
        return;
      case "call": {
        const c = e.callee;
        if (c.k === "member" && c.obj.k === "id" && !known(c.obj.name) && !KNOWN_STATIC.has(c.obj.name)) {
          const k = c.name === "GetLength" ? "array2" : /^(GetNext|HasNext|SetNext)$/.test(c.name) ? "chain" : /^(Push|Pop|Top)$/.test(c.name) ? "stack"
            : /^(Insert|Remove|Head)$/.test(c.name) ? "queue" : /^(GetLeft|GetRight|HasLeft|HasRight|SetLeft|SetRight)$/.test(c.name) ? "tree" : null;
          if (k) note(c.obj.name, k); else if (c.name !== "GetValue" && c.name !== "IsEmpty") note(c.obj.name, "other");
          else note(c.obj.name, c.name === "IsEmpty" ? "stack" : "chain");
        } else if (c.k === "member") expr(c.obj);
        e.args.forEach(expr); return;
      }
      case "bin": expr(e.a); expr(e.b); return;
      case "un": case "cast": expr(e.a); return;
      case "assign": expr(e.target); expr(e.value); return;
      case "inc": expr(e.target); return;
      case "cond": expr(e.c); expr(e.a); expr(e.b); return;
      case "new": e.args.forEach(expr); (e.dims ?? []).forEach(expr); (e.init ?? []).forEach(expr); return;
      default: return;
    }
  };
  const stmt = (s: Stmt): void => {
    switch (s.k) {
      case "block": scopes.push(new Set()); s.body.forEach(stmt); scopes.pop(); return;
      case "decl": for (const v of s.vars) { expr(v.init); scopes[scopes.length - 1].add(v.name); } return;
      case "expr": expr(s.e); return;
      case "if": expr(s.c); stmt(s.then); if (s.else) stmt(s.else); return;
      case "while": expr(s.c); stmt(s.body); return;
      case "do": stmt(s.body); expr(s.c); return;
      case "for": scopes.push(new Set()); s.init.forEach(stmt); expr(s.cond); s.update.forEach(expr); stmt(s.body); scopes.pop(); return;
      case "foreach": expr(s.src); scopes.push(new Set([s.name])); stmt(s.body); scopes.pop(); return;
      case "return": expr(s.e); return;
      default: return;
    }
  };
  scopes.push(new Set());
  body.forEach(stmt);
  return found;
}

function valueOf(d: InputDef, n: number): Val {
  switch (d.kind) {
    case "int": case "real": {
      const v = d.role === "n" ? n : d.role === "n-1" ? n - 1 : d.role === "half" ? Math.floor(n / 2) : d.role === "zero" ? 0 : d.role === "one" ? 1 : null;
      return v === null ? { k: "unk" } : { k: "num", v, int: d.kind === "int" };
    }
    case "array": return { k: "arr", dims: [n] };
    case "array2": return { k: "arr", dims: [n, n] };
    case "string": return { k: "str", len: n };
    case "chain": return n > 0 ? { k: "node", ch: { len: n }, pos: 0 } : { k: "null" };
    case "stack": return { k: "coll", kind: "stack", size: n };
    case "queue": return { k: "coll", kind: "queue", size: n };
    case "tree": return n > 0 ? { k: "tree", size: n, shape: d.shape } : { k: "null" };
    default: return { k: "unk" };
  }
}

/** Does the size n reach the program at all? */
export const dependsOnN = (inputs: readonly InputDef[]) => inputs.some(d => (d.kind === "int" || d.kind === "real") ? d.role !== "unknown" && d.role !== "zero" && d.role !== "one" : d.kind !== "other");

// ── sampling ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const SIZES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096];
const RUN_STEPS = 600_000, CASE_STEPS = 2_500_000, MAX_DEPTH = 700;

export type LineRow = { line: number; total: Formula | null; parts: { part: Part; formula: Formula | null; values: Sample[] }[]; values: Sample[] };
export type LoopRow = { line: number; kind: "for" | "while" | "do" | "foreach"; iters: Formula | null; entries: Formula | null; itersValues: Sample[]; step: "add" | "mul" | "div" | "sqrt" | null };
export type Recurrence = { method: string; text: string | null; calls: number; own: OrderClass };
export type CaseResult = {
  samples: Sample[];
  formula: Formula | null;
  order: OrderClass;
  exact: boolean;
  /** T(2n) / T(n) at the largest pair (or T(n+1) / T(n) for a growth that doubles with each n) */
  ratio: number | null;
  lines: LineRow[];
  loops: LoopRow[];
  decisions: { line: number; text: string }[];
  recurrence: Recurrence | null;
  notes: string[];
  /** an error of the program (with the size it appeared at), shown with its line */
  error: { line: number; message: string; n: number } | null;
  /** the samples stopped at this size: the next one was too big for the budget */
  stoppedAt: number | null;
};
export type Analysis = { worst: CaseResult; best: CaseResult | null; dependsOnN: boolean };

export function analyze(program: Program, entry: string | null, inputs: readonly InputDef[]): Analysis {
  const worst = runCase(program, entry, inputs, "worst");
  // the best case differs only when a decision on unknown content was made
  const best = worst.decisions.length > 0 ? runCase(program, entry, inputs, "best") : null;
  return { worst, best, dependsOnN: dependsOnN(inputs) };
}

function runCase(program: Program, entry: string | null, inputs: readonly InputDef[], mode: CaseKind): CaseResult {
  const runs: { n: number; r: CountResult }[] = [];
  let error: CaseResult["error"] = null, stoppedAt: number | null = null, spent = 0, failures = 0;
  for (const n of SIZES) {
    if (spent > CASE_STEPS) { stoppedAt = n; break; }
    const counter = new Counter(program, { mode, maxSteps: RUN_STEPS, maxDepth: MAX_DEPTH });
    const values: Input[] = inputs.map(d => ({ name: d.name, value: valueOf(d, n) }));
    try {
      const r = counter.run(entry, values);
      runs.push({ n, r });
      spent += Math.max(r.total, 1) * 3;
    } catch (e) {
      if (e instanceof BudgetError || e instanceof RangeError) { stoppedAt = n; break; }
      if (e instanceof RunError) {
        error ??= { line: e.line, message: e.message, n };
        if (++failures >= 2) break;
        continue;
      }
      throw e;
    }
  }
  const samples = runs.map(x => ({ n: x.n, v: x.r.total }));
  const formula = samples.length ? fitFormula(samples) : null;
  const est = estimateOrder(samples);
  const order = formula ? orderOf(formula) : est.order;
  return {
    samples, formula, order, exact: !!formula, ratio: ratioOf(samples, order) ?? est.ratio,
    lines: lineRows(runs), loops: loopRows(runs), decisions: decisionsOf(runs), recurrence: recurrenceOf(program, entry, inputs, runs),
    notes: [...new Set(runs.flatMap(x => [...x.r.notes]))], error, stoppedAt,
  };
}

function ratioOf(samples: Sample[], order: OrderClass): number | null {
  if (samples.length < 2) return null;
  if (order === "exp") {
    const s = samples.filter(x => x.n <= 12);
    const a = s[s.length - 2], b = s[s.length - 1];
    return a && b && b.n === a.n + 1 && a.v > 0 ? b.v / a.v : null;
  }
  const last = samples[samples.length - 1];
  const half = samples.find(x => x.n * 2 === last.n);
  return half && half.v > 0 ? last.v / half.v : null;
}

function series(runs: { n: number; r: CountResult }[], get: (r: CountResult) => number): Sample[] {
  return runs.map(x => ({ n: x.n, v: get(x.r) }));
}

function lineRows(runs: { n: number; r: CountResult }[]): LineRow[] {
  const keys = new Set<string>();
  for (const x of runs) for (const k of x.r.cells.keys()) keys.add(k);
  const lines = [...new Set([...keys].map(k => Number(k.split(":")[0])))].sort((a, b) => a - b);
  return lines.map(line => {
    const parts = PARTS.filter(p => keys.has(line + ":" + p)).map(part => {
      const values = series(runs, r => r.cells.get(line + ":" + part) ?? 0);
      return { part, values, formula: fitFormula(values) };
    });
    const values = series(runs, r => PARTS.reduce((s, p) => s + (r.cells.get(line + ":" + p) ?? 0), 0));
    return { line, parts, values, total: fitFormula(values) };
  });
}

function loopRows(runs: { n: number; r: CountResult }[]): LoopRow[] {
  const stmts = new Map<Stmt, true>();
  for (const x of runs) for (const s of x.r.loops.keys()) stmts.set(s, true);
  return [...stmts.keys()].sort((a, b) => a.line - b.line).map(s => {
    const itersValues = series(runs, r => r.loops.get(s)?.iters ?? 0);
    return {
      line: s.line, kind: s.k as LoopRow["kind"], itersValues, iters: fitFormula(itersValues),
      entries: fitFormula(series(runs, r => r.loops.get(s)?.entries ?? 0)), step: stepOf(s),
    };
  });
}

/** How the loop's counter moves: «+1» (linear), «×2» / «÷2» (logarithmic), i·i ≤ n (square root). */
function stepOf(s: Stmt): LoopRow["step"] {
  const c = s.k === "for" ? s.cond : s.k === "while" || s.k === "do" ? s.c : null;
  if (c && c.k === "bin" && /[<>]=?/.test(c.op) && c.a.k === "bin" && c.a.op === "*" && c.a.a.k === "id" && c.a.b.k === "id" && c.a.a.name === c.a.b.name) return "sqrt";
  const updates: Expr[] = s.k === "for" ? s.update : [];
  if (s.k === "while" || s.k === "do") {
    const names = new Set<string>();
    walk(c, e => { if (e.k === "id") names.add(e.name); });
    walk(s.body, e => { if ((e.k === "assign" || e.k === "inc") && e.target.k === "id" && names.has(e.target.name)) updates.push(e); });
  }
  for (const u of updates) {
    if (u.k === "inc") return "add";
    if (u.k === "assign") {
      if (u.op === "*=") return "mul";
      if (u.op === "/=") return "div";
      if (u.op === "+=" || u.op === "-=") return "add";
      if (u.op === "=" && u.value.k === "bin") {
        if (u.value.op === "*") return "mul";
        if (u.value.op === "/") return "div";
        if (u.value.op === "+" || u.value.op === "-") return "add";
      }
    }
  }
  return null;
}

function decisionsOf(runs: { n: number; r: CountResult }[]): { line: number; text: string }[] {
  const seen = new Map<string, { line: number; text: string }>();
  for (const x of runs) for (const [k, d] of x.r.decisions) if (!seen.has(k)) seen.set(k, d);
  return [...seen.values()].sort((a, b) => a.line - b.line);
}

// ── the recurrence of a recursive method (the book's «طريقة التعويض») ─────────────────────────────────────────────────────────
type Shape = { kind: "half" } | { kind: "minus"; k: number } | null;

function recurrenceOf(program: Program, entry: string | null, inputs: readonly InputDef[], runs: { n: number; r: CountResult }[]): Recurrence | null {
  const m = entry ? program.methods.find(x => x.name === entry) : undefined;
  if (!m) return null;
  const sites: Expr[] = [];
  walk(m.body, e => { if (e.k === "call" && e.callee.k === "id" && e.callee.name === m.name) sites.push(e); });
  if (sites.length === 0) return null;
  const last = [...runs].reverse().find(x => x.r.root);
  const calls = last?.r.root?.selfCalls ?? 0;
  const ownSamples = runs.filter(x => x.r.root).map(x => ({ n: x.n, v: x.r.root!.ownOps }));
  const ownFormula = fitFormula(ownSamples);
  const own = ownFormula ? orderOf(ownFormula) : estimateOrder(ownSamples).order;
  const shapes = sites.map(s => shapeOf(s as Expr & { k: "call" }, m, inputs));
  let text: string | null = null;
  const tail = own === "1" ? "c" : "O(" + { log: "log n", sqrt: "√n", n: "n", nlog: "n log n", n2: "n²", n3: "n³", exp: "2ⁿ" }[own] + ")";
  if (calls > 0 && shapes.every(Boolean)) {
    const name = (s: NonNullable<Shape>) => (s.kind === "half" ? "T(n/2)" : "T(n − " + s.k + ")");
    const distinct = [...new Map(shapes.map(s => [name(s!), s!])).keys()];
    if (distinct.length === 1) text = "T(n) = " + (calls > 1 ? calls : "") + distinct[0] + " + " + tail;
    else if (calls === sites.length) {
      const counts = new Map<string, number>();
      for (const s of shapes) counts.set(name(s!), (counts.get(name(s!)) ?? 0) + 1);
      text = "T(n) = " + [...counts].map(([k, c]) => (c > 1 ? c : "") + k).join(" + ") + " + " + tail;
    }
  }
  return { method: m.name, text, calls, own };
}

function shapeOf(call: Expr & { k: "call" }, m: Method, inputs: readonly InputDef[]): Shape {
  const halfVars = new Set<string>();
  walk(m.body, e => {
    if (e.k === "assign" && e.target.k === "id" && hasHalf(e.value)) halfVars.add(e.target.name);
  });
  const decls: Stmt[] = [];
  const collect = (s: Stmt): void => {
    if (s.k === "decl") decls.push(s);
    if (s.k === "block") s.body.forEach(collect);
    if (s.k === "if") { collect(s.then); if (s.else) collect(s.else); }
  };
  collect(m.body);
  for (const d of decls) if (d.k === "decl") for (const v of d.vars) if (v.init && hasHalf(v.init)) halfVars.add(v.name);
  let shape: Shape = null;
  call.args.forEach((a, i) => {
    const p = m.params[i];
    const def = p ? inputs.find(x => x.name === p.name) : undefined;
    if (!def || def.role === "unknown" && def.kind !== "chain" && def.kind !== "tree" && def.kind !== "stack" && def.kind !== "queue" && def.kind !== "string" && def.kind !== "array") return;
    let s: Shape = null;
    walk(a, e => {
      if (e.k === "id" && halfVars.has(e.name)) s = { kind: "half" };
      if (e.k === "bin" && e.op === "/" && e.b.k === "num" && e.b.v === 2) s = { kind: "half" };
      if (e.k === "call" && e.callee.k === "member" && (e.callee.name === "GetLeft" || e.callee.name === "GetRight")) s = def.shape === "skewed" ? { kind: "minus", k: 1 } : { kind: "half" };
      if (e.k === "call" && e.callee.k === "member" && e.callee.name === "GetNext") s = { kind: "minus", k: 1 };
    });
    if (!s && a.k === "bin" && (a.op === "-" || a.op === "+") && a.b.k === "num" && a.b.v > 0) s = { kind: "minus", k: a.b.v };
    if (s && (!shape || (shape.kind === "minus" && (s as NonNullable<Shape>).kind === "half"))) shape = s;
  });
  return shape;
}
function hasHalf(e: Expr): boolean {
  let h = false;
  walk(e, x => { if (x.k === "bin" && x.op === "/" && x.b.k === "num" && x.b.v === 2) h = true; });
  return h;
}

export { CsError };
