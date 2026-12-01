// WL (docs/enterprise-883589-web-languages-plan.md §7) — the TEACHING SQL engine, part 2: statements → results.
//
// An in-memory database that behaves like SQL Server for the subset the course teaches: strict column types, NULL with three-valued
// logic, text compared without regard to letter case, integer division, IDENTITY, PRIMARY KEY / UNIQUE / NOT NULL / CHECK /
// FOREIGN KEY enforced. It is a teaching tool, not a database server: small limits, clear Arabic messages, and everything it does
// not know is refused. Pure: no DOM, no network, no storage, no eval; the only thing it ever touches is the Database it is given.
import { AGGREGATES, parseScript, SqlError, statementExprs, walkExpr, type ColType, type ColumnDef, type Expr, type Pos, type Statement } from "./parser";

export { SqlError } from "./parser";

export type Raw = null | number | string;
export type Kind = "int" | "num" | "str" | "date" | "datetime" | "bit";
type V = { v: Raw; k: Kind; s?: number };

export type Column = { name: string; type: ColType; kind: Kind; notNull: boolean; identity?: { seed: number; step: number }; default?: Expr };
export type ForeignKey = { cols: number[]; table: string; refCols: string[]; name: string };
export type Table = {
  name: string; columns: Column[]; rows: Raw[][]; primaryKey: number[];
  uniques: { cols: number[]; name: string }[]; checks: { e: Expr; name: string }[]; foreignKeys: ForeignKey[]; nextIdentity: number;
};
export type Database = { tables: Map<string, Table> };

export type StatementResult =
  | { kind: "rows"; text: string; columns: string[]; numeric: boolean[]; rows: string[][]; raw: Raw[][] }
  | { kind: "changed"; text: string; verb: "insert" | "update" | "delete"; table: string; count: number; warning?: string }
  | { kind: "done"; text: string; message: string }
  | { kind: "print"; text: string; message: string };
export type RunError = { message: string; line: number; column: number; statement: number };
export type RunResult = { results: StatementResult[]; error?: RunError; warnings: string[] };
export type RunOptions = { /** «now» for GETDATE(), as YYYY-MM-DD HH:MM:SS (tests pass a fixed one). */ now?: string; maxStatements?: number };

export const LIMITS = { statements: 400, tableRows: 5000, tables: 20, outputRows: 2000, joinSteps: 400000, columns: 30 };

export function createDatabase(): Database { return { tables: new Map() }; }
export function cloneDatabase(db: Database): Database {
  const tables = new Map<string, Table>();
  for (const [k, t] of db.tables) tables.set(k, { ...t, rows: t.rows.map(r => r.slice()) });
  return { tables };
}

// ── small helpers ────────────────────────────────────────────────────────────────────────────────────────────────────
const lc = (s: string) => s.toLowerCase();
const fail = (msg: string, pos?: Pos): never => { throw new SqlError(msg, pos?.line ?? 0, pos?.column ?? 0); };
const NULLV: V = { v: null, k: "int" };

function kindOf(t: ColType): Kind {
  switch (t.base) {
    case "int": case "bigint": case "smallint": case "tinyint": return "int";
    case "decimal": case "money": case "float": return "num";
    case "date": return "date";
    case "datetime": return "datetime";
    case "bit": return "bit";
    default: return "str";
  }
}
export function typeText(t: ColType): string {
  const b = t.base.toUpperCase();
  if (t.base === "decimal") return b + "(" + t.precision + "," + t.scale + ")";
  if (t.base === "nvarchar" || t.base === "varchar" || t.base === "nchar" || t.base === "char") return b + "(" + (t.length ?? 1) + ")";
  return b;
}
const scaleOf = (t: ColType): number | undefined => (t.base === "decimal" || t.base === "money" ? t.scale : undefined);

function near(name: string, options: string[]): string {
  const a = lc(name);
  let best = "", bestD = 3;
  for (const o of options) {
    const b = lc(o);
    if (Math.abs(a.length - b.length) > 2) continue;
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0];
      row[0] = i;
      for (let j = 1; j <= b.length; j++) {
        const cur = row[j];
        row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
        prev = cur;
      }
    }
    if (row[b.length] < bestD) { bestD = row[b.length]; best = o; }
  }
  return best ? " هل قصدت «" + best + "»؟" : "";
}

