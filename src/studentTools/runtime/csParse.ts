// RT1 — «محرّر زمن التشغيل» (docs/enterprise-data-structures-course.md §11): a reader for the part of C# the course «مبنى المعطيات»
// writes — methods (static or inside a class), local variables, arrays, if / else, for, foreach, while, do … while, return, break,
// continue, calls, and the book's classes Node<T>, Stack<T>, Queue<T>, BinNode<T>. It only READS the text into a tree: nothing is
// compiled or executed by the browser. What it does not know is refused with the line and an Arabic reason — never guessed.

export type TypeRef = { name: string; args: TypeRef[]; ranks: number[] };

type At = { line: number };
export type Expr =
  | At & { k: "num"; v: number; int: boolean }
  | At & { k: "str"; len: number | null }
  | At & { k: "chr" }
  | At & { k: "bool"; v: boolean }
  | At & { k: "null" }
  | At & { k: "id"; name: string }
  | At & { k: "bin"; op: string; a: Expr; b: Expr }
  | At & { k: "un"; op: "!" | "-" | "+"; a: Expr }
  | At & { k: "assign"; op: string; target: Expr; value: Expr }
  | At & { k: "inc"; op: "++" | "--"; prefix: boolean; target: Expr }
  | At & { k: "cond"; c: Expr; a: Expr; b: Expr }
  | At & { k: "call"; callee: Expr; args: Expr[] }
  | At & { k: "member"; obj: Expr; name: string }
  | At & { k: "index"; obj: Expr; idx: Expr[] }
  | At & { k: "new"; type: TypeRef; args: Expr[]; dims: Expr[] | null; init: Expr[] | null }
  | At & { k: "cast"; type: string; a: Expr };

export type Decl = { name: string; init: Expr | null; line: number };
export type Stmt =
  | At & { k: "block"; body: Stmt[] }
  | At & { k: "decl"; type: TypeRef; vars: Decl[] }
  | At & { k: "expr"; e: Expr }
  | At & { k: "if"; c: Expr; then: Stmt; else: Stmt | null }
  | At & { k: "for"; init: Stmt[]; cond: Expr | null; update: Expr[]; body: Stmt }
  | At & { k: "foreach"; type: TypeRef; name: string; src: Expr; body: Stmt }
  | At & { k: "while"; c: Expr; body: Stmt }
  | At & { k: "do"; body: Stmt; c: Expr; condLine: number }
  | At & { k: "return"; e: Expr | null }
  | At & { k: "break" }
  | At & { k: "continue" }
  | At & { k: "empty" };

export type Param = { type: TypeRef; name: string };
export type Method = { name: string; ret: TypeRef; params: Param[]; body: Stmt & { k: "block" }; line: number };
export type Program = { methods: Method[]; top: Stmt[] };

export class CsError extends Error {
  readonly line: number;
  constructor(line: number, message: string) { super(message); this.line = line; }
}

type Tok = { t: "id" | "num" | "str" | "chr" | "op" | "eof"; v: string; line: number; len?: number | null };

/** The longest operators first. */
const OPS = ["<<=", ">>=", "==", "!=", "<=", ">=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=", "%=", "=>", "??", "<<", ">>",
  "+", "-", "*", "/", "%", "<", ">", "=", "!", "(", ")", "{", "}", "[", "]", ";", ",", ".", "?", ":", "&", "|", "^", "~"];

