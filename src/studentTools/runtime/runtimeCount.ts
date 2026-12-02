// RT1 — «محرّر زمن التشغيل»: the COUNTER. It walks the program read by csParse for one input size n and counts the basic operations
// the way the chapter «تحليل نجاعة الألغوريثمات» counts them (book p. 62–65):
//   • every arithmetic operation (+ − * / %), every comparison (== != < <= > >=) and every logical operation (&& || !) — 1;
//   • an assignment «=» — 1; «+=» and the like — 2 (the operation and the assignment); «i++» — 2 (as «i = i + 1»);
//   • reading or writing a cell of an array (A[i], M[r, c]) — 1;
//   • a call (Console.WriteLine, a method of the book's classes, or one of the program's own) — 1; «return value» — 1; «new» — 1;
//   • a for loop: its first value once, its condition every time it is checked (n + 1), its update every round.
// The counter is an abstract interpreter: numbers are real numbers when they are known (the loop counters, n, the lengths), the CONTENT
// of the arrays and of the book's classes is unknown. A condition on unknown content is decided by the case being analysed (the
// worst case: no early exit, the heavier branch; the best case: the opposite), and every such decision is reported with its line.
// Nothing is executed by the browser: no eval, no network, no storage; a step budget stops any program (an endless loop included).

import { CsError, type Expr, type Method, type Program, type Stmt, type TypeRef } from "./csParse";

export type CaseKind = "worst" | "best";
/** A part of a line: a for loop's header is counted in its three parts, as the book's tables do. */
export type Part = "init" | "cond" | "update" | "body";
export const PARTS: readonly Part[] = ["init", "cond", "update", "body"];

type Chain = { len: number };
export type Val =
  | { k: "num"; v: number; int: boolean }
  | { k: "bool"; v: boolean }
  | { k: "str"; len: number | null }
  | { k: "unk" }
  | { k: "null" }
  | { k: "void" }
  | { k: "arr"; dims: number[] }
  | { k: "node"; ch: Chain; pos: number }
  | { k: "coll"; kind: "stack" | "queue"; size: number }
  | { k: "tree"; size: number; shape: TreeShape };
export type TreeShape = "balanced" | "skewed";

const UNK: Val = { k: "unk" };
const NULL: Val = { k: "null" };
const VOID: Val = { k: "void" };
const num = (v: number, int = true): Val => ({ k: "num", v: int ? Math.trunc(v) : v, int });

export class RunError extends Error {
  readonly line: number;
  constructor(line: number, message: string) { super(message); this.line = line; }
}
/** The run went past its budget (steps or depth): not the program's fault, the sample is simply too big. */
export class BudgetError extends Error {}

export type Decision = { line: number; text: string };
export type LoopStat = { line: number; entries: number; iters: number };
export type CountResult = {
  total: number;
  /** "line:part" → operations */
  cells: Map<string, number>;
  loops: Map<Stmt, LoopStat>;
  /** the decisions made on unknown content (line → what was chosen) */
  decisions: Map<string, Decision>;
  /** the entry method's own first call: how many direct calls to itself, and its operations without them */
  root: { selfCalls: number; ownOps: number } | null;
  notes: Set<string>;
};

export type Input = { name: string; value: Val };

type Slot = { type: TypeRef | null; v: Val };
class Scope {
  readonly vars = new Map<string, Slot>();
  readonly parent: Scope | null;
  constructor(parent: Scope | null) { this.parent = parent; }
  find(name: string): Slot | undefined {
    return this.vars.get(name) ?? this.parent?.find(name);
  }
}

const BRK = 1, CONT = 2, RET = 3;
type Flow = 0 | typeof BRK | typeof CONT | typeof RET;

const INT_TYPES = new Set(["int", "long", "short", "byte", "uint", "ulong"]);
const REAL_TYPES = new Set(["double", "float", "decimal"]);

export type CountOptions = { mode: CaseKind; maxSteps: number; maxDepth: number };

export class Counter {
  private steps = 0;
  private depth = 0;
  private part: Part = "body";
  private retVal: Val = VOID;
  private readonly methods = new Map<string, Method>();
  private readonly res: CountResult = { total: 0, cells: new Map(), loops: new Map(), decisions: new Map(), root: null, notes: new Set() };
  private readonly weights = new WeakMap<object, number>();
  /** inclusive operations of each active call of the entry method, to measure its own work (RT1 §11: the recurrence) */
  private entryName = "";
  private rootFrame: { selfCalls: number; childOps: number } | null = null;