function daysIn(y: number, m: number): number { return [31, (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
/** 'YYYY-MM-DD' (also / and no separator), with an optional time → { date, time } or null. */
export function parseDate(text: string): { date: string; time: string } | null {
  const m = /^\s*(\d{4})([-/]?)(\d{2})\2(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?\s*$/.exec(text);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[3]), d = Number(m[4]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo) || y < 1753) return null;
  const h = Number(m[5] ?? 0), mi = Number(m[6] ?? 0), s = Number(m[7] ?? 0);
  if (h > 23 || mi > 59 || s > 59) return null;
  const p2 = (n: number) => String(n).padStart(2, "0");
  return { date: m[1] + "-" + m[3] + "-" + m[4], time: p2(h) + ":" + p2(mi) + ":" + p2(s) };
}
const DATE_HINT = " اكتب التاريخ بالشكل 'YYYY-MM-DD'، مثل '2025-03-15'.";

const isNumKind = (k: Kind) => k === "int" || k === "num" || k === "bit";
const round = (n: number, s: number) => { const f = Math.pow(10, s); return Math.round((n + Math.sign(n) * 1e-12) * f) / f; };

/** The text a value is shown with (as a query window shows it). */
export function showValue(v: V): string {
  if (v.v === null) return "NULL";
  if (v.k === "num" && typeof v.v === "number") return v.s !== undefined ? v.v.toFixed(v.s) : String(Number(v.v.toPrecision(15)));
  return String(v.v);
}

function toNumber(v: V, what: string, pos?: Pos): number {
  if (typeof v.v === "number") return v.v;
  if (v.k === "str" && typeof v.v === "string" && /^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(v.v)) return Number(v.v);
  if (v.k === "date" || v.k === "datetime") return fail("لا يمكن استعمال تاريخ كعدد (" + what + ").", pos);
  return fail("تعذّر تحويل النص '" + v.v + "' إلى عدد (" + what + "). تأكّد أنك تقارن أو تجمع قيمًا من النوع نفسه.", pos);
}

/** null when either side is NULL; otherwise <0, 0, >0. Text: no letter case, trailing blanks ignored (SQL Server's default). */
function compare(a: V, b: V, pos?: Pos): number | null {
  if (a.v === null || b.v === null) return null;
  const dateLike = (k: Kind) => k === "date" || k === "datetime";
  if (dateLike(a.k) || dateLike(b.k)) {
    const norm = (x: V): string => {
      if (dateLike(x.k)) return String(x.v).length === 10 ? x.v + " 00:00:00" : String(x.v);
      if (x.k !== "str") return fail("لا يمكن مقارنة تاريخ بعدد.", pos);
      const d = parseDate(String(x.v));
      if (!d) return fail("'" + x.v + "' ليس تاريخًا صحيحًا." + DATE_HINT, pos);
      return d.date + " " + d.time;
    };
    const x = norm(a), y = norm(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (isNumKind(a.k) || isNumKind(b.k)) {
    const x = toNumber(a, "مقارنة", pos), y = toNumber(b, "مقارنة", pos);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const x = lc(String(a.v)).replace(/ +$/, ""), y = lc(String(b.v)).replace(/ +$/, "");
  return x < y ? -1 : x > y ? 1 : 0;
}
const keyPart = (v: Raw, k: Kind): string => (v === null ? "\u0000" : k === "str" ? "s" + lc(String(v)).replace(/ +$/, "") : typeof v === "number" ? "n" + v : "d" + v);

/** Converts a value to a column's type the way an INSERT / UPDATE / DECLARE does; refuses what SQL Server refuses. */
function coerce(v: V, type: ColType, where: string, pos?: Pos): Raw {
  if (v.v === null) return null;
  const kind = kindOf(type), T = typeText(type);
  if (kind === "int") {
    let n: number;
    if (typeof v.v === "number") n = Math.trunc(v.v);
    else if (v.k === "str" && /^\s*[-+]?\d+\s*$/.test(String(v.v))) n = Number(v.v);
    else return fail("تعذّر تحويل " + (v.k === "str" ? "النص '" + v.v + "'" : "القيمة " + v.v) + " إلى عدد صحيح: " + where + " من النوع " + T + ".", pos);
    const [lo, hi] = type.base === "tinyint" ? [0, 255] : type.base === "smallint" ? [-32768, 32767] : type.base === "int" ? [-2147483648, 2147483647] : [-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
    if (n < lo || n > hi) fail("العدد " + n + " خارج مجال النوع " + T + " (" + where + ").", pos);
    return n;
  }
  if (kind === "num") {
    const n = toNumber(v, where + " من النوع " + T, pos);
    if (type.base === "float") return n;
    const s = type.scale ?? 0, p = type.precision ?? 18;
    const r = round(n, s);
    if (Math.abs(r) >= Math.pow(10, p - s)) fail("العدد " + n + " أكبر من أن يدخل في " + T + " (" + where + "): قبل الفاصلة " + (p - s) + " خانات على الأكثر.", pos);
    return r;
  }
  if (kind === "bit") {
    if (typeof v.v === "number") return v.v !== 0 ? 1 : 0;
    const t = lc(String(v.v)).trim();
    if (t === "true" || t === "1") return 1;
    if (t === "false" || t === "0") return 0;
    return fail("النوع BIT يقبل 1 أو 0 فقط (" + where + ")، لا '" + v.v + "'.", pos);
  }
  if (kind === "date" || kind === "datetime") {
    if (v.k === "date" || v.k === "datetime") { const s = String(v.v); return kind === "date" ? s.slice(0, 10) : s.length === 10 ? s + " 00:00:00" : s; }
    if (v.k !== "str") return fail("لا يمكن وضع العدد " + v.v + " في " + where + " من النوع " + T + "." + DATE_HINT, pos);
    const d = parseDate(String(v.v));
    if (!d) return fail("'" + v.v + "' ليس تاريخًا صحيحًا (" + where + " من النوع " + T + ")." + DATE_HINT, pos);
    return kind === "date" ? d.date : d.date + " " + d.time;
  }
  const text = showValue(v);
  const max = type.length ?? 1;
  if ([...text].length > max) fail("النص '" + (text.length > 30 ? text.slice(0, 30) + "…" : text) + "' عدد حروفه أكثر من " + max + " (" + where + " من النوع " + T + "): SQL Server يرفضه لأن النص سيُقطع.", pos);
  return text;
}

// ── evaluation ───────────────────────────────────────────────────────────────────────────────────────────────────────
type Source = { alias: string; shown: string; hasAlias: boolean; table: Table };
type Row = (Raw[] | null)[];
type Ctx = { sources: Source[]; row: Row; group?: Row[]; inAggregate?: boolean; noAggregates?: string; params: Map<string, { type: ColType; v: V }>; now: string; steps: { n: number } };

function bind(e: Expr | undefined, sources: Source[]): void {
  walkExpr(e, x => {
    if (x.k !== "col" || x.si !== undefined) return;
    const columnsOf = (s: Source) => s.table.columns.map(c => c.name);
    if (x.table) {
      const si = sources.findIndex(s => s.alias === lc(x.table!));
      if (si < 0) {
        const renamed = sources.find(s => s.hasAlias && lc(s.table.name) === lc(x.table!));
        if (renamed) fail("أعطيت الجدول " + renamed.table.name + " الاسم المختصر «" + renamed.shown + "»، فاكتب " + renamed.shown + "." + x.name + " لا " + x.table + "." + x.name + ".", x.pos);
        fail("«" + x.table + "» ليس جدولًا في هذا الاستعلام (في " + x.table + "." + x.name + ")." + near(x.table, sources.map(s => s.shown)), x.pos);
      }
      const ci = sources[si].table.columns.findIndex(c => lc(c.name) === lc(x.name));
      if (ci < 0) fail("العمود «" + x.name + "» غير موجود في الجدول " + sources[si].table.name + "." + near(x.name, columnsOf(sources[si])), x.pos);
      x.si = si; x.ci = ci;
      return;
    }
    const hits: [number, number][] = [];
    sources.forEach((s, si) => { const ci = s.table.columns.findIndex(c => lc(c.name) === lc(x.name)); if (ci >= 0) hits.push([si, ci]); });
    if (hits.length > 1) fail("اسم العمود «" + x.name + "» غامض: موجود في " + hits.map(([si]) => sources[si].shown).join(" و ") + ". اكتب اسم الجدول قبله، مثل " + sources[hits[0][0]].shown + "." + x.name + ".", x.pos);
    if (!hits.length) {
      if (x.quoted) fail("«" + x.name + "» ليس اسم عمود. إن قصدت نصًّا فاكتبه بين علامتَي اقتباس مفردتين: '" + x.name + "'.", x.pos);
      if (!sources.length) fail("«" + x.name + "» اسم عمود، لكن الاستعلام بلا FROM. من أي جدول تريده؟ (إن قصدت نصًّا فاكتبه بين علامتَي اقتباس مفردتين: '" + x.name + "'.)", x.pos);
      fail("العمود «" + x.name + "» غير موجود في " + (sources.length === 1 ? "الجدول " + sources[0].table.name : "جداول هذا الاستعلام") + "." + near(x.name, sources.flatMap(columnsOf))
        + (near(x.name, sources.flatMap(columnsOf)) ? "" : " إن قصدت نصًّا فاكتبه بين علامتَي اقتباس مفردتين: '" + x.name + "'."), x.pos);
    }
    [x.si, x.ci] = hits[0];
  });
}

function likeRegex(pattern: string): RegExp {
  let re = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "%") re += "[\\s\\S]*";
    else if (c === "_") re += "[\\s\\S]";
    else if (c === "[") {
      const end = pattern.indexOf("]", i + 1);
      if (end < 0) { re += "\\["; continue; }
      let body = pattern.slice(i + 1, end).replace(/[\\\]]/g, "\\$&");
      if (body.startsWith("^")) body = "^" + body.slice(1).replace(/\^/g, "\\^");
      re += "[" + body + "]";
      i = end;
    } else re += c.replace(/[.*+?^${}()|\\\]]/g, "\\$&");
  }
  return new RegExp("^" + re + "$", "i");
}

function evalV(e: Expr, c: Ctx): V {
  switch (e.k) {
    case "lit": return e.kind === "null" ? NULLV : { v: e.v, k: e.kind, s: e.scale };
    case "col": {
      const col = c.sources[e.si!].table.columns[e.ci!];
      const row = c.row[e.si!];
      return { v: row ? row[e.ci!] : null, k: col.kind, s: scaleOf(col.type) };
    }
    case "param": {
      const p = c.params.get(lc(e.name));
      if (!p) return fail("المتغيّر " + e.name + " غير معرّف. عرّفه أولًا: DECLARE " + e.name + " INT = 1.", e.pos);
      return p.v;
    }
    case "un": {
      if (e.op === "NOT") return fail("شرط (NOT …) لا يُعرض كقيمة. الشروط تُكتب بعد WHERE أو ON أو HAVING.", e.pos);
      const v = evalV(e.e, c);
      if (v.v === null) return v;
      return { v: -toNumber(v, "إشارة السالب", e.pos), k: v.k === "int" || v.k === "bit" ? "int" : "num", s: v.s };
    }
    case "bin": {
      if (e.op === "AND" || e.op === "OR" || ["=", "<>", "<", ">", "<=", ">="].includes(e.op)) return fail("شرط (" + e.op + ") لا يُعرض كقيمة في SQL Server. الشروط تُكتب بعد WHERE أو ON أو HAVING.", e.pos);
      const l = evalV(e.l, c), r = evalV(e.r, c);
      if (e.op === "+" && l.k === "str" && r.k === "str") return l.v === null || r.v === null ? { v: null, k: "str" } : { v: String(l.v) + String(r.v), k: "str" };
      if (l.k === "date" || l.k === "datetime" || r.k === "date" || r.k === "datetime") return fail("الحساب على التواريخ (" + e.op + ") غير مدعوم في هذا المحرّر التعليمي.", e.pos);
      if (e.op === "+" && (l.k === "str" || r.k === "str") && l.v !== null && r.v !== null) {
        const s = l.k === "str" ? l : r;
        if (!/^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(String(s.v))) fail("لا يمكن جمع نص مع عدد ('" + s.v + "' + عدد). لدمجهما حوّل العدد إلى نص: CAST(العدد AS NVARCHAR(20)).", e.pos);
      }
      const int = (l.k === "int" || l.k === "bit") && (r.k === "int" || r.k === "bit");
      if (l.v === null || r.v === null) return { v: null, k: int ? "int" : "num" };
      const a = toNumber(l, "عملية " + e.op, e.pos), b = toNumber(r, "عملية " + e.op, e.pos);
      if ((e.op === "/" || e.op === "%") && b === 0) fail("لا يمكن القسمة على صفر: تأكّد أن المقسوم عليه ليس 0.", e.pos);
      const n = e.op === "+" ? a + b : e.op === "-" ? a - b : e.op === "*" ? a * b : e.op === "/" ? a / b : a % b;
      if (int) return { v: Math.trunc(n), k: "int" };
      const ls = l.k === "num" ? l.s : 0, rs = r.k === "num" ? r.s : 0;
      if (ls === undefined || rs === undefined) return { v: n, k: "num" };
      const s = e.op === "*" ? Math.min(6, ls + rs) : e.op === "/" ? 6 : Math.max(ls, rs);
      return { v: round(n, s), k: "num", s };
    }
    case "cast": {
      const v = evalV(e.e, c);
      return { v: coerce(v, e.type.base.endsWith("char") && e.type.length === undefined ? { ...e.type, length: 30 } : e.type, "CAST", e.pos), k: kindOf(e.type), s: scaleOf(e.type) };
    }
    case "fn": return evalFn(e, c);
    default: return fail("شرط لا يُعرض كقيمة. الشروط (LIKE, IN, BETWEEN, IS NULL) تُكتب بعد WHERE أو ON أو HAVING.", e.pos);
  }
}

function evalFn(e: Extract<Expr, { k: "fn" }>, c: Ctx): V {
  const arity = (n: number, form: string) => { if (e.args.length !== n || e.star) fail("الدالّة " + e.name + " تُكتب: " + form + ".", e.pos); };
  if (AGGREGATES.has(e.name)) {
    if (c.inAggregate) fail("لا توضع دالّة تجميع داخل دالّة تجميع أخرى (" + e.name + ").", e.pos);
    if (c.noAggregates) fail("دالّة التجميع " + e.name + " لا تُكتب في " + c.noAggregates + "." + (c.noAggregates === "WHERE" ? " شرط على نتيجة التجميع يُكتب في HAVING بعد GROUP BY." : ""), e.pos);
    if (!c.group) fail("دالّة التجميع " + e.name + " ليست في مكانها هنا.", e.pos);
    const rows = c.group!;
    if (e.star) {
      if (e.name !== "COUNT") fail("* تُكتب مع COUNT فقط: COUNT(*). الدالّة " + e.name + " تحتاج اسم عمود.", e.pos);
      return { v: rows.length, k: "int" };
    }
    if (e.args.length !== 1) fail("الدالّة " + e.name + " تأخذ عمودًا واحدًا، مثل " + e.name + "(chequeAmount).", e.pos);
    let vals = rows.map(row => evalV(e.args[0], { ...c, row, group: undefined, inAggregate: true })).filter(v => v.v !== null);
    if (e.distinct) { const seen = new Set<string>(); vals = vals.filter(v => { const k = keyPart(v.v, v.k); if (seen.has(k)) return false; seen.add(k); return true; }); }
    if (e.name === "COUNT") return { v: vals.length, k: "int" };
    if (e.name === "MIN" || e.name === "MAX") {
      if (!vals.length) return NULLV;
      return vals.reduce((best, v) => { const d = compare(v, best, e.pos)!; return (e.name === "MIN" ? d < 0 : d > 0) ? v : best; });
    }
    for (const v of vals) if (!isNumKind(v.k)) fail("الدالّة " + e.name + " تعمل على الأعداد فقط، والعمود هنا " + (v.k === "str" ? "نصّ" : "تاريخ") + ".", e.pos);
    if (!vals.length) return NULLV;
    const sum = vals.reduce((a, v) => a + (v.v as number), 0);
    const int = vals.every(v => v.k === "int" || v.k === "bit");
    const s = vals.find(v => v.k === "num")?.s;
    if (e.name === "SUM") return int ? { v: sum, k: "int" } : { v: s !== undefined ? round(sum, s) : sum, k: "num", s };
    return int ? { v: Math.trunc(sum / vals.length), k: "int" } : { v: round(sum / vals.length, 6), k: "num", s: s !== undefined ? 6 : undefined };
  }
  const arg = (i: number) => evalV(e.args[i], c);
  const str = (v: V) => (v.v === null ? null : showValue(v));
  switch (e.name) {
    case "LEN": { arity(1, "LEN(نص)"); const s = str(arg(0)); return { v: s === null ? null : [...s.replace(/ +$/, "")].length, k: "int" }; }
    case "UPPER": case "LOWER": { arity(1, e.name + "(نص)"); const s = str(arg(0)); return { v: s === null ? null : e.name === "UPPER" ? s.toUpperCase() : s.toLowerCase(), k: "str" }; }
    case "LTRIM": case "RTRIM": case "TRIM": { arity(1, e.name + "(نص)"); const s = str(arg(0)); return { v: s === null ? null : e.name === "LTRIM" ? s.replace(/^ +/, "") : e.name === "RTRIM" ? s.replace(/ +$/, "") : s.trim(), k: "str" }; }
    case "GETDATE": arity(0, "GETDATE()"); return { v: c.now, k: "datetime" };
    case "YEAR": case "MONTH": case "DAY": {
      arity(1, e.name + "(تاريخ)");
      const v = arg(0);
      if (v.v === null) return NULLV;
      const d = v.k === "date" || v.k === "datetime" ? String(v.v) : v.k === "str" ? (parseDate(String(v.v))?.date ?? fail("'" + v.v + "' ليس تاريخًا صحيحًا." + DATE_HINT, e.pos)) : fail("الدالّة " + e.name + " تأخذ تاريخًا.", e.pos);
      return { v: Number(e.name === "YEAR" ? d.slice(0, 4) : e.name === "MONTH" ? d.slice(5, 7) : d.slice(8, 10)), k: "int" };
    }
    case "ABS": { arity(1, "ABS(عدد)"); const v = arg(0); return v.v === null ? v : { ...v, v: Math.abs(toNumber(v, "ABS", e.pos)) }; }
    case "ROUND": {
      arity(2, "ROUND(عدد, عدد الخانات)");
      const v = arg(0), d = arg(1);
      if (v.v === null || d.v === null) return NULLV;
      return { v: round(toNumber(v, "ROUND", e.pos), toNumber(d, "ROUND", e.pos)), k: v.k === "int" ? "int" : "num", s: v.s };
    }
    case "ISNULL": { arity(2, "ISNULL(قيمة, بديل)"); const v = arg(0); return v.v === null ? arg(1) : v; }
    default: return fail("الدالّة " + e.name + " غير مدعومة في هذا المحرّر التعليمي. المدعوم: COUNT, SUM, AVG, MIN, MAX, LEN, UPPER, LOWER, YEAR, MONTH, DAY, GETDATE, ROUND, ABS, ISNULL.", e.pos);
  }
}

/** A condition: true, false, or null (unknown — a NULL took part). */
function truth(e: Expr, c: Ctx): boolean | null {
  switch (e.k) {
    case "un":
      if (e.op === "NOT") { const t = truth(e.e, c); return t === null ? null : !t; }
      break;
    case "bin": {
      if (e.op === "AND") { const l = truth(e.l, c); if (l === false) return false; const r = truth(e.r, c); return r === false ? false : l === null || r === null ? null : true; }
      if (e.op === "OR") { const l = truth(e.l, c); if (l === true) return true; const r = truth(e.r, c); return r === true ? true : l === null || r === null ? null : false; }
      if (["=", "<>", "<", ">", "<=", ">="].includes(e.op)) {
        const d = compare(evalV(e.l, c), evalV(e.r, c), e.pos);
        if (d === null) return null;
        return e.op === "=" ? d === 0 : e.op === "<>" ? d !== 0 : e.op === "<" ? d < 0 : e.op === ">" ? d > 0 : e.op === "<=" ? d <= 0 : d >= 0;
      }
      break;
    }
    case "between": {
      const v = evalV(e.e, c), lo = compare(v, evalV(e.lo, c), e.pos), hi = compare(v, evalV(e.hi, c), e.pos);
      const t = lo === null || hi === null ? (lo !== null && lo < 0) || (hi !== null && hi > 0) ? false : null : lo >= 0 && hi <= 0;
      return t === null ? null : e.not ? !t : t;
    }
    case "in": {
      const v = evalV(e.e, c);
      let unknown = false;
      for (const item of e.list) { const d = compare(v, evalV(item, c), e.pos); if (d === null) unknown = true; else if (d === 0) return !e.not; }
      return unknown ? null : e.not;
    }
    case "like": {
      const v = evalV(e.e, c), p = evalV(e.pattern, c);
      if (v.v === null || p.v === null) return null;
      const t = likeRegex(String(p.v)).test(showValue(v));
      return e.not ? !t : t;
    }
    case "isnull": { const isNull = evalV(e.e, c).v === null; return e.not ? !isNull : isNull; }
    default: break;
  }
  const what = e.k === "col" ? "«" + e.name + "»" : "هذه القيمة";
  return fail(what + " ليست شرطًا. الشرط مقارنة، مثل " + (e.k === "col" ? e.name + " = 1" : "العمود = قيمة") + ".", e.pos);
}

/** A canonical text of a bound expression (two GROUP BY / SELECT expressions are «the same» when these are equal). */
function sig(e: Expr): string {
  switch (e.k) {
    case "lit": return "L" + e.kind + ":" + e.v;
    case "col": return "C" + e.si + "." + e.ci;
    case "param": return "P" + lc(e.name);
    case "un": return e.op + "(" + sig(e.e) + ")";
    case "bin": return "(" + sig(e.l) + e.op + sig(e.r) + ")";
    case "between": return "B(" + sig(e.e) + "," + sig(e.lo) + "," + sig(e.hi) + "," + e.not + ")";
    case "in": return "I(" + sig(e.e) + ":" + e.list.map(sig).join(",") + "," + e.not + ")";
    case "like": return "K(" + sig(e.e) + "," + sig(e.pattern) + "," + e.not + ")";
    case "isnull": return "N(" + sig(e.e) + "," + e.not + ")";
    case "fn": return e.name + (e.distinct ? "D" : "") + (e.star ? "*" : "") + "(" + e.args.map(sig).join(",") + ")";
    case "cast": return "T(" + sig(e.e) + ":" + typeText(e.type) + ")";
  }
}
const hasAggregate = (e: Expr | undefined): boolean => { let found = false; walkExpr(e, x => { if (x.k === "fn" && AGGREGATES.has(x.name)) found = true; }); return found; };

// ── statements ───────────────────────────────────────────────────────────────────────────────────────────────────────
type Session = { db: Database; params: Map<string, { type: ColType; v: V }>; now: string; warnings: string[] };

function tableOf(s: Session, name: string, pos: Pos): Table {
  const t = s.db.tables.get(lc(name));
  if (!t) fail("الجدول «" + name + "» غير موجود." + near(name, [...s.db.tables.values()].map(x => x.name)), pos);
  return t!;
}
const ctxOf = (s: Session, sources: Source[], row: Row): Ctx => ({ sources, row, params: s.params, now: s.now, steps: { n: 0 } });

function runSelect(s: Session, st: Extract<Statement, { k: "select" }>): StatementResult {
  const sources: Source[] = st.from.map(f => ({ alias: lc(f.alias ?? f.table), shown: f.alias ?? f.table, hasAlias: !!f.alias, table: tableOf(s, f.table, f.pos) }));
  sources.forEach((src, i) => { if (sources.findIndex(o => o.alias === src.alias) !== i) fail("الجدول «" + src.shown + "» مذكور مرتين في FROM. أعطِ كل واحد اسمًا مختصرًا مختلفًا.", st.from[i].pos); });

  // the select list, with * opened
  type Item = { e: Expr; name: string };
  const items: Item[] = [];
  for (const it of st.items) {
    if (it.star) {
      if (!sources.length) fail("* تحتاج FROM: من أي جدول تريد الأعمدة؟", it.pos);
      const which = it.table ? sources.filter(x => x.alias === lc(it.table!)) : sources;
      if (!which.length) fail("«" + it.table + "» ليس جدولًا في هذا الاستعلام (في " + it.table + ".*).", it.pos);
      for (const src of which) src.table.columns.forEach((col, ci) => items.push({ e: { k: "col", name: col.name, si: sources.indexOf(src), ci, pos: it.pos }, name: col.name }));
    } else {
      bind(it.e, sources);
      items.push({ e: it.e, name: it.alias ?? (it.e.k === "col" ? sources[it.e.si!].table.columns[it.e.ci!].name : "") });
    }
  }
  if (items.length > LIMITS.columns * 3) fail("أعمدة كثيرة جدًّا في النتيجة.", st.pos);
  st.from.forEach(f => bind(f.on, sources));
  bind(st.where, sources);
  st.groupBy.forEach(e => bind(e, sources));
  bind(st.having, sources);
  // ORDER BY may name a column of the result (its alias) or its position
  const order = st.orderBy.map(o => {
    if (o.e.k === "lit" && o.e.kind === "int") {
      const n = o.e.v as number;
      if (n < 1 || n > items.length) fail("ORDER BY " + n + ": عدد أعمدة النتيجة " + items.length + " فقط.", o.e.pos);
      return { item: n - 1, desc: o.desc };
    }
    if (o.e.k === "col" && !o.e.table) {
      const name = o.e.name;
      const at = st.items.findIndex(it => !it.star && it.alias !== undefined && lc(it.alias) === lc(name));
      if (at >= 0) { const e = (st.items[at] as { e: Expr }).e; return { item: items.findIndex(x => x.e === e), desc: o.desc }; }
    }
    bind(o.e, sources);
    return { e: o.e, desc: o.desc };
  });

  // rows of the FROM
  const c = ctxOf(s, sources, []);
  let rows: Row[] = [[]];
  st.from.forEach((f, i) => {
    const next: Row[] = [];
    const right = sources[i].table.rows;
    for (const left of rows) {
      let matched = false;
      for (const r of right) {
        if (++c.steps.n > LIMITS.joinSteps) fail("الاستعلام يركّب صفوفًا كثيرة جدًّا (أكثر من " + LIMITS.joinSteps + "). هل نسيت شرط الربط ON بين جدولين؟", f.pos);
        const row = [...left, r];
        if (f.on) { c.row = row; c.noAggregates = "ON"; if (truth(f.on, c) !== true) continue; }
        matched = true;
        next.push(row);
      }
      if (f.join === "left" && !matched) next.push([...left, null]);
    }
    rows = next;
    // pad: later sources are not joined yet
  });
  rows = rows.map(r => { while (r.length < sources.length) r.push(null); return r; });
  if (st.where) { c.noAggregates = "WHERE"; rows = rows.filter(row => { c.row = row; return truth(st.where!, c) === true; }); }
  c.noAggregates = undefined;

  const aggregated = st.groupBy.length > 0 || !!st.having || items.some(it => hasAggregate(it.e)) || order.some(o => o.e && hasAggregate(o.e));
  type Out = { vals: V[]; keys: V[] };
  let out: Out[];
  const outOf = (cx: Ctx): Out => {
    const vals = items.map(it => evalV(it.e, cx));
    return { vals, keys: order.map(o => (o.e ? evalV(o.e, cx) : vals[o.item!])) };
  };
  if (aggregated) {
    st.groupBy.forEach(e => { if (hasAggregate(e)) fail("لا تُكتب دالّة تجميع داخل GROUP BY.", e.pos); });
    const groupSigs = new Set(st.groupBy.map(sig));
    const check = (e: Expr, where: string) => {
      const visit = (x: Expr): void => {
        if (groupSigs.has(sig(x)) || (x.k === "fn" && AGGREGATES.has(x.name)) || x.k === "lit" || x.k === "param") return;
        if (x.k === "col") fail("العمود «" + x.name + "» في " + where + " ليس في GROUP BY ولا داخل دالّة تجميع. " + (st.groupBy.length ? "أضفه إلى GROUP BY، أو ضعه داخل دالّة مثل COUNT أو MAX." : "الاستعلام فيه دالّة تجميع، فكل عمود آخر يحتاج GROUP BY."), x.pos);
        switch (x.k) {
          case "un": case "isnull": case "cast": visit(x.e); break;
          case "bin": visit(x.l); visit(x.r); break;
          case "between": visit(x.e); visit(x.lo); visit(x.hi); break;
          case "in": visit(x.e); x.list.forEach(visit); break;
          case "like": visit(x.e); visit(x.pattern); break;
          case "fn": x.args.forEach(visit); break;
          default: break;
        }
      };
      visit(e);
    };
    items.forEach(it => check(it.e, "SELECT"));
    if (st.having) check(st.having, "HAVING");
    order.forEach(o => { if (o.e) check(o.e, "ORDER BY"); });
    const groups = new Map<string, Row[]>();
    if (!st.groupBy.length) groups.set("", rows);
    else for (const row of rows) {
      c.row = row;
      const key = st.groupBy.map(e => { const v = evalV(e, c); return keyPart(v.v, v.k); }).join("\u0001");
      const g = groups.get(key);
      if (g) g.push(row); else groups.set(key, [row]);
    }
    out = [];
    for (const g of groups.values()) {
      const cx: Ctx = { ...c, row: g[0] ?? sources.map(() => null), group: g };
      if (st.having && truth(st.having, cx) !== true) continue;
      out.push(outOf(cx));
    }
  } else out = rows.map(row => { c.row = row; return outOf(c); });

  if (st.distinct) {
    const seen = new Set<string>();
    out = out.filter(o => { const k = o.vals.map(v => keyPart(v.v, v.k)).join("\u0001"); if (seen.has(k)) return false; seen.add(k); return true; });
  }
  if (order.length) {
    const indexed = out.map((o, i) => ({ o, i }));
    indexed.sort((a, b) => {
      for (let k = 0; k < order.length; k++) {
        const x = a.o.keys[k], y = b.o.keys[k];
        const d = x.v === null ? (y.v === null ? 0 : -1) : y.v === null ? 1 : compare(x, y)!;
        if (d !== 0) return order[k].desc ? -d : d;
      }
      return a.i - b.i;
    });
    out = indexed.map(x => x.o);
  }
  if (st.top) {
    const n = evalV(st.top, ctxOf(s, [], []));
    if (n.v === null || n.k !== "int" || (n.v as number) < 0) fail("بعد TOP يأتي عدد صحيح، مثل TOP 5.", st.top.pos);
    out = out.slice(0, n.v as number);
  }
  if (out.length > LIMITS.outputRows) fail("النتيجة " + out.length + " صفًّا، أكثر من الحدّ (" + LIMITS.outputRows + "). أضف شرطًا أو TOP.", st.pos);
  noteArabicLiterals(s, statementExprs(st));
  return {
    kind: "rows", text: st.text, columns: items.map(it => it.name),
    numeric: items.map((_, i) => { const v = out.find(o => o.vals[i].v !== null)?.vals[i]; return !!v && isNumKind(v.k); }),
    rows: out.map(o => o.vals.map(showValue)), raw: out.map(o => o.vals.map(v => v.v)),
  };
}

function warnArabic(s: Session) {
  const w = "نصّ عربي بلا N قبله: في SQL Server اكتبه N'…' (مثل N'عرابة')، وإلا قد تُحفظ مكانه علامات استفهام ؟؟؟.";
  if (!s.warnings.includes(w)) s.warnings.push(w);
}
function noteArabicLiterals(s: Session, exprs: Expr[]) {
  for (const e of exprs) walkExpr(e, x => { if (x.k === "lit" && x.kind === "str" && !x.national && /[\u0590-\u06ff]/.test(String(x.v))) warnArabic(s); });
}

const rowKey = (t: Table, row: Raw[], cols: number[]) => cols.map(ci => keyPart(row[ci], t.columns[ci].kind)).join("\u0001");
const showKey = (t: Table, row: Raw[], cols: number[]) => cols.map(ci => t.columns[ci].name + " = " + (row[ci] === null ? "NULL" : t.columns[ci].kind === "str" || t.columns[ci].kind === "date" ? "'" + row[ci] + "'" : row[ci])).join("، ");

/** Checks the rows of a table against its own rules (after an INSERT / UPDATE put them in place). `changed` = rows to check row-wise. */
function validate(s: Session, t: Table, changed: Raw[][], pos: Pos) {
  for (const row of changed) {
    t.columns.forEach((col, ci) => {
      if (row[ci] === null && (col.notNull || t.primaryKey.includes(ci))) fail("العمود «" + col.name + "» في الجدول " + t.name + " لا يقبل NULL" + (t.primaryKey.includes(ci) ? " (هو المفتاح الأساسي)" : " (NOT NULL)") + ". أعطه قيمة.", pos);
    });
    const src: Source[] = [{ alias: lc(t.name), shown: t.name, hasAlias: false, table: t }];
    for (const ck of t.checks) {
      if (truth(ck.e, ctxOf(s, src, [row])) === false) fail("القيد " + ck.name + " (CHECK) في الجدول " + t.name + " يرفض هذا الصف (" + showKey(t, row, t.primaryKey.length ? t.primaryKey : [0]) + ").", pos);
    }
    for (const fk of t.foreignKeys) {
      if (fk.cols.some(ci => row[ci] === null)) continue;
      const parent = s.db.tables.get(lc(fk.table))!;
      const refCols = fk.refCols.map(n => parent.columns.findIndex(c => lc(c.name) === lc(n)));
      const want = fk.cols.map((ci, i) => keyPart(row[ci], parent.columns[refCols[i]].kind)).join("\u0001");
      if (!parent.rows.some(p => rowKey(parent, p, refCols) === want)) {
        fail("المفتاح الأجنبي " + fk.name + " يرفض الصف: القيمة " + showKey(t, row, fk.cols) + " غير موجودة في الجدول " + parent.name + " (العمود " + fk.refCols.join(", ") + "). أدخل الصف في " + parent.name + " أولًا.", pos);
      }
    }
  }
  const unique = (cols: number[], what: string) => {
    if (!cols.length) return;
    const seen = new Set<string>();
    for (const row of t.rows) {
      if (cols.some(ci => row[ci] === null)) continue;
      const k = rowKey(t, row, cols);
      if (seen.has(k)) fail(what + " في الجدول " + t.name + " يمنع التكرار: القيمة " + showKey(t, row, cols) + " موجودة من قبل.", pos);
      seen.add(k);
    }
  };
  unique(t.primaryKey, "المفتاح الأساسي");
  t.uniques.forEach(u => unique(u.cols, "القيد " + u.name + " (UNIQUE)"));
  if (t.rows.length > LIMITS.tableRows) fail("الجدول " + t.name + " وصل الحدّ الأقصى في هذا المحرّر (" + LIMITS.tableRows + " صف).", pos);
}
/** After rows of `t` were changed or removed: every row of another table that points at `t` must still find its parent. */
function validateIncoming(s: Session, t: Table, verb: string, pos: Pos) {
  for (const child of s.db.tables.values()) {
    for (const fk of child.foreignKeys) {
      if (lc(fk.table) !== lc(t.name)) continue;
      const refCols = fk.refCols.map(n => t.columns.findIndex(c => lc(c.name) === lc(n)));
      const have = new Set(t.rows.map(p => rowKey(t, p, refCols)));
      for (const row of child.rows) {
        if (fk.cols.some(ci => row[ci] === null)) continue;
        const want = fk.cols.map((ci, i) => keyPart(row[ci], t.columns[refCols[i]].kind)).join("\u0001");
        if (!have.has(want)) {
          fail("لا يمكن " + verb + " الصف (" + fk.refCols.map((n, i) => n + " = " + row[fk.cols[i]]).join("، ") + ") من الجدول " + t.name + ": له صفوف مرتبطة به في الجدول " + child.name + " (المفتاح الأجنبي " + fk.name + "). احذف أو عدّل تلك الصفوف أولًا.", pos);
        }
      }
    }
  }
}

function runInsert(s: Session, st: Extract<Statement, { k: "insert" }>): StatementResult {
  const t = tableOf(s, st.table, st.pos);
  const target = st.columns
    ? st.columns.map(n => { const ci = t.columns.findIndex(c => lc(c.name) === lc(n)); if (ci < 0) fail("العمود «" + n + "» غير موجود في الجدول " + t.name + "." + near(n, t.columns.map(c => c.name)), st.pos); return ci; })
    : t.columns.map((_, ci) => ci).filter(ci => !t.columns[ci].identity);
  if (new Set(target).size !== target.length) fail("عمود مكتوب مرتين في قائمة أعمدة INSERT.", st.pos);
  const idCol = t.columns.findIndex(c => c.identity);
  if (idCol >= 0 && target.includes(idCol)) fail("العمود «" + t.columns[idCol].name + "» من نوع IDENTITY: قاعدة البيانات تعطيه رقمه وحدها. احذفه من قائمة الأعمدة ومن القيم.", st.pos);
  const added: Raw[][] = [];
  const c = ctxOf(s, [], []);
  c.noAggregates = "VALUES";
  for (const values of st.rows) {
    if (values.length !== target.length) {
      fail("عدد القيم (" + values.length + ") لا يساوي عدد الأعمدة (" + target.length + ")" + (st.columns ? "" : " في الجدول " + t.name + ": " + target.map(ci => t.columns[ci].name).join(", ")) + ".", values[0]?.pos ?? st.pos);
    }
    const row: Raw[] = t.columns.map((col, ci) => {
      if (ci === idCol) { const v = t.nextIdentity; t.nextIdentity += col.identity!.step; return v; }
      const at = target.indexOf(ci);
      if (at >= 0) return coerce(evalV(values[at], c), col.type, "العمود " + col.name, values[at].pos);
      return col.default ? coerce(evalV(col.default, c), col.type, "العمود " + col.name, st.pos) : null;
    });
    t.rows.push(row);
    added.push(row);
  }
  validate(s, t, added, st.pos);
  noteArabicLiterals(s, st.rows.flat());
  return { kind: "changed", text: st.text, verb: "insert", table: t.name, count: added.length };
}

function runUpdate(s: Session, st: Extract<Statement, { k: "update" }>): StatementResult {
  const t = tableOf(s, st.table, st.pos);
  const src: Source[] = [{ alias: lc(t.name), shown: t.name, hasAlias: false, table: t }];
  const sets = st.sets.map(x => {
    const ci = t.columns.findIndex(c => lc(c.name) === lc(x.column));
    if (ci < 0) fail("العمود «" + x.column + "» غير موجود في الجدول " + t.name + "." + near(x.column, t.columns.map(c => c.name)), x.pos);
    if (t.columns[ci].identity) fail("العمود «" + t.columns[ci].name + "» من نوع IDENTITY ولا يُعدَّل.", x.pos);
    bind(x.e, src);
    return { ci, e: x.e };
  });
  bind(st.where, src);
  const c = ctxOf(s, src, []);
  c.noAggregates = "UPDATE";
  const changed: Raw[][] = [];
  const keyChanged = sets.some(x => t.primaryKey.includes(x.ci) || t.uniques.some(u => u.cols.includes(x.ci)));
  t.rows = t.rows.map(row => {
    c.row = [row];
    if (st.where && truth(st.where, c) !== true) return row;
    const next = row.slice();
    for (const x of sets) next[x.ci] = coerce(evalV(x.e, c), t.columns[x.ci].type, "العمود " + t.columns[x.ci].name, x.e.pos);
    changed.push(next);
    return next;
  });
  validate(s, t, changed, st.pos);
  if (keyChanged) validateIncoming(s, t, "تعديل مفتاح", st.pos);
  noteArabicLiterals(s, statementExprs(st));
  return { kind: "changed", text: st.text, verb: "update", table: t.name, count: changed.length, ...(st.where ? {} : { warning: "UPDATE بلا WHERE: تغيّرت كل صفوف الجدول " + t.name + " (عدد الصفوف: " + changed.length + ")." }) };
}

function runDelete(s: Session, st: Extract<Statement, { k: "delete" }>): StatementResult {
  const t = tableOf(s, st.table, st.pos);
  const src: Source[] = [{ alias: lc(t.name), shown: t.name, hasAlias: false, table: t }];
  bind(st.where, src);
  const c = ctxOf(s, src, []);
  c.noAggregates = "WHERE";
  const before = t.rows.length;
  t.rows = t.rows.filter(row => { c.row = [row]; return !(st.where ? truth(st.where, c) === true : true); });
  validateIncoming(s, t, "حذف", st.pos);
  noteArabicLiterals(s, statementExprs(st));
  return { kind: "changed", text: st.text, verb: "delete", table: t.name, count: before - t.rows.length, ...(st.where ? {} : { warning: "DELETE بلا WHERE: حُذفت كل صفوف الجدول " + t.name + " (عدد الصفوف: " + before + ")." }) };
}

function runCreate(s: Session, st: Extract<Statement, { k: "create" }>): StatementResult {
  if (s.db.tables.has(lc(st.table))) fail("الجدول «" + st.table + "» موجود من قبل. اختر اسمًا آخر، أو احذفه أولًا بـ DROP TABLE " + st.table + ".", st.pos);
  if (s.db.tables.size >= LIMITS.tables) fail("وصلت الحدّ الأقصى لعدد الجداول في هذا المحرّر (" + LIMITS.tables + ").", st.pos);
  if (st.columns.length > LIMITS.columns) fail("أعمدة كثيرة جدًّا (الحدّ " + LIMITS.columns + ").", st.pos);
  if (!st.columns.length) fail("الجدول يحتاج عمودًا واحدًا على الأقل.", st.pos);
  const t: Table = { name: st.table, columns: [], rows: [], primaryKey: [], uniques: [], checks: [], foreignKeys: [], nextIdentity: 1 };
  const index = (n: string, pos: Pos) => { const ci = t.columns.findIndex(c => lc(c.name) === lc(n)); if (ci < 0) fail("العمود «" + n + "» في القيد غير موجود بين أعمدة الجدول " + t.name + ".", pos); return ci; };
  const typeCheck = (col: ColumnDef) => {
    const ty = col.type;
    if (ty.base === "decimal" && ((ty.precision ?? 0) < 1 || (ty.precision ?? 0) > 38 || (ty.scale ?? 0) > (ty.precision ?? 0))) fail("DECIMAL(" + ty.precision + "," + ty.scale + ") غير صحيح: العدد الأول كل الخانات (1–38)، والثاني الخانات بعد الفاصلة ولا يزيد على الأول.", col.pos);
    if (ty.length !== undefined && (ty.length < 1 || ty.length > 4000)) fail("طول النص بين 1 و 4000 (العمود " + col.name + ").", col.pos);
  };
  for (const col of st.columns) {
    if (t.columns.some(c => lc(c.name) === lc(col.name))) fail("العمود «" + col.name + "» مكتوب مرتين في الجدول.", col.pos);
    typeCheck(col);
    if (col.identity && kindOf(col.type) !== "int") fail("IDENTITY يكون لعمود عدد صحيح (INT)، والعمود " + col.name + " من النوع " + typeText(col.type) + ".", col.pos);
    if (col.identity && t.columns.some(c => c.identity)) fail("في الجدول الواحد عمود IDENTITY واحد فقط.", col.pos);
    t.columns.push({ name: col.name, type: col.type, kind: kindOf(col.type), notNull: !!col.notNull || !!col.primaryKey || !!col.identity, identity: col.identity, default: col.default });
    if (col.identity) t.nextIdentity = col.identity.seed;
  }
  const self: Source[] = [{ alias: lc(t.name), shown: t.name, hasAlias: false, table: t }];
  const addFk = (cols: number[], refTable: string, refColumns: string[], name: string | undefined, pos: Pos) => {
    const parent = lc(refTable) === lc(t.name) ? t : s.db.tables.get(lc(refTable));
    if (!parent) return fail("المفتاح الأجنبي يشير إلى الجدول «" + refTable + "» وهو غير موجود. أنشئ الجدول " + refTable + " أولًا." + near(refTable, [...s.db.tables.values()].map(x => x.name)), pos);
    const refCols = refColumns.length ? refColumns : parent.primaryKey.map(ci => parent.columns[ci].name);
    if (refCols.length !== cols.length || !refCols.length) fail("المفتاح الأجنبي: عدد الأعمدة لا يطابق أعمدة الجدول " + parent.name + " المشار إليها.", pos);
    const refIdx = refCols.map(n => { const ci = parent.columns.findIndex(c => lc(c.name) === lc(n)); if (ci < 0) fail("العمود «" + n + "» غير موجود في الجدول " + parent.name + " (في REFERENCES)." + near(n, parent.columns.map(c => c.name)), pos); return ci; });
    const same = (a: number[], b: number[]) => a.length === b.length && a.every(x => b.includes(x));
    if (!same(refIdx, parent.primaryKey) && !parent.uniques.some(u => same(refIdx, u.cols))) fail("المفتاح الأجنبي يشير إلى " + parent.name + "(" + refCols.join(", ") + ") وهو ليس مفتاحًا أساسيًّا ولا UNIQUE هناك.", pos);
    cols.forEach((ci, i) => {
      if (t.columns[ci].kind !== parent.columns[refIdx[i]].kind) fail("نوع العمود " + t.columns[ci].name + " (" + typeText(t.columns[ci].type) + ") لا يطابق نوع " + parent.name + "." + parent.columns[refIdx[i]].name + " (" + typeText(parent.columns[refIdx[i]].type) + "). المفتاح الأجنبي والمفتاح الذي يشير إليه من النوع نفسه.", pos);
    });
    t.foreignKeys.push({ cols, table: parent.name, refCols: refIdx.map(ci => parent.columns[ci].name), name: name ?? "FK_" + t.name + "_" + parent.name });
  };
  const setPk = (cols: number[], pos: Pos) => { if (t.primaryKey.length) fail("للجدول مفتاح أساسي واحد فقط (PRIMARY KEY مكتوب مرتين).", pos); t.primaryKey = cols; cols.forEach(ci => { t.columns[ci].notNull = true; }); };
  st.columns.forEach((col, ci) => {
    if (col.primaryKey) setPk([ci], col.pos);
    if (col.unique) t.uniques.push({ cols: [ci], name: "UQ_" + t.name + "_" + col.name });
    if (col.check) { bind(col.check, self); t.checks.push({ e: col.check, name: "CK_" + t.name + "_" + col.name }); }
    if (col.default) { if (col.default.k === "col") fail("القيمة الافتراضية (DEFAULT) قيمة ثابتة، مثل 0 أو 'نص' أو GETDATE().", col.pos); }
    if (col.references) addFk([ci], col.references.table, col.references.column ? [col.references.column] : [], col.references.name, col.pos);
  });
  for (const k of st.constraints) {
    if (k.kind === "primaryKey") setPk(k.columns.map(n => index(n, k.pos)), k.pos);
    else if (k.kind === "unique") t.uniques.push({ cols: k.columns.map(n => index(n, k.pos)), name: k.name ?? "UQ_" + t.name });
    else if (k.kind === "check") { bind(k.e, self); t.checks.push({ e: k.e, name: k.name ?? "CK_" + t.name }); }
    else if (k.kind === "foreignKey") addFk(k.columns.map(n => index(n, k.pos)), k.table, k.refColumns, k.name, k.pos);
  }
  s.db.tables.set(lc(t.name), t);
  return { kind: "done", text: st.text, message: "أُنشئ الجدول " + t.name + " (عدد الأعمدة: " + t.columns.length + ")." };
}

function runOne(s: Session, st: Statement): StatementResult {
  switch (st.k) {
    case "select": return runSelect(s, st);
    case "insert": return runInsert(s, st);
    case "update": return runUpdate(s, st);
    case "delete": return runDelete(s, st);
    case "create": return runCreate(s, st);
    case "drop": {
      const t = tableOf(s, st.table, st.pos);
      for (const other of s.db.tables.values()) {
        if (other !== t && other.foreignKeys.some(fk => lc(fk.table) === lc(t.name))) fail("لا يمكن حذف الجدول " + t.name + ": الجدول " + other.name + " يشير إليه بمفتاح أجنبي. احذف " + other.name + " أولًا.", st.pos);
      }
      s.db.tables.delete(lc(t.name));
      return { kind: "done", text: st.text, message: "حُذف الجدول " + t.name + "." };
    }
    case "declare": {
      const c = ctxOf(s, [], []);
      for (const v of st.vars) {
        if (s.params.has(lc(v.name))) fail("المتغيّر " + v.name + " معرّف من قبل.", st.pos);
        const type = v.type.base.endsWith("char") && v.type.length === undefined ? { ...v.type, length: 1 } : v.type;
        const init = v.init ? evalV(v.init, c) : NULLV;
        s.params.set(lc(v.name), { type, v: { v: coerce(init, type, "المتغيّر " + v.name, st.pos), k: kindOf(type), s: scaleOf(type) } });
      }
      return { kind: "done", text: st.text, message: "عُرّف " + st.vars.map(v => v.name).join(", ") + "." };
    }
    case "set": {
      const p = s.params.get(lc(st.name));
      if (!p) return fail("المتغيّر " + st.name + " غير معرّف. عرّفه أولًا بـ DECLARE.", st.pos);
      p.v = { v: coerce(evalV(st.e, ctxOf(s, [], [])), p.type, "المتغيّر " + st.name, st.pos), k: kindOf(p.type), s: scaleOf(p.type) };
      return { kind: "done", text: st.text, message: st.name + " = " + showValue(p.v) };
    }
    case "print": { const v = evalV(st.e, ctxOf(s, [], [])); return { kind: "print", text: st.text, message: v.v === null ? "" : showValue(v) }; }
    case "use": return { kind: "done", text: st.text, message: "في هذا المحرّر قاعدة بيانات واحدة؛ الأمر USE لا يغيّر شيئًا." };
  }
}

/** Runs a script on `db` (which it changes). A statement that fails changes nothing; the statements before it stay done. */
export function runScript(db: Database, sql: string, options: RunOptions = {}): RunResult {
  const s: Session = { db, params: new Map(), now: options.now ?? "2026-01-01 08:00:00", warnings: [] };
  const results: StatementResult[] = [];
  let statements: Statement[];
  try { statements = parseScript(sql); }
  catch (e) {
    if (e instanceof SqlError) return { results, error: { message: e.message, line: e.line, column: e.column, statement: 0 }, warnings: [] };
    throw e;
  }
  const max = options.maxStatements ?? LIMITS.statements;
  for (let i = 0; i < statements.length; i++) {
    const st = statements[i];
    if (i >= max) return { results, error: { message: "أوامر كثيرة جدًّا في تشغيل واحد (الحدّ " + max + ").", line: st.pos.line, column: st.pos.column, statement: i }, warnings: s.warnings };
    const saved = new Map<string, Table>();
    for (const [k, t] of db.tables) saved.set(k, { ...t, rows: t.rows });
    const rowsBefore = new Map([...db.tables].map(([k, t]) => [k, t.rows.slice()]));
    try { results.push(runOne(s, st)); }
    catch (e) {
      if (!(e instanceof SqlError)) throw e;
      // as in SQL Server, an IDENTITY number handed to a refused row is not given again
      const counters = new Map([...db.tables].map(([k, t]) => [k, t.nextIdentity]));
      db.tables.clear();
      for (const [k, t] of saved) db.tables.set(k, { ...t, rows: rowsBefore.get(k)!, nextIdentity: Math.max(t.nextIdentity, counters.get(k) ?? t.nextIdentity) });
      return { results, error: { message: e.message, line: e.line || st.pos.line, column: e.column || st.pos.column, statement: i }, warnings: s.warnings };
    }
  }
  return { results, warnings: s.warnings };
}

// ── views of the database for the editor ─────────────────────────────────────────────────────────────────────────────
export type TableInfo = { name: string; rowCount: number; columns: { name: string; type: string; primaryKey: boolean; notNull: boolean; identity: boolean; references?: string }[] };
export function describeDatabase(db: Database): TableInfo[] {
  return [...db.tables.values()].map(t => ({
    name: t.name, rowCount: t.rows.length,
    columns: t.columns.map((c, ci) => {
      const fk = t.foreignKeys.find(f => f.cols.includes(ci));
      return { name: c.name, type: typeText(c.type), primaryKey: t.primaryKey.includes(ci), notNull: c.notNull, identity: !!c.identity, ...(fk ? { references: fk.table + "." + fk.refCols[fk.cols.indexOf(ci)] } : {}) };
    }),
  }));
}
/** A table as text cells (for «the table after the change»). */
export function tableSnapshot(db: Database, name: string, maxRows = 200): { columns: string[]; numeric: boolean[]; rows: string[][]; total: number } | null {
  const t = db.tables.get(lc(name));
  if (!t) return null;
  return {
    columns: t.columns.map(c => c.name), numeric: t.columns.map(c => isNumKind(c.kind)), total: t.rows.length,
    rows: t.rows.slice(0, maxRows).map(r => r.map((v, ci) => showValue({ v, k: t.columns[ci].kind, s: scaleOf(t.columns[ci].type) }))),
  };
}