/** The program's text is limited (the panel is for a fragment or a few methods). */
export const RUNTIME_CODE_MAX = 6000;

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0, line = 1;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (c === " " || c === "\t" || c === "\r" || c === " ") { i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") {
      const start = line;
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) { if (src[i] === "\n") line++; i++; }
      if (i >= n) throw new CsError(start, "تعليق «/*» لم يُغلق بـ «*/».");
      i += 2; continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let j = i;
      while (j < n && /[0-9_]/.test(src[j])) j++;
      let isInt = true;
      if (src[j] === "." && /[0-9]/.test(src[j + 1] ?? "")) { isInt = false; j++; while (j < n && /[0-9_]/.test(src[j])) j++; }
      if (/[eE]/.test(src[j] ?? "") && /[-+0-9]/.test(src[j + 1] ?? "")) { isInt = false; j += 2; while (j < n && /[0-9]/.test(src[j])) j++; }
      let text = src.slice(i, j).replace(/_/g, "");
      if (/[fFdDmM]/.test(src[j] ?? "")) { isInt = false; j++; }
      else if (/[lLuU]/.test(src[j] ?? "")) { j++; if (/[lLuU]/.test(src[j] ?? "")) j++; }
      if (!isInt && !text.includes(".") && !/e/i.test(text)) text += ".0";
      out.push({ t: "num", v: text, line });
      i = j; continue;
    }
    if (/[A-Za-z_À-￿]/.test(c) && !/[⁦-⁩‎‏]/.test(c)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_À-￿]/.test(src[j]) && !/[⁦-⁩‎‏]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j), line });
      i = j; continue;
    }
    if (c === "@" && src[i + 1] === "\"") {
      let j = i + 2, len = 0;
      const start = line;
      while (j < n) {
        if (src[j] === "\"" && src[j + 1] === "\"") { len++; j += 2; continue; }
        if (src[j] === "\"") break;
        if (src[j] === "\n") line++;
        len++; j++;
      }
      if (j >= n) throw new CsError(start, "نص بين علامتي تنصيص لم يُغلق.");
      out.push({ t: "str", v: "", line: start, len });
      i = j + 1; continue;
    }
    if (c === "\"" || (c === "$" && src[i + 1] === "\"")) {
      const interpolated = c === "$";
      let j = i + (interpolated ? 2 : 1), len = 0;
      while (j < n && src[j] !== "\"") {
        if (src[j] === "\n") throw new CsError(line, "نص بين علامتي تنصيص لم يُغلق في السطر نفسه.");
        if (src[j] === "\\") j++;
        len++; j++;
      }
      if (j >= n) throw new CsError(line, "نص بين علامتي تنصيص لم يُغلق.");
      out.push({ t: "str", v: "", line, len: interpolated ? null : len });
      i = j + 1; continue;
    }
    if (c === "'") {
      let j = i + 1;
      if (src[j] === "\\") j++;
      j++;
      if (src[j] !== "'") throw new CsError(line, "حرف بين علامتين ' ' غير مكتمل.");
      out.push({ t: "chr", v: "", line });
      i = j + 1; continue;
    }
    const op = OPS.find(o => src.startsWith(o, i));
    if (!op) throw new CsError(line, "رمز غير معروف «" + c + "».");
    out.push({ t: "op", v: op, line });
    i += op.length;
  }
  out.push({ t: "eof", v: "", line });
  return out;
}

const PRIMITIVES = new Set(["int", "long", "short", "byte", "uint", "ulong", "double", "float", "decimal", "bool", "char", "string", "void", "var", "object"]);
const NOT_SUPPORTED: Record<string, string> = {
  switch: "الأمر switch", try: "الأمر try", catch: "الأمر catch", goto: "الأمر goto", yield: "الأمر yield", lock: "الأمر lock",
  using: "الأمر using داخل العملية", throw: "الأمر throw", unsafe: "الكود unsafe", delegate: "delegate", async: "async", await: "await",
};
const MODIFIERS = new Set(["public", "private", "protected", "internal", "static", "override", "virtual", "sealed", "abstract", "readonly", "extern", "new"]);

class Parser {
  private i = 0;
  private readonly toks: Tok[];
  constructor(toks: Tok[]) { this.toks = toks; }
  private atEnd(): boolean { return this.toks[this.i].t === "eof"; }

  private get tok(): Tok { return this.toks[this.i]; }
  private peek(k = 1): Tok { return this.toks[Math.min(this.i + k, this.toks.length - 1)]; }
  private is(v: string): boolean { const t = this.tok; return (t.t === "op" || t.t === "id") && t.v === v; }
  private eat(v: string): boolean { if (this.is(v)) { this.i++; return true; } return false; }
  private expect(v: string): Tok {
    if (!this.is(v)) throw new CsError(this.tok.line, "كان متوقّعًا «" + v + "»" + (this.tok.t === "eof" ? " قبل نهاية الكود." : " بدل «" + this.show(this.tok) + "»."));
    return this.toks[this.i++];
  }
  private show(t: Tok): string { return t.t === "str" ? "\"…\"" : t.t === "chr" ? "'…'" : t.v; }
  private ident(): Tok {
    const t = this.tok;
    if (t.t !== "id") throw new CsError(t.line, "كان متوقّعًا اسم" + (t.t === "eof" ? " قبل نهاية الكود." : " بدل «" + this.show(t) + "»."));
    this.i++;
    return t;
  }