  private readonly program: Program;
  private readonly opts: CountOptions;
  constructor(program: Program, opts: CountOptions) {
    this.program = program;
    this.opts = opts;
    for (const m of program.methods) this.methods.set(m.name, m);
  }

  private op(line: number, n = 1): void {
    const key = line + ":" + this.part;
    this.res.cells.set(key, (this.res.cells.get(key) ?? 0) + n);
    this.res.total += n;
  }
  private tick(): void { if (++this.steps > this.opts.maxSteps) throw new BudgetError(); }

  /** Runs the entry method with the inputs as its parameters (or, with no entry, the program's own statements). */
  run(entry: string | null, inputs: readonly Input[]): CountResult {
    const global = new Scope(null);
    const fields = this.program.top.filter(s => s.k === "decl");
    if (entry) {
      for (const f of fields) this.runStmt(f, global);
      const m = this.methods.get(entry);
      if (!m) throw new RunError(1, "العملية " + entry + " غير موجودة.");
      this.entryName = entry;
      const free = inputs.filter(i => !m.params.some(p => p.name === i.name));
      for (const i of free) global.vars.set(i.name, { type: null, v: i.value });
      const args = m.params.map(p => {
        const i = inputs.find(x => x.name === p.name);
        if (!i) throw new RunError(m.line, "لا قيمة للبارامتر " + p.name + ".");
        return i.value;
      });
      this.rootFrame = { selfCalls: 0, childOps: 0 };
      const before = this.res.total;
      this.invoke(m, args, global, m.line, true);
      this.res.root = { selfCalls: this.rootFrame.selfCalls, ownOps: this.res.total - before - this.rootFrame.childOps };
    } else {
      for (const i of inputs) global.vars.set(i.name, { type: null, v: i.value });
      const scope = new Scope(global);
      for (const s of this.program.top) {
        const f = this.runStmt(s, scope);
        if (f === RET) break;
        if (f === BRK || f === CONT) throw new RunError(s.line, "break أو continue خارج حلقة.");
      }
    }
    return this.res;
  }

  // ── calls ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
  private invoke(m: Method, args: Val[], global: Scope, line: number, isRoot = false): Val {
    if (args.length !== m.params.length) throw new RunError(line, "العملية " + m.name + " تتلقّى " + m.params.length + " بارامترات، والاستدعاء يعطيها " + args.length + ".");
    if (++this.depth > this.opts.maxDepth) throw new BudgetError();
    const scope = new Scope(global);
    m.params.forEach((p, i) => scope.vars.set(p.name, { type: p.type, v: this.coerce(p.type, args[i]) }));
    const savedPart = this.part;
    this.part = "body";
    const before = this.res.total;
    // a direct call of the entry method by its first call: the recurrence's «a» and the work of the calls below
    const frame = this.rootFrame;
    if (!isRoot) this.rootFrame = null;
    try {
      const f = this.runStmt(m.body, scope);
      const v = f === RET ? this.retVal : VOID;
      this.retVal = VOID;
      if (m.ret.name !== "void" && f !== RET) throw new RunError(m.body.line, "العملية " + m.name + " انتهت بلا return.");
      return v;
    } finally {
      this.depth--;
      this.part = savedPart;
      this.rootFrame = frame;
      if (!isRoot && frame && m.name === this.entryName && this.depth === 1) { frame.selfCalls++; frame.childOps += this.res.total - before; }
    }
  }

  private coerce(type: TypeRef | null, v: Val): Val {
    if (!type || type.ranks.length) return v;
    if (v.k === "num") {
      if (INT_TYPES.has(type.name) && !v.int) return num(v.v, true);
      if (REAL_TYPES.has(type.name) && v.int) return { k: "num", v: v.v, int: false };
    }
    return v;
  }

