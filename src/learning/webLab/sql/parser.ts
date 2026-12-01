// WL (docs/enterprise-883589-web-languages-plan.md §7) — the TEACHING SQL engine, part 1: text → statements.
//
// A closed subset of SQL Server's T-SQL, the one the course «883589W» teaches. Anything outside it is REFUSED with a message that
// says so («غير مدعوم في هذا المحرّر التعليمي») — never guessed, never half-run. Pure functions: no DOM, no network, no storage, no
// eval. Messages are Arabic, with the line they belong to.

export class SqlError extends Error {
  line: number;
  column: number;
  constructor(message: string, line = 1, column = 1) {
    super(message);
    this.name = "SqlError";
    this.line = line;
    this.column = column;
  }
}

// ── tokens ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Token = {
  /** id = a name or keyword · num · str · op = punctuation / operator · param = @name · eof */
  t: "id" | "num" | "str" | "op" | "param" | "eof";
  v: string;
  line: number;
  column: number;
  at: number;
  /** [bracketed] or "quoted" name: never a keyword. */
  quoted?: boolean;
  /** N'…' */
  national?: boolean;
};

const ID_START = /[A-Za-z_#֐-׿؀-ۿ]/;
const ID_PART = /[A-Za-z0-9_#$֐-׿؀-ۿ]/;

export function tokenize(sql: string): Token[] {
  const out: Token[] = [];
  let i = 0, line = 1, lineStart = 0;
  const push = (t: Token["t"], v: string, at: number, extra: Partial<Token> = {}) => { out.push({ t, v, line, column: at - lineStart + 1, at, ...extra }); };
  const fail = (msg: string, at: number): never => { throw new SqlError(msg, line, at - lineStart + 1); };
  while (i < sql.length) {
    const c = sql[i];
    if (c === "\n") { line++; i++; lineStart = i; continue; }
    if (c === " " || c === "\t" || c === "\r" || c === " " || c === "‏" || c === "‎") { i++; continue; }
    if (c === "-" && sql[i + 1] === "-") { while (i < sql.length && sql[i] !== "\n") i++; continue; }
    if (c === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      if (end < 0) fail("تعليق بدأ بـ /* ولم يُغلق بـ */.", i);
      for (let k = i; k < end; k++) if (sql[k] === "\n") { line++; lineStart = k + 1; }
      i = end + 2;
      continue;
    }
    if (c === "'" || ((c === "N" || c === "n") && sql[i + 1] === "'")) {
      const national = c !== "'";
      const start = i;
      i += national ? 2 : 1;
      let text = "";
      for (;;) {
        if (i >= sql.length) fail("نصّ بدأ بعلامة اقتباس ' ولم يُغلق. أضف ' في نهاية النص.", start);
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") { text += "'"; i += 2; continue; }
          i++;
          break;
        }
        if (sql[i] === "\n") { line++; lineStart = i + 1; }
        text += sql[i++];
      }
      out.push({ t: "str", v: text, line: lineOf(sql, start), column: columnOf(sql, start), at: start, national });
      continue;
    }
    if (c === "[") {
      const end = sql.indexOf("]", i + 1);
      if (end < 0) fail("اسم بدأ بـ [ ولم يُغلق بـ ].", i);
      push("id", sql.slice(i + 1, end), i, { quoted: true });
      i = end + 1;
      continue;
    }
    if (c === '"') {
      const end = sql.indexOf('"', i + 1);
      if (end < 0) fail('علامة " لم تُغلق. تذكّر: النص في SQL يُكتب بين علامتَي اقتباس مفردتين \'هكذا\'.', i);
      push("id", sql.slice(i + 1, end), i, { quoted: true });
      i = end + 1;
      continue;
    }
    if (c === "@") {
      let j = i + 1;
      while (j < sql.length && ID_PART.test(sql[j])) j++;
      if (j === i + 1) fail("بعد @ يجب أن يأتي اسم المتغيّر، مثل @Id.", i);
      push("param", sql.slice(i, j), i);
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(sql[i + 1] ?? ""))) {
      let j = i;
      while (j < sql.length && /[0-9]/.test(sql[j])) j++;
      if (sql[j] === "." && /[0-9]/.test(sql[j + 1] ?? "")) { j++; while (j < sql.length && /[0-9]/.test(sql[j])) j++; }
      else if (sql[j] === ".") j++;
      if (j < sql.length && ID_START.test(sql[j])) fail("«" + sql.slice(i, j + 1) + "…»: اسم لا يبدأ برقم. إن كان نصًّا فضعه بين علامتَي اقتباس مفردتين.", i);
      push("num", sql.slice(i, j), i);
      i = j;
      continue;
    }
    if (ID_START.test(c)) {
      let j = i + 1;
      while (j < sql.length && ID_PART.test(sql[j])) j++;
      push("id", sql.slice(i, j), i);
      i = j;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (two === "<>" || two === "!=" || two === "<=" || two === ">=") { push("op", two === "!=" ? "<>" : two, i); i += 2; continue; }
    if ("=<>+-*/%(),.;".includes(c)) { push("op", c, i); i++; continue; }
    fail("حرف غير متوقّع «" + c + "».", i);
  }
  out.push({ t: "eof", v: "", line, column: i - lineStart + 1, at: i });
  return out;
}
function lineOf(sql: string, at: number): number { let n = 1; for (let k = 0; k < at; k++) if (sql[k] === "\n") n++; return n; }
function columnOf(sql: string, at: number): number { const nl = sql.lastIndexOf("\n", at - 1); return at - nl; }

// ── the tree ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export type Pos = { line: number; column: number };
export type TypeBase = "int" | "bigint" | "smallint" | "tinyint" | "decimal" | "money" | "float" | "nvarchar" | "varchar" | "nchar" | "char" | "date" | "datetime" | "bit";
export type ColType = { base: TypeBase; length?: number; precision?: number; scale?: number };

export type Expr = (
  | { k: "lit"; kind: "int" | "num" | "str" | "null"; v: number | string | null; national?: boolean; scale?: number }
  | { k: "col"; table?: string; name: string; quoted?: boolean; si?: number; ci?: number }
  | { k: "param"; name: string }
  | { k: "un"; op: "-" | "NOT"; e: Expr }
  | { k: "bin"; op: "+" | "-" | "*" | "/" | "%" | "=" | "<>" | "<" | ">" | "<=" | ">=" | "AND" | "OR"; l: Expr; r: Expr }
  | { k: "between"; e: Expr; lo: Expr; hi: Expr; not: boolean }
  | { k: "in"; e: Expr; list: Expr[]; not: boolean }
  | { k: "like"; e: Expr; pattern: Expr; not: boolean }
  | { k: "isnull"; e: Expr; not: boolean }
  | { k: "fn"; name: string; args: Expr[]; star?: boolean; distinct?: boolean }
  | { k: "cast"; e: Expr; type: ColType }
) & { pos: Pos };

export type SelectItem = { star: true; table?: string; pos: Pos } | { star?: false; e: Expr; alias?: string; pos: Pos };
export type FromItem = { table: string; alias?: string; join?: "inner" | "left" | "cross"; on?: Expr; pos: Pos };
export type ColumnDef = {
  name: string; type: ColType; notNull?: boolean; nullable?: boolean; primaryKey?: boolean; unique?: boolean;
  identity?: { seed: number; step: number }; default?: Expr; check?: Expr; references?: { table: string; column?: string; name?: string }; pos: Pos;
};
export type TableConstraint =
  | { kind: "primaryKey" | "unique"; columns: string[]; name?: string; pos: Pos }
  | { kind: "foreignKey"; columns: string[]; table: string; refColumns: string[]; name?: string; pos: Pos }
  | { kind: "check"; e: Expr; name?: string; pos: Pos };

export type Statement = (
  | { k: "select"; distinct: boolean; top?: Expr; items: SelectItem[]; from: FromItem[]; where?: Expr; groupBy: Expr[]; having?: Expr; orderBy: { e: Expr; desc: boolean }[] }
  | { k: "insert"; table: string; columns?: string[]; rows: Expr[][] }
  | { k: "update"; table: string; sets: { column: string; e: Expr; pos: Pos }[]; where?: Expr }
  | { k: "delete"; table: string; where?: Expr }
  | { k: "create"; table: string; columns: ColumnDef[]; constraints: TableConstraint[] }
  | { k: "drop"; table: string }
  | { k: "declare"; vars: { name: string; type: ColType; init?: Expr }[] }
  | { k: "set"; name: string; e: Expr }
  | { k: "print"; e: Expr }
  | { k: "use"; name: string }
) & { pos: Pos; text: string };

const UNSUPPORTED_START: Record<string, string> = {
  ALTER: "ALTER", EXEC: "EXEC", EXECUTE: "EXEC", BEGIN: "BEGIN", COMMIT: "COMMIT", ROLLBACK: "ROLLBACK", TRUNCATE: "TRUNCATE", MERGE: "MERGE",
  WITH: "WITH", IF: "IF", WHILE: "WHILE", GRANT: "GRANT", REVOKE: "REVOKE", BACKUP: "BACKUP", RESTORE: "RESTORE",
};
const RESERVED = new Set(["SELECT", "FROM", "WHERE", "GROUP", "ORDER", "BY", "HAVING", "INSERT", "INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE", "TABLE", "DROP",
  "AND", "OR", "NOT", "NULL", "IS", "IN", "LIKE", "BETWEEN", "AS", "ON", "JOIN", "INNER", "LEFT", "RIGHT", "FULL", "OUTER", "CROSS", "DISTINCT", "TOP", "ASC", "DESC",
  "PRIMARY", "KEY", "FOREIGN", "REFERENCES", "UNIQUE", "CHECK", "DEFAULT", "IDENTITY", "CONSTRAINT", "DECLARE", "UNION", "CASE", "WHEN", "THEN", "ELSE", "END", "EXISTS", "GO", "PRINT", "USE"]);
const TYPES: Record<string, TypeBase> = {
  INT: "int", INTEGER: "int", BIGINT: "bigint", SMALLINT: "smallint", TINYINT: "tinyint", DECIMAL: "decimal", NUMERIC: "decimal", MONEY: "money", FLOAT: "float", REAL: "float",
  NVARCHAR: "nvarchar", VARCHAR: "varchar", NCHAR: "nchar", CHAR: "char", DATE: "date", DATETIME: "datetime", DATETIME2: "datetime", SMALLDATETIME: "datetime", BIT: "bit",
};
export const AGGREGATES = new Set(["COUNT", "SUM", "AVG", "MIN", "MAX"]);

/** Parses a whole script into its statements (separated by `;` or `GO`, or simply by the next statement's first word). */
export function parseScript(sql: string): Statement[] {
  const toks = tokenize(sql);
  let p = 0;
  const peek = (o = 0) => toks[Math.min(p + o, toks.length - 1)];
  const up = (t: Token) => (t.t === "id" && !t.quoted ? t.v.toUpperCase() : "");
  const isKw = (w: string, o = 0) => up(peek(o)) === w;
  const isOp = (v: string, o = 0) => peek(o).t === "op" && peek(o).v === v;
  const posOf = (t: Token): Pos => ({ line: t.line, column: t.column });
  const fail = (msg: string, t: Token = peek()): never => { throw new SqlError(msg, t.line, t.column); };
  const shown = (t: Token) => (t.t === "eof" ? "نهاية الأمر" : t.t === "str" ? "'" + t.v + "'" : "«" + t.v + "»");
  const eatKw = (w: string) => { if (isKw(w)) { p++; return true; } return false; };
  const eatOp = (v: string) => { if (isOp(v)) { p++; return true; } return false; };
  const needKw = (w: string, hint = "") => { if (!eatKw(w)) fail("توقّعنا الكلمة " + w + " هنا، ووجدنا " + shown(peek()) + "." + (hint ? " " + hint : "")); };
  const needOp = (v: string, hint = "") => { if (!eatOp(v)) fail("توقّعنا «" + v + "» هنا، ووجدنا " + shown(peek()) + "." + (hint ? " " + hint : "")); };

  function name(what: string): string {
    const t = peek();
    if (t.t === "str") fail("هنا يجب أن يأتي " + what + "، لا نصّ بين علامتَي اقتباس. الأسماء تُكتب بلا اقتباس (أو بين [ ]).");
    if (t.t !== "id") fail("توقّعنا " + what + " هنا، ووجدنا " + shown(t) + ".");
    if (!t.quoted && RESERVED.has(t.v.toUpperCase())) fail("توقّعنا " + what + " هنا، ووجدنا الكلمة المحجوزة " + t.v.toUpperCase() + ".");
    p++;
    return t.v;
  }
  /** table  |  dbo.table  |  db.dbo.table → the table's name */
  function tableName(): string {
    let n = name("اسم جدول");
    while (isOp(".") && peek(1).t === "id") { p++; n = name("اسم جدول"); }
    return n;
  }

  function type(): ColType {
    const t = peek();
    const base = TYPES[up(t)];
    if (!base) fail("توقّعنا نوع بيانات (مثل INT أو NVARCHAR(50) أو DATE)، ووجدنا " + shown(t) + ".");
    p++;
    const out: ColType = { base };
    if (eatOp("(")) {
      const a = peek();
      if (up(a) === "MAX") { p++; out.length = 4000; }
      else {
        if (a.t !== "num") fail("بين القوسين بعد النوع يأتي عدد، مثل NVARCHAR(50).");
        p++;
        if (base === "decimal") { out.precision = Number(a.v); out.scale = 0; if (eatOp(",")) { const b = peek(); if (b.t !== "num") fail("بعد الفاصلة بين العددين يأتي عدد الخانات العشرية، مثل DECIMAL(10,2)."); p++; out.scale = Number(b.v); } }
        else out.length = Number(a.v);
      }
      needOp(")");
    } else if (base === "decimal") { out.precision = 18; out.scale = 0; }
    if (base === "money") { out.precision = 19; out.scale = 4; }
    return out;
  }

  // ── expressions ──
  function expr(): Expr { return orExpr(); }
  function orExpr(): Expr {
    let l = andExpr();
    while (isKw("OR")) { const t = peek(); p++; l = { k: "bin", op: "OR", l, r: andExpr(), pos: posOf(t) }; }
    return l;
  }
  function andExpr(): Expr {
    let l = notExpr();
    while (isKw("AND")) { const t = peek(); p++; l = { k: "bin", op: "AND", l, r: notExpr(), pos: posOf(t) }; }
    return l;
  }
  function notExpr(): Expr {
    if (isKw("NOT")) { const t = peek(); p++; return { k: "un", op: "NOT", e: notExpr(), pos: posOf(t) }; }
    return predicate();
  }
  function predicate(): Expr {
    const l = additive();
    const t = peek();
    if (t.t === "op" && ["=", "<>", "<", ">", "<=", ">="].includes(t.v)) {
      p++;
      if (isKw("NULL")) fail("المقارنة مع NULL لا تُكتب بـ " + t.v + ". اكتب IS NULL أو IS NOT NULL.", t);
      return { k: "bin", op: t.v as "=", l, r: additive(), pos: posOf(t) };
    }
    if (isKw("IS")) {
      p++;
      const not = eatKw("NOT");
      needKw("NULL", "بعد IS يأتي NULL أو NOT NULL.");
      return { k: "isnull", e: l, not, pos: posOf(t) };
    }
    let not = false;
    if (isKw("NOT") && ["BETWEEN", "IN", "LIKE"].includes(up(peek(1)))) { p++; not = true; }
    if (eatKw("BETWEEN")) {
      const lo = additive();
      needKw("AND", "BETWEEN تُكتب: BETWEEN قيمة AND قيمة.");
      return { k: "between", e: l, lo, hi: additive(), not, pos: posOf(t) };
    }
    if (eatKw("IN")) {
      needOp("(", "IN تُكتب: IN (قيمة, قيمة, …).");
      if (isKw("SELECT")) fail("استعلام داخل استعلام (IN (SELECT …)) غير مدعوم في هذا المحرّر التعليمي.");
      const list = [expr()];
      while (eatOp(",")) list.push(expr());
      needOp(")", "أغلق قائمة IN بـ ).");
      return { k: "in", e: l, list, not, pos: posOf(t) };
    }
    if (eatKw("LIKE")) return { k: "like", e: l, pattern: additive(), not, pos: posOf(t) };
    return l;
  }
  function additive(): Expr {
    let l = multiplicative();
    while (isOp("+") || isOp("-")) { const t = peek(); p++; l = { k: "bin", op: t.v as "+", l, r: multiplicative(), pos: posOf(t) }; }
    return l;
  }
  function multiplicative(): Expr {
    let l = unary();
    while (isOp("*") || isOp("/") || isOp("%")) { const t = peek(); p++; l = { k: "bin", op: t.v as "*", l, r: unary(), pos: posOf(t) }; }
    return l;
  }
  function unary(): Expr {
    const t = peek();
    if (eatOp("-")) return { k: "un", op: "-", e: unary(), pos: posOf(t) };
    if (eatOp("+")) return unary();
    return primary();
  }
  function primary(): Expr {
    const t = peek();
    const pos = posOf(t);
    if (t.t === "num") { p++; const dot = t.v.indexOf("."); return dot < 0 ? { k: "lit", kind: "int", v: Number(t.v), pos } : { k: "lit", kind: "num", v: Number(t.v), scale: t.v.length - dot - 1, pos }; }
    if (t.t === "str") { p++; return { k: "lit", kind: "str", v: t.v, national: t.national, pos }; }
    if (t.t === "param") { p++; return { k: "param", name: t.v, pos }; }
    if (eatOp("(")) {
      if (isKw("SELECT")) fail("استعلام داخل استعلام غير مدعوم في هذا المحرّر التعليمي.");
      const e = expr();
      needOp(")", "قوس مفتوح لم يُغلق.");
      return e;
    }
    if (t.t === "id") {
      const w = up(t);
      if (w === "NULL") { p++; return { k: "lit", kind: "null", v: null, pos }; }
      if (w === "CASE") fail("CASE غير مدعوم في هذا المحرّر التعليمي.");
      if (w === "EXISTS") fail("EXISTS غير مدعوم في هذا المحرّر التعليمي.");
      if (w === "CAST" && isOp("(", 1)) {
        p += 2;
        const e = expr();
        needKw("AS", "CAST تُكتب: CAST(قيمة AS نوع).");
        const ty = type();
        needOp(")");
        return { k: "cast", e, type: ty, pos };
      }
      if (!t.quoted && isOp("(", 1)) {
        p += 2;
        const fn: Expr = { k: "fn", name: w, args: [], pos };
        if (eatOp("*")) { fn.star = true; needOp(")"); return fn; }
        if (eatOp(")")) return fn;
        if (eatKw("DISTINCT")) fn.distinct = true;
        fn.args.push(expr());
        while (eatOp(",")) fn.args.push(expr());
        needOp(")", "أغلق قوس الدالّة " + w + " بـ ).");
        return fn;
      }
      if (!t.quoted && RESERVED.has(w)) fail("الكلمة " + w + " ليست في مكانها الصحيح هنا.");
      p++;
      if (isOp(".") && peek(1).t === "id") { p++; const c = peek(); p++; return { k: "col", table: t.v, name: c.v, pos }; }
      return { k: "col", name: t.v, quoted: t.quoted, pos };
    }
    return fail("توقّعنا قيمة أو اسم عمود هنا، ووجدنا " + shown(t) + ".");
  }

  // ── statements ──
  function select(): Statement {
    const start = peek();
    p++;
    const distinct = eatKw("DISTINCT");
    let top: Expr | undefined;
    if (eatKw("TOP")) {
      top = eatOp("(") ? (() => { const e = expr(); needOp(")"); return e; })() : primary();
      if (isKw("PERCENT") || isKw("WITH")) fail("TOP … PERCENT و WITH TIES غير مدعومين في هذا المحرّر التعليمي.");
    }
    if (!distinct && isKw("DISTINCT")) fail("DISTINCT تُكتب قبل TOP: SELECT DISTINCT TOP 5 …");
    const items: SelectItem[] = [];
    do {
      const t = peek();
      if (isKw("FROM")) fail(items.length ? "فاصلة زائدة قبل FROM: احذف الفاصلة الأخيرة." : "بعد SELECT اكتب الأعمدة التي تريدها (أو * لكل الأعمدة) قبل FROM.");
      if (eatOp("*")) { items.push({ star: true, pos: posOf(t) }); continue; }
      if (t.t === "id" && isOp(".", 1) && isOp("*", 2)) { p += 3; items.push({ star: true, table: t.v, pos: posOf(t) }); continue; }
      const e = expr();
      let alias: string | undefined;
      if (eatKw("AS")) { const a = peek(); if (a.t === "str") { p++; alias = a.v; } else alias = name("اسم مستعار للعمود بعد AS"); }
      else if (peek().t === "id" && (peek().quoted || !RESERVED.has(up(peek())))) { alias = peek().v; p++; }
      else if (peek().t === "str") { alias = peek().v; p++; }
      items.push({ e, alias, pos: posOf(t) });
    } while (eatOp(","));
    const from: FromItem[] = [];
    if (eatKw("FROM")) {
      const one = (join?: FromItem["join"]): FromItem => {
        const t = peek();
        if (isOp("(")) fail("جدول مشتقّ (استعلام بين قوسين بعد FROM) غير مدعوم في هذا المحرّر التعليمي.");
        const table = tableName();
        let alias: string | undefined;
        if (isKw("LIMIT") && peek(1).t === "num") fail("LIMIT ليست من SQL Server. اكتب SELECT TOP " + peek(1).v + " … بدلًا منها.");
        if (eatKw("AS")) alias = name("اسم مختصر للجدول");
        else if (peek().t === "id" && (peek().quoted || !RESERVED.has(up(peek())))) { alias = peek().v; p++; }
        return { table, alias, join, pos: posOf(t) };
      };
      from.push(one());
      for (;;) {
        if (eatOp(",")) { from.push(one("cross")); continue; }
        const t = peek();
        let kind: FromItem["join"] | undefined;
        if (isKw("JOIN")) { p++; kind = "inner"; }
        else if (isKw("INNER") && isKw("JOIN", 1)) { p += 2; kind = "inner"; }
        else if (isKw("LEFT")) { p++; eatKw("OUTER"); needKw("JOIN", "بعد LEFT تأتي JOIN."); kind = "left"; }
        else if (isKw("CROSS") && isKw("JOIN", 1)) { p += 2; kind = "cross"; }
        else if (isKw("RIGHT") || isKw("FULL")) fail(up(t) + " JOIN غير مدعوم في هذا المحرّر التعليمي. استعمل INNER JOIN أو LEFT JOIN.");
        if (!kind) break;
        const item = one(kind);
        if (kind !== "cross") {
          if (!eatKw("ON")) fail("بعد JOIN واسم الجدول يأتي ON وشرط الربط، مثل: ON cheque.PersonID = Persons.PersonID.");
          item.on = expr();
        }
        from.push(item);
      }
    }
    const where = eatKw("WHERE") ? expr() : undefined;
    const groupBy: Expr[] = [];
    if (isKw("GROUP")) { p++; needKw("BY", "تُكتب GROUP BY."); do groupBy.push(expr()); while (eatOp(",")); }
    const having = eatKw("HAVING") ? expr() : undefined;
    const orderBy: { e: Expr; desc: boolean }[] = [];
    if (isKw("ORDER")) {
      p++;
      needKw("BY", "تُكتب ORDER BY.");
      do { const e = expr(); const desc = eatKw("DESC"); if (!desc) eatKw("ASC"); orderBy.push({ e, desc }); } while (eatOp(","));
    }
    if (isKw("WHERE")) fail("WHERE تأتي قبل GROUP BY و ORDER BY. الترتيب: SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY …");
    if (isKw("GROUP") || isKw("HAVING")) fail(up(peek()) + " تأتي قبل ORDER BY. الترتيب: SELECT … FROM … WHERE … GROUP BY … HAVING … ORDER BY …");
    if (isKw("UNION")) fail("UNION غير مدعوم في هذا المحرّر التعليمي.");
    if (isKw("LIMIT")) fail("LIMIT ليست من SQL Server. اكتب SELECT TOP 5 … بدلًا منها.");
    return { k: "select", distinct, top, items, from, where, groupBy, having, orderBy, pos: posOf(start), text: "" };
  }

  function insert(): Statement {
    const start = peek();
    p++;
    eatKw("INTO");
    const table = tableName();
    let columns: string[] | undefined;
    if (eatOp("(")) { columns = [name("اسم عمود")]; while (eatOp(",")) columns.push(name("اسم عمود")); needOp(")", "أغلق قائمة الأعمدة بـ )."); }
    if (isKw("SELECT")) fail("INSERT … SELECT غير مدعوم في هذا المحرّر التعليمي. استعمل VALUES.");
    needKw("VALUES", "INSERT تُكتب: INSERT INTO جدول (أعمدة) VALUES (قيم).");
    const rows: Expr[][] = [];
    do {
      needOp("(", "القيم تُكتب بين قوسين: VALUES (قيمة, قيمة, …).");
      const row = [expr()];
      while (eatOp(",")) row.push(expr());
      needOp(")", "أغلق قائمة القيم بـ ).");
      rows.push(row);
    } while (eatOp(","));
    return { k: "insert", table, columns, rows, pos: posOf(start), text: "" };
  }

  function update(): Statement {
    const start = peek();
    p++;
    const table = tableName();
    needKw("SET", "UPDATE تُكتب: UPDATE جدول SET عمود = قيمة WHERE شرط.");
    const sets: { column: string; e: Expr; pos: Pos }[] = [];
    do {
      const t = peek();
      let column = name("اسم عمود");
      if (eatOp(".")) column = name("اسم عمود");
      needOp("=", "بعد اسم العمود في SET يأتي = ثم القيمة الجديدة.");
      sets.push({ column, e: expr(), pos: posOf(t) });
    } while (eatOp(","));
    if (isKw("FROM")) fail("UPDATE … FROM غير مدعوم في هذا المحرّر التعليمي.");
    const where = eatKw("WHERE") ? expr() : undefined;
    return { k: "update", table, sets, where, pos: posOf(start), text: "" };
  }

  function del(): Statement {
    const start = peek();
    p++;
    if (isOp("*")) fail("DELETE لا تأخذ *: هي تحذف صفوفًا كاملة. اكتب DELETE FROM جدول WHERE شرط.");
    eatKw("FROM");
    const table = tableName();
    const where = eatKw("WHERE") ? expr() : undefined;
    return { k: "delete", table, where, pos: posOf(start), text: "" };
  }

  function constraintName(): string | undefined { return eatKw("CONSTRAINT") ? name("اسم القيد") : undefined; }
  function nameList(): string[] { needOp("("); const out = [name("اسم عمود")]; while (eatOp(",")) out.push(name("اسم عمود")); needOp(")"); return out; }

  function create(): Statement {
    const start = peek();
    p++;
    if (!isKw("TABLE")) fail("CREATE " + (up(peek()) || peek().v) + " غير مدعوم في هذا المحرّر التعليمي. المدعوم: CREATE TABLE.");
    p++;
    const table = tableName();
    needOp("(", "بعد اسم الجدول يأتي ( ثم الأعمدة.");
    const columns: ColumnDef[] = [];
    const constraints: TableConstraint[] = [];
    do {
      const t = peek();
      if (isOp(")")) fail("فاصلة زائدة قبل القوس الأخير: احذف الفاصلة بعد آخر عمود.");
      if (isKw("CONSTRAINT") || isKw("PRIMARY") || isKw("FOREIGN") || isKw("UNIQUE") || isKw("CHECK")) {
        const cname = constraintName();
        if (isKw("PRIMARY")) { p++; needKw("KEY", "تُكتب PRIMARY KEY."); constraints.push({ kind: "primaryKey", columns: nameList(), name: cname, pos: posOf(t) }); }
        else if (eatKw("UNIQUE")) constraints.push({ kind: "unique", columns: nameList(), name: cname, pos: posOf(t) });
        else if (isKw("FOREIGN")) {
          p++;
          needKw("KEY", "تُكتب FOREIGN KEY.");
          const cols = nameList();
          needKw("REFERENCES", "بعد FOREIGN KEY (عمود) تأتي REFERENCES جدول(عمود).");
          const ref = tableName();
          constraints.push({ kind: "foreignKey", columns: cols, table: ref, refColumns: isOp("(") ? nameList() : [], name: cname, pos: posOf(t) });
          skipActions();
        } else if (eatKw("CHECK")) { needOp("("); const e = expr(); needOp(")"); constraints.push({ kind: "check", e, name: cname, pos: posOf(t) }); }
        else fail("بعد CONSTRAINT واسمه يأتي PRIMARY KEY أو FOREIGN KEY أو UNIQUE أو CHECK.");
        continue;
      }
      const col: ColumnDef = { name: name("اسم عمود"), type: { base: "int" }, pos: posOf(t) };
      col.type = type();
      for (;;) {
        const cname = constraintName();
        if (isKw("NOT") && isKw("NULL", 1)) { p += 2; col.notNull = true; }
        else if (eatKw("NULL")) col.nullable = true;
        else if (isKw("PRIMARY")) { p++; needKw("KEY", "تُكتب PRIMARY KEY."); col.primaryKey = true; }
        else if (eatKw("UNIQUE")) col.unique = true;
        else if (eatKw("IDENTITY")) {
          col.identity = { seed: 1, step: 1 };
          if (eatOp("(")) {
            const a = peek(); if (a.t !== "num") fail("IDENTITY تُكتب IDENTITY(1,1): رقم البداية ثم مقدار الزيادة."); p++;
            needOp(",", "IDENTITY تُكتب IDENTITY(1,1).");
            const b = peek(); if (b.t !== "num") fail("IDENTITY تُكتب IDENTITY(1,1)."); p++;
            needOp(")");
            col.identity = { seed: Number(a.v), step: Number(b.v) };
          }
        } else if (eatKw("DEFAULT")) col.default = eatOp("(") ? (() => { const e = expr(); needOp(")"); return e; })() : unary();
        else if (eatKw("CHECK")) { needOp("(", "CHECK تُكتب: CHECK (شرط)."); col.check = expr(); needOp(")"); }
        else if (isKw("FOREIGN") || isKw("REFERENCES")) {
          if (eatKw("FOREIGN")) needKw("KEY", "تُكتب FOREIGN KEY.");
          needKw("REFERENCES", "بعد FOREIGN KEY تأتي REFERENCES جدول(عمود).");
          const ref = tableName();
          const refCols = isOp("(") ? nameList() : [];
          col.references = { table: ref, column: refCols[0], name: cname };
          skipActions();
        } else if (cname) fail("بعد CONSTRAINT واسمه يأتي نوع القيد.");
        else break;
      }
      columns.push(col);
    } while (eatOp(","));
    needOp(")", "هل نسيت فاصلة بين عمودين، أو القوس الأخير ) ؟");
    return { k: "create", table, columns, constraints, pos: posOf(start), text: "" };
  }
  function skipActions() {
    while (isKw("ON") && (isKw("DELETE", 1) || isKw("UPDATE", 1))) fail("ON " + up(peek(1)) + " … (مثل CASCADE) غير مدعوم في هذا المحرّر التعليمي.");
  }

  function statement(): Statement {
    const t = peek();
    const w = up(t);
    if (t.t !== "id" || !w) fail("كل أمر يبدأ بكلمة مثل SELECT أو INSERT أو UPDATE أو DELETE أو CREATE. وجدنا " + shown(t) + ".");
    if (w === "SELECT") return select();
    if (w === "INSERT") return insert();
    if (w === "UPDATE") return update();
    if (w === "DELETE") return del();
    if (w === "CREATE") return create();
    if (w === "DROP") {
      p++;
      if (!eatKw("TABLE")) fail("DROP " + (up(peek()) || peek().v) + " غير مدعوم في هذا المحرّر التعليمي. المدعوم: DROP TABLE.");
      return { k: "drop", table: tableName(), pos: posOf(t), text: "" };
    }
    if (w === "DECLARE") {
      p++;
      const vars: { name: string; type: ColType; init?: Expr }[] = [];
      do {
        const v = peek();
        if (v.t !== "param") fail("بعد DECLARE يأتي اسم المتغيّر ويبدأ بـ @، مثل: DECLARE @Id INT = 3.");
        p++;
        eatKw("AS");
        const ty = type();
        vars.push({ name: v.v, type: ty, init: eatOp("=") ? expr() : undefined });
      } while (eatOp(","));
      return { k: "declare", vars, pos: posOf(t), text: "" };
    }
    if (w === "SET") {
      p++;
      const v = peek();
      if (v.t !== "param") fail("SET هنا لتغيير قيمة متغيّر: SET @Id = 5. (لتعديل جدول استعمل UPDATE … SET.)");
      p++;
      needOp("=", "SET تُكتب: SET @متغيّر = قيمة.");
      return { k: "set", name: v.v, e: expr(), pos: posOf(t), text: "" };
    }
    if (w === "PRINT") { p++; return { k: "print", e: expr(), pos: posOf(t), text: "" }; }
    if (w === "USE") { p++; return { k: "use", name: name("اسم قاعدة البيانات"), pos: posOf(t), text: "" }; }
    if (UNSUPPORTED_START[w]) fail("الأمر " + UNSUPPORTED_START[w] + " غير مدعوم في هذا المحرّر التعليمي.");
    if (w === "FROM" || w === "WHERE" || w === "ORDER" || w === "GROUP" || w === "VALUES" || w === "AND" || w === "OR") fail("الأمر لا يبدأ بـ " + w + ". هل نسيت SELECT في البداية، أو وضعت ; قبل نهاية الأمر؟");
    return fail("«" + t.v + "» ليس أمرًا معروفًا. الأوامر: SELECT, INSERT, UPDATE, DELETE, CREATE TABLE, DROP TABLE, DECLARE, SET, PRINT.");
  }

  const out: Statement[] = [];
  for (;;) {
    while (eatOp(";") || eatKw("GO")) { /* separators */ }
    if (peek().t === "eof") break;
    const first = peek();
    const st = statement();
    const next = peek();
    if (!(next.t === "eof" || isOp(";") || isKw("GO") || (next.t === "id" && !next.quoted && ["SELECT", "INSERT", "UPDATE", "DELETE", "CREATE", "DROP", "DECLARE", "SET", "PRINT", "USE"].includes(up(next))))) {
      fail("لم نفهم " + shown(next) + " هنا. " + (st.k === "select" ? "هل نسيت فاصلة بين عمودين، أو كلمة مثل FROM / WHERE / AND ؟" : "راجع كتابة الأمر."));
    }
    st.text = sql.slice(first.at, next.at).trim().replace(/;$/, "");
    out.push(st);
  }
  return out;
}

/** Visits every expression of a statement (for «uses …» checks and for binding). */
export function walkExpr(e: Expr | undefined, visit: (e: Expr) => void): void {
  if (!e) return;
  visit(e);
  switch (e.k) {
    case "un": walkExpr(e.e, visit); break;
    case "bin": walkExpr(e.l, visit); walkExpr(e.r, visit); break;
    case "between": walkExpr(e.e, visit); walkExpr(e.lo, visit); walkExpr(e.hi, visit); break;
    case "in": walkExpr(e.e, visit); e.list.forEach(x => walkExpr(x, visit)); break;
    case "like": walkExpr(e.e, visit); walkExpr(e.pattern, visit); break;
    case "isnull": walkExpr(e.e, visit); break;
    case "fn": e.args.forEach(x => walkExpr(x, visit)); break;
    case "cast": walkExpr(e.e, visit); break;
    default: break;
  }
}
export function statementExprs(st: Statement): Expr[] {
  switch (st.k) {
    case "select": return [...st.items.flatMap(i => (i.star ? [] : [i.e])), ...st.from.flatMap(f => (f.on ? [f.on] : [])), ...(st.where ? [st.where] : []), ...st.groupBy, ...(st.having ? [st.having] : []), ...st.orderBy.map(o => o.e), ...(st.top ? [st.top] : [])];
    case "insert": return st.rows.flat();
    case "update": return [...st.sets.map(s => s.e), ...(st.where ? [st.where] : [])];
    case "delete": return st.where ? [st.where] : [];
    case "declare": return st.vars.flatMap(v => (v.init ? [v.init] : []));
    case "set": case "print": return [st.e];
    default: return [];
  }
}