  program(): Program {
    const methods: Method[] = [], top: Stmt[] = [];
    this.members(methods, top, false);
    if (this.tok.t !== "eof") throw new CsError(this.tok.line, "«" + this.show(this.tok) + "» زائد هنا.");
    return { methods, top };
  }

  /** using lines, namespaces and classes are skipped; inside them only methods (and simple fields) are read. */
  private members(methods: Method[], top: Stmt[], inClass: boolean): void {
    while (!this.atEnd() && !(inClass && this.is("}"))) {
      if (this.is("using") && this.peek().t === "id" && !this.peekIs(1, "(")) { while (!this.is(";") && !this.atEnd()) this.i++; this.expect(";"); continue; }
      if (this.is("namespace")) {
        this.i++; this.ident(); while (this.eat(".")) this.ident();
        if (this.eat(";")) continue;
        this.expect("{"); this.members(methods, top, true); this.expect("}"); continue;
      }
      const save = this.i;
      while (this.tok.t === "id" && MODIFIERS.has(this.tok.v)) this.i++;
      if (this.is("class") || this.is("struct")) {
        this.i++; this.ident();
        if (this.eat("<")) { while (!this.is(">") && !this.atEnd()) this.i++; this.expect(">"); }
        if (this.eat(":")) { this.type(); while (this.eat(",")) this.type(); }
        this.expect("{"); this.members(methods, top, true); this.expect("}"); continue;
      }
      const m = this.tryMethod();
      if (m) { methods.push(m); continue; }
      this.i = save;
      if (inClass) {
        // a field: «static int count = 0;» — read as a declaration that runs before the method
        const s = this.statement();
        if (s.k !== "decl") throw new CsError(s.line, "داخل الفئة يُقرأ فقط تعريف عمليات ومتغيّرات.");
        top.push(s);
        continue;
      }
      top.push(this.statement());
    }
  }

  private peekIs(k: number, v: string): boolean { const t = this.peek(k); return (t.t === "op" || t.t === "id") && t.v === v; }

  private tryMethod(): Method | null {
    const save = this.i;
    while (this.tok.t === "id" && MODIFIERS.has(this.tok.v)) this.i++;
    try {
      if (this.tok.t !== "id") { this.i = save; return null; }
      const ret = this.type();
      const name = this.tok;
      if (name.t !== "id" || !this.peekIs(1, "(")) { this.i = save; return null; }
      if (PRIMITIVES.has(name.v)) { this.i = save; return null; }
      this.i++;
      this.expect("(");
      const params: Param[] = [];
      if (!this.is(")")) {
        do {
          while (this.is("ref") || this.is("out") || this.is("params") || this.is("in")) this.i++;
          const type = this.type();
          params.push({ type, name: this.ident().v });
          if (this.eat("=")) this.expr();
        } while (this.eat(","));
      }
      this.expect(")");
      if (!this.is("{")) { this.i = save; return null; }
      const body = this.block();
      return { name: name.v, ret, params, body, line: name.line };
    } catch (e) {
      // a header that is not a method (it is a statement): read again as a statement; an error INSIDE a method's body is real
      if (e instanceof InBody) throw e.inner;
      this.i = save;
      return null;
    }
  }

  type(): TypeRef {
    const t = this.ident();
    let name = t.v;
    while (this.is(".") && this.peek().t === "id") { this.i++; name += "." + this.ident().v; }
    const args: TypeRef[] = [];
    if (this.is("<")) {
      this.i++;
      do args.push(this.type()); while (this.eat(","));
      this.expect(">");
    }
    if (this.is("?")) this.i++;
    const ranks: number[] = [];
    while (this.is("[") && (this.peekIs(1, "]") || this.peekIs(1, ","))) {
      this.i++;
      let r = 1;
      while (this.eat(",")) r++;
      this.expect("]");
      ranks.push(r);
    }
    return { name, args, ranks };
  }