  // ── statements ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  private runStmt(s: Stmt, scope: Scope): Flow {
    this.tick();
    switch (s.k) {
      case "block": {
        const inner = new Scope(scope);
        for (const x of s.body) { const f = this.runStmt(x, inner); if (f) return f; }
        return 0;
      }
      case "empty": return 0;
      case "decl": {
        for (const d of s.vars) {
          if (scope.vars.has(d.name)) throw new RunError(d.line, "المتغيّر " + d.name + " معرَّف مرّتين.");
          let v: Val = s.type.ranks.length ? NULL : s.type.name === "string" ? { k: "str", len: null } : INT_TYPES.has(s.type.name) || REAL_TYPES.has(s.type.name) ? num(0, INT_TYPES.has(s.type.name)) : UNK;
          if (d.init) {
            v = d.init.k === "new" && !d.init.type.name ? this.arrayLiteral(d.init, scope) : this.evaluate(d.init, scope);
            this.op(d.line);   // the assignment
          }
          scope.vars.set(d.name, { type: s.type.name === "var" ? null : s.type, v: this.coerce(s.type, v) });
        }
        return 0;
      }
      case "expr": this.evaluate(s.e, scope); return 0;
      case "if": {
        const c = this.truth(s.c, scope);
        const take = c === null ? this.decideIf(s) : c;
        if (take) return this.runStmt(s.then, scope);
        return s.else ? this.runStmt(s.else, scope) : 0;
      }
      case "while": return this.loop(s, scope, () => {
        this.part = "cond";
        const go = this.cond(s.c, scope, s.line);
        this.part = "body";
        return go;
      }, null, s.body);
      case "do": {
        const st = this.stat(s);
        st.entries++;
        for (;;) {
          st.iters++;
          const f = this.runStmt(s.body, new Scope(scope));
          if (f === BRK) break;
          if (f === RET) return f;
          const saved = this.part;
          this.part = s.condLine === s.line ? "cond" : "body";
          const go = this.cond(s.c, scope, s.condLine);
          this.part = saved;
          if (!go) break;
        }
        return 0;
      }
      case "for": {
        const inner = new Scope(scope);
        this.part = "init";
        for (const x of s.init) this.runStmt(x, inner);
        this.part = "body";
        return this.loop(s, inner, () => {
          if (!s.cond) return true;
          this.part = "cond";
          const go = this.cond(s.cond, inner, s.line);
          this.part = "body";
          return go;
        }, () => {
          this.part = "update";
          for (const u of s.update) this.evaluate(u, inner);
          this.part = "body";
        }, s.body);
      }
      case "foreach": {
        const src = this.evaluate(s.src, scope);
        const len = src.k === "arr" ? src.dims.reduce((a, b) => a * b, 1) : src.k === "str" ? src.len : null;
        if (len === null) throw new RunError(s.line, src.k === "str" ? "طول النص غير معروف، فلا يُعرف عدد دورات foreach." : "foreach في المحلّل تمرّ على مصفوفة أو نص فقط.");
        const st = this.stat(s);
        st.entries++;
        for (let i = 0; i <= len; i++) {
          this.part = "cond"; this.op(s.line); this.part = "body";   // «is there a next element?» — n + 1 times, as a loop's condition
          if (i === len) break;
          this.part = "update"; this.op(s.line); this.part = "body"; // the element into the loop's variable
          st.iters++;
          const inner = new Scope(scope);
          inner.vars.set(s.name, { type: s.type, v: UNK });
          const f = this.runStmt(s.body, inner);
          if (f === BRK) break;
          if (f === RET) return f;
        }
        return 0;
      }
      case "return": {
        this.retVal = s.e ? this.evaluate(s.e, scope) : VOID;
        if (s.e) this.op(s.line);
        return RET;
      }
      case "break": return BRK;
      case "continue": return CONT;
    }
  }

  private stat(s: Stmt): LoopStat {
    let st = this.res.loops.get(s);
    if (!st) { st = { line: s.line, entries: 0, iters: 0 }; this.res.loops.set(s, st); }
    return st;
  }

  private loop(s: Stmt, scope: Scope, check: () => boolean, update: (() => void) | null, body: Stmt): Flow {
    const st = this.stat(s);
    st.entries++;
    while (check()) {
      st.iters++;
      const f = this.runStmt(body, new Scope(scope));
      if (f === BRK) break;
      if (f === RET) return f;
      if (update) update();
      this.tick();
    }
    return 0;
  }

  /** A loop's condition: unknown content → the worst case goes on, the best case stops (reported). */
  private cond(e: Expr, scope: Scope, line: number): boolean {
    const v = this.truth(e, scope);
    if (v !== null) return v;
    const go = this.opts.mode === "worst";
    this.decide(line, go ? "شرط الحلقة يتعلّق بقيم المعطيات: في الحالة الأسوأ تستمرّ الحلقة حتى يوقفها جزء الشرط المعروف."
      : "شرط الحلقة يتعلّق بقيم المعطيات: في الحالة الأحسن تتوقّف الحلقة فورًا.");
    return go;
  }

  private decide(line: number, text: string): void {
    const key = line + ":" + text;
    if (!this.res.decisions.has(key)) this.res.decisions.set(key, { line, text });
  }

  /** An if on unknown content. Worst case: no early exit, else the heavier branch; best case: the opposite. */
  private decideIf(s: Stmt & { k: "if" }): boolean {
    const worst = this.opts.mode === "worst";
    const exitThen = exits(s.then), exitElse = s.else ? exits(s.else) : false;
    let take: boolean, why: string;
    if (exitThen !== exitElse) {
      take = worst ? !exitThen : exitThen;
      why = worst ? "لا نخرج مبكرًا (لا return ولا break)" : "نخرج مبكرًا";
    } else {
      const wt = this.weight(s.then), we = s.else ? this.weight(s.else) : 0;
      take = worst ? wt >= we : wt < we;
      why = wt === we ? (take ? "ننفّذ «إذا»" : "ننفّذ «وإلّا»") : take === (wt > we) ? "ننفّذ الفرع الأثقل" : "ننفّذ الفرع الأخفّ";
      if (wt === we && !worst && !s.else) { take = false; why = "لا ننفّذ الفرع"; }
    }
    this.decide(s.line, "الشرط يتعلّق بقيم المعطيات: في الحالة " + (worst ? "الأسوأ" : "الأحسن") + " " + why + ".");
    return take;
  }

  /** A rough static size of a statement (a loop weighs much more than a line; a call more than an operation). */
  private weight(s: Stmt | Expr | null): number {
    if (!s) return 0;
    const memo = this.weights.get(s);
    if (memo !== undefined) return memo;
    let w = 0;
    const walk = (x: unknown): void => {
      if (!x || typeof x !== "object") return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      const o = x as { k?: string };
      if (o.k === "for" || o.k === "while" || o.k === "do" || o.k === "foreach") { w += 50 * Math.max(1, this.weight((o as { body: Stmt }).body)); return; }
      if (o.k === "call") w += 20;
      else if (o.k === "bin" || o.k === "assign" || o.k === "inc" || o.k === "index" || o.k === "return" || o.k === "un") w += 1;
      for (const [key, v] of Object.entries(o)) if (key !== "line" && key !== "k") walk(v);
    };
    walk(s);
    this.weights.set(s, w);
    return w;
  }

  // ── expressions ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  private truth(e: Expr, scope: Scope): boolean | null {
    const v = this.evaluate(e, scope);
    if (v.k === "bool") return v.v;
    if (v.k === "unk") return null;
    throw new RunError(e.line, "الشرط يجب أن يكون صحيحًا أو خاطئًا (bool).");
  }

  private arrayLiteral(e: Expr & { k: "new" }, scope: Scope): Val {
    for (const x of e.init ?? []) this.evaluate(x, scope);
    return { k: "arr", dims: [e.init?.length ?? 0] };
  }

  evaluate(e: Expr, scope: Scope): Val {
    this.tick();
    switch (e.k) {
      case "num": return num(e.v, e.int);
      case "str": return { k: "str", len: e.len };
      case "chr": return UNK;
      case "bool": return { k: "bool", v: e.v };
      case "null": return NULL;
      case "id": {
        const s = scope.find(e.name);
        if (!s) throw new RunError(e.line, this.methods.has(e.name) ? e.name + " عملية: استدعِها بأقواس." : "المتغيّر " + e.name + " غير معرَّف.");
        return s.v;
      }
      case "cast": {
        const v = this.evaluate(e.a, scope);
        if (v.k === "num") return INT_TYPES.has(e.type) ? num(v.v, true) : REAL_TYPES.has(e.type) ? { k: "num", v: v.v, int: false } : v;
        return e.type === "string" ? { k: "str", len: null } : v.k === "unk" ? UNK : v;
      }
      case "un": {
        const v = this.evaluate(e.a, scope);
        this.op(e.line);
        if (e.op === "!") return v.k === "bool" ? { k: "bool", v: !v.v } : v.k === "unk" ? UNK : bad(e.line, "«!» تحتاج قيمة bool.");
        return v.k === "num" ? num(-v.v, v.int) : UNK;
      }
      case "bin": return this.binary(e, scope);
      case "cond": {
        const c = this.truth(e.c, scope);
        if (c === null) this.decide(e.line, "شرط «? :» يتعلّق بقيم المعطيات: نأخذ القيمة الأولى.");
        return this.evaluate(c === false ? e.b : e.a, scope);
      }
      case "assign": {
        const value = e.value.k === "new" && !e.value.type.name ? this.arrayLiteral(e.value, scope) : this.evaluate(e.value, scope);
        if (e.op === "=") { this.op(e.line); return this.store(e.target, scope, value); }
        this.op(e.line, 2);
        const cur = this.load(e.target, scope);
        return this.store(e.target, scope, arith(e.op[0], cur, value, e.line));
      }
      case "inc": {
        this.op(e.line, 2);
        const cur = this.load(e.target, scope);
        if (cur.k !== "num" && cur.k !== "unk") throw new RunError(e.line, "«" + e.op + "» تحتاج عددًا.");
        const next = cur.k === "num" ? num(cur.v + (e.op === "++" ? 1 : -1), cur.int) : UNK;
        this.store(e.target, scope, next);
        return e.prefix ? next : cur;
      }
      case "index": return this.load(e, scope);
      case "member": return this.member(e, scope);
      case "new": return this.make(e, scope);
      case "call": return this.call(e, scope);
    }
  }

  private binary(e: Expr & { k: "bin" }, scope: Scope): Val {
    const a = this.evaluate(e.a, scope);
    if (e.op === "&&" || e.op === "||") {
      this.op(e.line);
      const isAnd = e.op === "&&";
      if (a.k === "bool" && a.v !== isAnd) return a;   // short-circuit: the right side is never evaluated
      const b = this.evaluate(e.b, scope);
      if (a.k === "bool" && b.k === "bool") return { k: "bool", v: isAnd ? a.v && b.v : a.v || b.v };
      if (b.k === "bool" && b.v !== isAnd) return b;
      if ((a.k !== "bool" && a.k !== "unk") || (b.k !== "bool" && b.k !== "unk")) throw new RunError(e.line, "«" + e.op + "» تحتاج قيمتي bool.");
      return UNK;
    }
    const b = this.evaluate(e.b, scope);
    this.op(e.line);
    if (e.op === "==" || e.op === "!=") {
      const eq = same(a, b);
      return eq === null ? UNK : { k: "bool", v: e.op === "==" ? eq : !eq };
    }
    if (e.op === "<" || e.op === ">" || e.op === "<=" || e.op === ">=") {
      if (a.k === "num" && b.k === "num") {
        const r = e.op === "<" ? a.v < b.v : e.op === ">" ? a.v > b.v : e.op === "<=" ? a.v <= b.v : a.v >= b.v;
        return { k: "bool", v: r };
      }
      if ((a.k === "num" || a.k === "unk") && (b.k === "num" || b.k === "unk")) return UNK;
      throw new RunError(e.line, "المقارنة «" + e.op + "» تحتاج عددين.");
    }
    if (e.op === "+" && (a.k === "str" || b.k === "str")) {
      const la = a.k === "str" ? a.len : null, lb = b.k === "str" ? b.len : null;
      return { k: "str", len: la !== null && lb !== null ? la + lb : null };
    }
    if (e.op === "&" || e.op === "|" || e.op === "^") {
      if (a.k === "bool" && b.k === "bool") return { k: "bool", v: e.op === "&" ? a.v && b.v : e.op === "|" ? a.v || b.v : a.v !== b.v };
      if (a.k === "num" && b.k === "num" && a.int && b.int) return num(e.op === "&" ? a.v & b.v : e.op === "|" ? a.v | b.v : a.v ^ b.v);
      return UNK;
    }
    if (e.op === "<<" || e.op === ">>") return a.k === "num" && b.k === "num" ? num(e.op === "<<" ? a.v * 2 ** b.v : Math.floor(a.v / 2 ** b.v)) : UNK;
    return arith(e.op, a, b, e.line);
  }

  // variables and cells
  private load(t: Expr, scope: Scope): Val {
    if (t.k === "id") return this.evaluate(t, scope);
    if (t.k === "index") {
      const arr = this.evaluate(t.obj, scope);
      const idx = t.idx.map(x => this.evaluate(x, scope));
      this.op(t.line);   // a cell of an array: one operation (read or write)
      this.checkIndex(arr, idx, t.line);
      return UNK;
    }
    if (t.k === "member") return this.member(t, scope);
    throw new RunError(t.line, "لا يمكن الكتابة هنا.");
  }

  private checkIndex(arr: Val, idx: Val[], line: number): void {
    if (arr.k === "null") throw new RunError(line, "المصفوفة null: لم تُنشأ بـ new.");
    if (arr.k === "str") {
      const i = idx[0];
      if (idx.length !== 1) throw new RunError(line, "النص له فهرس واحد.");
      if (i.k === "num" && arr.len !== null && (i.v < 0 || i.v >= arr.len)) throw new RunError(line, "الفهرس " + i.v + " خارج حدود النص (طوله " + arr.len + ").");
      return;
    }
    if (arr.k !== "arr") throw new RunError(line, "[ ] تُستعمل مع مصفوفة أو نص.");
    if (idx.length !== arr.dims.length) throw new RunError(line, "المصفوفة لها " + arr.dims.length + " فهرس" + (arr.dims.length > 1 ? "ان" : "") + ".");
    idx.forEach((i, d) => {
      if (i.k === "num" && (i.v < 0 || i.v >= arr.dims[d] || !Number.isInteger(i.v))) throw new RunError(line, "الفهرس " + i.v + " خارج حدود المصفوفة (طولها " + arr.dims[d] + ").");
    });
  }

  private store(t: Expr, scope: Scope, v: Val): Val {
    if (t.k === "id") {
      const s = scope.find(t.name);
      if (!s) throw new RunError(t.line, "المتغيّر " + t.name + " غير معرَّف.");
      s.v = this.coerce(s.type, v);
      return s.v;
    }
    if (t.k === "index") {
      const arr = this.evaluate(t.obj, scope);
      const idx = t.idx.map(x => this.evaluate(x, scope));
      this.checkIndex(arr, idx, t.line);
      if (arr.k === "str") throw new RunError(t.line, "لا يمكن تغيير حرف في نص (string) في C#.");
      this.op(t.line);
      return v;
    }
    throw new RunError(t.line, "لا يمكن التعويض هنا.");
  }

  private member(e: Expr & { k: "member" }, scope: Scope): Val {
    if (e.obj.k === "id" && !scope.find(e.obj.name)) {
      if (e.obj.name === "Math" && e.name === "PI") return { k: "num", v: Math.PI, int: false };
      if (e.obj.name === "int" && (e.name === "MaxValue" || e.name === "MinValue")) return num(e.name === "MaxValue" ? 2147483647 : -2147483648);
    }
    const o = this.evaluate(e.obj, scope);
    if (e.name === "Length") {
      if (o.k === "arr") return num(o.dims.reduce((a, b) => a * b, 1));
      if (o.k === "str") return o.len === null ? UNK : num(o.len);
      if (o.k === "null") throw new RunError(e.line, "Length على null.");
    }
    throw new RunError(e.line, "الخاصية " + e.name + " غير مدعومة في محلّل زمن التشغيل.");
  }

  private make(e: Expr & { k: "new" }, scope: Scope): Val {
    this.op(e.line);
    const t = e.type;
    if (t.ranks.length) {
      if (e.init) return this.arrayLiteral(e, scope);
      const dims = (e.dims ?? []).map(d => this.evaluate(d, scope));
      if (dims.some(d => d.k !== "num")) throw new RunError(e.line, "طول المصفوفة غير معروف للمحلّل.");
      const ds = dims.map(d => (d as { v: number }).v);
      if (ds.some(d => d < 0)) throw new RunError(e.line, "طول مصفوفة سالب.");
      return { k: "arr", dims: ds };
    }
    const args = e.args.map(a => this.evaluate(a, scope));
    switch (t.name) {
      case "Node": {
        if (args.length === 1) return { k: "node", ch: { len: 1 }, pos: 0 };
        if (args.length === 2) {
          const next = args[1];
          if (next.k === "null") return { k: "node", ch: { len: 1 }, pos: 0 };
          if (next.k === "node") return { k: "node", ch: { len: next.ch.len - next.pos + 1 }, pos: 0 };
        }
        throw new RunError(e.line, "new Node تتلقّى قيمة، أو قيمة وخلية تالية.");
      }
      case "Stack": return { k: "coll", kind: "stack", size: 0 };
      case "Queue": return { k: "coll", kind: "queue", size: 0 };
      case "BinNode": {
        if (args.length === 1) return { k: "tree", size: 1, shape: "balanced" };
        if (args.length === 3) {
          const size = (x: Val) => (x.k === "tree" ? x.size : 0);
          return { k: "tree", size: size(args[0]) + 1 + size(args[2]), shape: args[0].k === "tree" ? args[0].shape : args[2].k === "tree" ? args[2].shape : "balanced" };
        }
        throw new RunError(e.line, "new BinNode تتلقّى قيمة، أو ابنًا أيسر وقيمة وابنًا أيمن.");
      }
      case "Random": return UNK;
    }
    throw new RunError(e.line, "النوع " + t.name + " غير مدعوم في محلّل زمن التشغيل.");
  }

  private call(e: Expr & { k: "call" }, scope: Scope): Val {
    const c = e.callee;
    if (c.k === "id") {
      const m = this.methods.get(c.name);
      if (!m) throw new RunError(e.line, "العملية " + c.name + " غير معرَّفة في الكود.");
      const args = e.args.map(a => this.evaluate(a, scope));
      this.op(e.line);
      return this.invoke(m, args, this.globalOf(scope), e.line);
    }
    if (c.k !== "member") throw new RunError(e.line, "استدعاء غير مدعوم.");
    // static calls: Console, Math, int.Parse …
    if (c.obj.k === "id" && !scope.find(c.obj.name)) {
      const args = e.args.map(a => this.evaluate(a, scope));
      this.op(e.line);
      return this.staticCall(c.obj.name, c.name, args, e.line);
    }
    const o = this.evaluate(c.obj, scope);
    const args = e.args.map(a => this.evaluate(a, scope));
    this.op(e.line);
    return this.objectCall(o, c.name, args, e.line);
  }

  private globalOf(scope: Scope): Scope { let s = scope; while (s.parent) s = s.parent; return s; }

  private staticCall(cls: string, name: string, args: Val[], line: number): Val {
    const nums = () => args.map(a => (a.k === "num" ? a.v : null));
    if (cls === "Console") {
      if (name === "WriteLine" || name === "Write") return VOID;
      if (name === "ReadLine") return { k: "str", len: null };
      if (name === "Read") return UNK;
    }
    if (cls === "Math") {
      const v = nums();
      const known = v.every(x => x !== null);
      const real = (r: number) => (known ? { k: "num", v: r, int: false } as Val : UNK);
      const intLike = args.every(a => a.k === "num" && a.int);
      switch (name) {
        case "Max": case "Min": return known ? num((name === "Max" ? Math.max : Math.min)(v[0]!, v[1]!), intLike) : UNK;
        case "Abs": return known ? num(Math.abs(v[0]!), intLike) : UNK;
        case "Sqrt": return real(Math.sqrt(v[0] ?? 0));
        case "Pow": return real((v[0] ?? 0) ** (v[1] ?? 0));
        case "Floor": return real(Math.floor(v[0] ?? 0));
        case "Ceiling": return real(Math.ceil(v[0] ?? 0));
        case "Round": return real(Math.round(v[0] ?? 0));
        case "Log": return real(args.length === 2 ? Math.log(v[0] ?? 0) / Math.log(v[1] ?? 0) : Math.log(v[0] ?? 0));
        case "Log2": return real(Math.log2(v[0] ?? 0));
        case "Log10": return real(Math.log10(v[0] ?? 0));
      }
    }
    if ((cls === "int" || cls === "double" || cls === "long") && name === "Parse") return UNK;
    if (cls === "Convert") return UNK;
    if (cls === "string" && (name === "Concat" || name === "Join")) return { k: "str", len: null };
    throw new RunError(line, "العملية " + cls + "." + name + " غير مدعومة في محلّل زمن التشغيل.");
  }

  private objectCall(o: Val, name: string, args: Val[], line: number): Val {
    if (o.k === "null") throw new RunError(line, "استدعاء " + name + " على null: لا شيء هنا (هل انتهت السلسلة أو الشجرة؟).");
    if (o.k === "arr" && name === "GetLength") {
      const d = args[0];
      if (d?.k !== "num" || d.v < 0 || d.v >= o.dims.length) throw new RunError(line, "GetLength برقم بُعد غير صحيح.");
      return num(o.dims[d.v]);
    }
    if (o.k === "str") {
      switch (name) {
        case "Substring": {
          const [a, b] = args;
          if (a?.k === "num" && (args.length === 1 ? o.len !== null : b?.k === "num")) {
            const len = args.length === 1 ? o.len! - a.v : (b as { v: number }).v;
            if (a.v < 0 || len < 0 || (o.len !== null && a.v + len > o.len)) throw new RunError(line, "Substring خارج حدود النص.");
            return { k: "str", len };
          }
          return { k: "str", len: null };
        }
        case "ToUpper": case "ToLower": case "Trim": return { k: "str", len: name === "Trim" ? null : o.len };
        case "Equals": case "CompareTo": return UNK;
        case "ToString": return o;
      }
      throw new RunError(line, "العملية " + name + " على نص غير مدعومة في محلّل زمن التشغيل (بعضها يمرّ على النص كله: احسبها حلقة).");
    }
    if (o.k === "node") {
      switch (name) {
        case "GetValue": return UNK;
        case "GetNext": return o.pos + 1 < o.ch.len ? { k: "node", ch: o.ch, pos: o.pos + 1 } : NULL;
        case "HasNext": return { k: "bool", v: o.pos + 1 < o.ch.len };
        case "SetValue": return VOID;
        case "SetNext": {
          const nx = args[0];
          o.ch.len = o.pos + 1 + (nx?.k === "node" ? nx.ch.len - nx.pos : 0);
          this.res.notes.add("SetNext: المحلّل يتابع طول السلسلة فقط (لا قيمها).");
          return VOID;
        }
        case "ToString": return { k: "str", len: null };
      }
    }
    if (o.k === "coll") {
      const st = o.kind === "stack";
      const add = st ? "Push" : "Insert", take = st ? "Pop" : "Remove", look = st ? "Top" : "Head";
      if (name === add) { o.size++; return VOID; }
      if (name === take || name === look) {
        if (o.size === 0) throw new RunError(line, name + " على " + (st ? "راصّة" : "دور") + " فارغ" + (st ? "ة" : "") + ".");
        if (name === take) o.size--;
        return UNK;
      }
      if (name === "IsEmpty") return { k: "bool", v: o.size === 0 };
      if (name === "ToString") return { k: "str", len: null };
    }
    if (o.k === "tree") {
      const left = o.shape === "skewed" ? o.size - 1 : Math.floor((o.size - 1) / 2);
      const right = o.size - 1 - left;
      const sub = (s: number): Val => (s > 0 ? { k: "tree", size: s, shape: o.shape } : NULL);
      switch (name) {
        case "GetValue": return UNK;
        case "GetLeft": return sub(left);
        case "GetRight": return sub(right);
        case "HasLeft": return { k: "bool", v: left > 0 };
        case "HasRight": return { k: "bool", v: right > 0 };
        case "SetValue": return VOID;
        case "SetLeft": case "SetRight": this.res.notes.add("SetLeft / SetRight: المحلّل لا يغيّر شكل الشجرة."); return VOID;
        case "ToString": return { k: "str", len: null };
      }
    }
    if (o.k === "unk" && (name === "ToString" || name === "Equals" || name === "CompareTo" || name === "Next")) return UNK;
    if (o.k === "num" && name === "ToString") return { k: "str", len: null };
    throw new RunError(line, "العملية " + name + " غير مدعومة على هذه القيمة في محلّل زمن التشغيل.");
  }
}