  block(): Stmt & { k: "block" } {
    const open = this.expect("{");
    const body: Stmt[] = [];
    try {
      while (!this.is("}")) {
        if (this.tok.t === "eof") throw new CsError(open.line, "القوس «{» في هذا السطر لم يُغلق بـ «}».");
        body.push(this.statement());
      }
    } catch (e) {
      if (e instanceof CsError) throw new InBody(e);
      throw e;
    }
    this.expect("}");
    return { k: "block", body, line: open.line };
  }

  /** A declaration «Type name [= …], …;» if the text is one; otherwise null (and nothing is consumed). */
  private tryDecl(): (Stmt & { k: "decl" }) | null {
    const t = this.tok;
    if (t.t !== "id") return null;
    if (t.v === "return" || t.v === "new" || t.v === "true" || t.v === "false" || t.v === "null" || t.v === "this") return null;
    const save = this.i;
    try {
      if (this.eat("const")) { /* const int N = 5; */ }
      const type = this.type();
      const name = this.tok;
      if (name.t !== "id" || !(this.peekIs(1, "=") || this.peekIs(1, ";") || this.peekIs(1, ",") || this.peekIs(1, "in"))) { this.i = save; return null; }
      if (!PRIMITIVES.has(type.name) && type.args.length === 0 && type.ranks.length === 0 && this.peekIs(1, "in")) { /* foreach (x in …) without a type: not a declaration */ }
      const vars: Decl[] = [];
      do {
        const n = this.ident();
        vars.push({ name: n.v, init: this.eat("=") ? this.initializer() : null, line: n.line });
      } while (this.eat(","));
      return { k: "decl", type, vars, line: t.line };
    } catch {
      this.i = save;
      return null;
    }
  }

  /** «= value» or «= { 1, 2, 3 }» (an array written out). */
  private initializer(): Expr {
    if (this.is("{")) {
      const open = this.tok;
      this.i++;
      const init: Expr[] = [];
      if (!this.is("}")) { do { if (this.is("}")) break; init.push(this.expr()); } while (this.eat(",")); }
      this.expect("}");
      return { k: "new", type: { name: "", args: [], ranks: [1] }, args: [], dims: null, init, line: open.line };
    }
    return this.expr();
  }

  statement(): Stmt {
    const t = this.tok;
    if (t.t === "id" && NOT_SUPPORTED[t.v]) throw new CsError(t.line, NOT_SUPPORTED[t.v] + " غير مدعوم في محلّل زمن التشغيل.");
    if (this.is("{")) return this.block();
    if (this.eat(";")) return { k: "empty", line: t.line };
    if (this.is("if")) {
      this.i++; this.expect("(");
      const c = this.expr();
      this.expect(")");
      const then = this.statement();
      const els = this.eat("else") ? this.statement() : null;
      return { k: "if", c, then, else: els, line: t.line };
    }
    if (this.is("while")) {
      this.i++; this.expect("(");
      const c = this.expr();
      this.expect(")");
      return { k: "while", c, body: this.statement(), line: t.line };
    }
    if (this.is("do")) {
      this.i++;
      const body = this.statement();
      const w = this.expect("while");
      this.expect("(");
      const c = this.expr();
      this.expect(")"); this.expect(";");
      return { k: "do", body, c, condLine: w.line, line: t.line };
    }
    if (this.is("for")) {
      this.i++; this.expect("(");
      const init: Stmt[] = [];
      if (!this.is(";")) {
        const d = this.tryDecl();
        if (d) init.push(d);
        else { do { const e = this.expr(); init.push({ k: "expr", e, line: e.line }); } while (this.eat(",")); }
      }
      this.expect(";");
      const cond = this.is(";") ? null : this.expr();
      this.expect(";");
      const update: Expr[] = [];
      if (!this.is(")")) { do update.push(this.expr()); while (this.eat(",")); }
      this.expect(")");
      return { k: "for", init, cond, update, body: this.statement(), line: t.line };
    }
    if (this.is("foreach")) {
      this.i++; this.expect("(");
      const type = this.type();
      const name = this.ident().v;
      this.expect("in");
      const src = this.expr();
      this.expect(")");
      return { k: "foreach", type, name, src, body: this.statement(), line: t.line };
    }
    if (this.is("return")) {
      this.i++;
      const e = this.is(";") ? null : this.expr();
      this.expect(";");
      return { k: "return", e, line: t.line };
    }
    if (this.is("break")) { this.i++; this.expect(";"); return { k: "break", line: t.line }; }
    if (this.is("continue")) { this.i++; this.expect(";"); return { k: "continue", line: t.line }; }
    if (this.is("else")) throw new CsError(t.line, "«else» بلا «if» قبله.");
    const d = this.tryDecl();
    if (d) { this.expect(";"); return d; }
    const e = this.expr();
    if (!(e.k === "assign" || e.k === "inc" || e.k === "call" || e.k === "new")) throw new CsError(e.line, "هذا ليس أمرًا: تعبير وحده لا يُنفَّذ (هل نقص «=» أو استدعاء؟).");
    if (!this.is(";")) throw new CsError(this.tok.t === "eof" ? e.line : this.tok.line, "كان متوقّعًا «;» في آخر الأمر.");
    this.i++;
    return { k: "expr", e, line: t.line };
  }

  expr(): Expr { return this.assignment(); }

  private assignment(): Expr {
    const left = this.conditional();
    const t = this.tok;
    if (t.t === "op" && ["=", "+=", "-=", "*=", "/=", "%="].includes(t.v)) {
      if (!(left.k === "id" || left.k === "index" || left.k === "member")) throw new CsError(t.line, "الطرف الأيسر من «" + t.v + "» يجب أن يكون متغيّرًا أو خلية.");
      this.i++;
      const value = this.is("{") ? this.initializer() : this.assignment();
      return { k: "assign", op: t.v, target: left, value, line: t.line };
    }
    if (t.t === "op" && t.v === "=>") throw new CsError(t.line, "التعابير «=>» (lambda) غير مدعومة في محلّل زمن التشغيل.");
    return left;
  }

  private conditional(): Expr {
    const c = this.binary(0);
    if (this.is("?")) {
      const q = this.tok;
      this.i++;
      const a = this.assignment();
      this.expect(":");
      const b = this.assignment();
      return { k: "cond", c, a, b, line: q.line };
    }
    return c;
  }

  private static readonly LEVELS: readonly (readonly string[])[] = [["??"], ["||"], ["&&"], ["|"], ["^"], ["&"], ["==", "!="], ["<", ">", "<=", ">="], ["<<", ">>"], ["+", "-"], ["*", "/", "%"]];

  private binary(level: number): Expr {
    if (level >= Parser.LEVELS.length) return this.unary();
    let a = this.binary(level + 1);
    for (;;) {
      const t = this.tok;
      if (t.t === "op" && Parser.LEVELS[level].includes(t.v)) {
        if (t.v === "??") throw new CsError(t.line, "العملية «??» غير مدعومة في محلّل زمن التشغيل.");
        this.i++;
        const b = this.binary(level + 1);
        a = { k: "bin", op: t.v, a, b, line: t.line };
        continue;
      }
      if (level === 7 && t.t === "id" && (t.v === "is" || t.v === "as")) throw new CsError(t.line, "«" + t.v + "» غير مدعومة في محلّل زمن التشغيل.");
      return a;
    }
  }

  private unary(): Expr {
    const t = this.tok;
    if (t.t === "op" && (t.v === "!" || t.v === "-" || t.v === "+")) {
      this.i++;
      const a = this.unary();
      if (t.v === "-" && a.k === "num") return { ...a, v: -a.v };   // a negative literal is a value, not an operation
      if (t.v === "+") return a;
      return { k: "un", op: t.v as "!" | "-", a, line: t.line };
    }
    if (t.t === "op" && t.v === "~") throw new CsError(t.line, "العملية «~» غير مدعومة في محلّل زمن التشغيل.");
    if (t.t === "op" && (t.v === "++" || t.v === "--")) {
      this.i++;
      const target = this.unary();
      return { k: "inc", op: t.v as "++" | "--", prefix: true, target, line: t.line };
    }
    // a cast: «(int)x», «(double)s / n»
    if (this.is("(") && this.peek().t === "id" && PRIMITIVES.has(this.peek().v) && this.peekIs(2, ")")) {
      this.i++;
      const type = this.ident().v;
      this.expect(")");
      return { k: "cast", type, a: this.unary(), line: t.line };
    }
    return this.postfix(this.primary());
  }