function bad(line: number, message: string): never { throw new RunError(line, message); }

function same(a: Val, b: Val): boolean | null {
  if (a.k === "null" || b.k === "null") {
    if (a.k === "unk" || b.k === "unk") return null;
    return a.k === b.k;
  }
  if (a.k === "num" && b.k === "num") return a.v === b.v;
  if (a.k === "bool" && b.k === "bool") return a.v === b.v;
  if (a.k === "node" && b.k === "node") return a.ch === b.ch && a.pos === b.pos;
  return null;
}

function arith(op: string, a: Val, b: Val, line: number): Val {
  if (a.k === "str" && op === "+") return { k: "str", len: a.len !== null && b.k === "str" && b.len !== null ? a.len + b.len : null };
  if (a.k === "unk" || b.k === "unk") return UNK;
  if (a.k !== "num" || b.k !== "num") throw new RunError(line, "العملية «" + op + "» تحتاج أعدادًا.");
  const int = a.int && b.int;
  switch (op) {
    case "+": return num(a.v + b.v, int);
    case "-": return num(a.v - b.v, int);
    case "*": return num(a.v * b.v, int);
    case "/":
      if (b.v === 0 && int) throw new RunError(line, "قسمة على صفر.");
      return num(a.v / b.v, int);
    case "%":
      if (b.v === 0 && int) throw new RunError(line, "باقي قسمة على صفر.");
      return num(a.v % b.v, int);
  }
  throw new RunError(line, "العملية «" + op + "» غير مدعومة.");
}

/** Does a statement leave the loop or the method (return, break) — not counting a break of a loop inside it? */
export function exits(s: Stmt): boolean {
  switch (s.k) {
    case "return": case "break": return true;
    case "block": return s.body.some(exits);
    case "if": return exits(s.then) || (s.else ? exits(s.else) : false);
    case "for": case "while": case "do": case "foreach": return hasReturn(s.body);
    default: return false;
  }
}
function hasReturn(s: Stmt): boolean {
  switch (s.k) {
    case "return": return true;
    case "block": return s.body.some(hasReturn);
    case "if": return hasReturn(s.then) || (s.else ? hasReturn(s.else) : false);
    case "for": case "while": case "do": case "foreach": return hasReturn(s.body);
    default: return false;
  }
}

export { CsError };