  private postfix(e: Expr): Expr {
    for (;;) {
      const t = this.tok;
      if (this.is(".")) {
        this.i++;
        const name = this.ident();
        e = { k: "member", obj: e, name: name.v, line: name.line };
        // a generic method call «x.Method<int>(…)» is not in the course
        continue;
      }
      if (this.is("(")) {
        this.i++;
        const args: Expr[] = [];
        if (!this.is(")")) { do { while (this.is("ref") || this.is("out")) this.i++; args.push(this.expr()); } while (this.eat(",")); }
        this.expect(")");
        if (!(e.k === "id" || e.k === "member")) throw new CsError(t.line, "استدعاء غير مدعوم هنا.");
        e = { k: "call", callee: e, args, line: e.line };
        continue;
      }
      if (this.is("[")) {
        this.i++;
        const idx: Expr[] = [];
        do idx.push(this.expr()); while (this.eat(","));
        this.expect("]");
        e = { k: "index", obj: e, idx, line: t.line };
        continue;
      }
      if (t.t === "op" && (t.v === "++" || t.v === "--")) {
        this.i++;
        e = { k: "inc", op: t.v as "++" | "--", prefix: false, target: e, line: t.line };
        continue;
      }
      return e;
    }
  }

  private primary(): Expr {
    const t = this.tok;
    if (t.t === "num") { this.i++; return { k: "num", v: Number(t.v), int: !/[.eE]/.test(t.v), line: t.line }; }
    if (t.t === "str") { this.i++; return { k: "str", len: t.len ?? null, line: t.line }; }
    if (t.t === "chr") { this.i++; return { k: "chr", line: t.line }; }
    if (this.is("(")) {
      this.i++;
      const e = this.expr();
      this.expect(")");
      return e;
    }
    if (t.t === "id") {
      if (t.v === "true" || t.v === "false") { this.i++; return { k: "bool", v: t.v === "true", line: t.line }; }
      if (t.v === "null") { this.i++; return { k: "null", line: t.line }; }
      if (t.v === "new") {
        this.i++;
        if (this.is("[")) throw new CsError(t.line, "اكتب نوع المصفوفة بعد new، مثل new int[n].");
        const name = this.ident();
        const type: TypeRef = { name: name.v, args: [], ranks: [] };
        if (this.is("<")) { this.i++; do type.args.push(this.type()); while (this.eat(",")); this.expect(">"); }
        if (this.is("[")) {
          this.i++;
          let dims: Expr[] | null = null;
          if (this.is("]") || this.is(",")) {
            let r = 1;
            while (this.eat(",")) r++;
            this.expect("]");
            type.ranks.push(r);
          } else {
            dims = [];
            do dims.push(this.expr()); while (this.eat(","));
            this.expect("]");
            type.ranks.push(dims.length);
          }
          while (this.is("[") && (this.peekIs(1, "]") || this.peekIs(1, ","))) { this.i++; let r = 1; while (this.eat(",")) r++; this.expect("]"); type.ranks.push(r); }
          let init: Expr[] | null = null;
          if (this.is("{")) { const ini = this.initializer(); init = ini.k === "new" ? ini.init : null; }
          if (!dims && !init) throw new CsError(t.line, "مصفوفة جديدة بلا طول.");
          return { k: "new", type, args: [], dims, init, line: t.line };
        }
        this.expect("(");
        const args: Expr[] = [];
        if (!this.is(")")) { do args.push(this.expr()); while (this.eat(",")); }
        this.expect(")");
        return { k: "new", type, args, dims: null, init: null, line: t.line };
      }
      if (t.v === "this") throw new CsError(t.line, "«this» غير مدعومة: اكتب العمليات static.");
      this.i++;
      return { k: "id", name: t.v, line: t.line };
    }
    throw new CsError(t.line, t.t === "eof" ? "الكود انتهى قبل أن يكتمل التعبير." : "«" + this.show(t) + "» في غير مكانه.");
  }
}

/** An error inside a method's body: it is not «this header is not a method». */
class InBody extends Error {
  readonly inner: CsError;
  constructor(inner: CsError) { super(inner.message); this.inner = inner; }
}

export function parseProgram(src: string): Program {
  if (src.length > RUNTIME_CODE_MAX) throw new CsError(1, "الكود أطول من " + RUNTIME_CODE_MAX + " حرف: حلّل جزءًا منه.");
  try {
    return new Parser(tokenize(src)).program();
  } catch (e) {
    if (e instanceof InBody) throw e.inner;
    throw e;
  }
}
