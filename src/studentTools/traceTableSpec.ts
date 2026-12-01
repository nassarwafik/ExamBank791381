// Visual lab V22 (docs/enterprise-csharp-trace-table-columns.md §3, §5) — «أعمدة جدول التتبّع»: what the user chose for a method's
// «جدول التتبّع» — its columns (switched on or off, in their order, with a title of their own), the fixed columns hidden, and when a
// row is added. Types, strict readers and the store kept on this device only; the table itself is built in traceInsights.ts
// (columnCandidates, specFor, traceTableWith). Display only: nothing here reaches grading, permissions or the server.

export type TraceFixedId = "step" | "line" | "call" | "depth" | "cond" | "ret" | "out";
export const TRACE_FIXED: readonly TraceFixedId[] = ["step", "line", "call", "depth", "cond", "ret", "out"];
export const TRACE_FIXED_NAMES: Record<TraceFixedId, string> = { step: "الخطوة", line: "السطر", call: "الاستدعاء", depth: "العمق", cond: "الشرط", ret: "تُعيد", out: "الناتج" };
/** change: a row when a shown column changed (in the same call), a condition was tested, something printed or a value returned;
 *  step: a row for every step of the method; loop: a row for every test of a loop's condition (while / for / do … while). */
/** V25 R1 — descent: a called method's calls as a recursion is traced on paper — a row when each call begins (its parameters) and a
 *  row when it returns (its value), in the order they happen. */
export type TraceRowMode = "change" | "step" | "loop" | "descent";
export const TRACE_ROW_MODES: readonly TraceRowMode[] = ["change", "step", "loop", "descent"];
export const TRACE_ROW_NAMES: Record<TraceRowMode, string> = { change: "عند تغيّر قيمة", step: "كل خطوة", loop: "كل دورة", descent: "النزول والصعود (كل استدعاء)" };
/** One column of values: `text` read in the frame of `method` (the table's own method, or one that called it). V24 — `expr`: an
 *  expression the user wrote (`n % 10`), evaluated by the recorder in C# (tools/csharp-lab/Watch.cs); its values come from the steps. */
export type TraceColumn = { method: string; text: string; title?: string; on: boolean; expr?: true };
export type TraceTableSpec = { v: 1; method: string; columns: TraceColumn[]; hide: TraceFixedId[]; rows: TraceRowMode };
export const TRACE_SPEC_LIMITS = { columns: 48, text: 120, title: 40, name: 80, methods: 12, programs: 20 } as const;

export const sameColumn = (a: TraceColumn, b: TraceColumn) => a.method === b.method && a.text === b.text && !a.expr === !b.expr;
/** V24: an expression column's text as the page keeps it: 1–120 characters, no control character (the lab parses and checks it). */
export const okExpr = (v: unknown): v is string => typeof v === "string" && v.trim().length >= 1 && v.length <= TRACE_SPEC_LIMITS.text && !hasControl(v, false);
export const EXPR_MAX = 12;
/** V24: the expression columns to evaluate in the next recording — those switched on in the specs, at most 12. */
export function watchOf(specs: Readonly<Record<string, TraceTableSpec>>): { method: string; text: string }[] {
  return Object.values(specs).flatMap(s => s.columns.filter(c => c.expr && c.on).map(c => ({ method: c.method, text: c.text }))).slice(0, EXPR_MAX);
}

/**
 * The spec of `method` from what is proposed for it (`proposed`, in its order) and what the user chose (`saved`): the user's columns in
 * the user's order, switched on or off, with their titles, then what is proposed that the user has not seen yet (as proposed). A column
 * of `saved` not proposed stays in the spec: `missing` names it (said in the panel, left out of the table). No `saved` (or another
 * method's) → the proposal itself, with every fixed column and rows «عند تغيّر قيمة».
 */
export function mergeSpec(method: string, proposed: readonly TraceColumn[], saved?: TraceTableSpec | null): { spec: TraceTableSpec; missing: TraceColumn[] } {
  const own = proposed.slice(0, TRACE_SPEC_LIMITS.columns);
  if (!saved || saved.method !== method) return { spec: { v: 1, method, columns: [...own], hide: [], rows: "change" }, missing: [] };
  const fresh = own.filter(p => !saved.columns.some(c => sameColumn(c, p)));
  const columns = [...saved.columns, ...fresh].slice(0, TRACE_SPEC_LIMITS.columns);
  return { spec: { ...saved, columns }, missing: columns.filter(c => !c.expr && !own.some(p => sameColumn(p, c))) };   // V24: an expression's note says
}

// ── V23: the columns the lab proposes BEFORE the run (tools/csharp-lab/TraceColumns.cs) — read strictly: anything malformed is no
//    proposal at all (the panel says so; the table after a run proposes its own) ──
export type LabColumnKind = "param" | "var" | "coll" | "cell" | "len" | "field" | "static";
export type LabColumnsMethod = { name: string; line: number; columns: (TraceColumn & { kind: LabColumnKind; type: string })[] };
/** V24: `checks` — the expression columns asked to be checked, each accepted or why not. */
export type LabColumnCheck = { method: string; text: string; ok: boolean; reason: string | null };
export type LabColumnsResult = { status: "ok"; methods: LabColumnsMethod[]; checks?: LabColumnCheck[] } | { status: "compile-error"; stderr: string } | { status: "unreadable" };
const KINDS: readonly LabColumnKind[] = ["param", "var", "coll", "cell", "len", "field", "static"];
export function readLabColumns(raw: unknown): LabColumnsResult {
  if (!isRec(raw)) return { status: "unreadable" };
  if (raw.status === "compile-error") return typeof raw.stderr === "string" ? { status: "compile-error", stderr: raw.stderr.slice(0, 20_000) } : { status: "unreadable" };
  if (raw.status !== "ok" || !Array.isArray(raw.methods) || raw.methods.length > 40) return { status: "unreadable" };
  const methods: LabColumnsMethod[] = [];
  for (const m of raw.methods) {
    if (!isRec(m) || !okName(m.name) || !Number.isInteger(m.line) || (m.line as number) < 1 || !Array.isArray(m.columns) || m.columns.length > TRACE_SPEC_LIMITS.columns) return { status: "unreadable" };
    if (methods.some(x => x.name === m.name)) return { status: "unreadable" };
    const columns: LabColumnsMethod["columns"] = [];
    for (const c of m.columns) {
      if (!isRec(c) || typeof c.text !== "string" || c.text.length > TRACE_SPEC_LIMITS.text || !COLUMN_TEXT.test(c.text) || typeof c.on !== "boolean") return { status: "unreadable" };
      if (typeof c.kind !== "string" || !(KINDS as readonly string[]).includes(c.kind) || typeof c.type !== "string" || c.type.length > 60 || CONTROL.test(c.type)) return { status: "unreadable" };
      if (columns.some(x => x.text === c.text)) return { status: "unreadable" };
      columns.push({ method: m.name, text: c.text, on: c.on, kind: c.kind as LabColumnKind, type: c.type });
    }
    methods.push({ name: m.name, line: m.line as number, columns });
  }
  if (raw.checks === undefined) return { status: "ok", methods };
  if (!Array.isArray(raw.checks) || raw.checks.length > EXPR_MAX) return { status: "unreadable" };
  const checks: LabColumnCheck[] = [];
  for (const c of raw.checks) {
    if (!isRec(c) || !okName(c.method) && c.method !== "" || typeof c.text !== "string" || c.text.length > TRACE_SPEC_LIMITS.text || typeof c.ok !== "boolean") return { status: "unreadable" };
    if (!(c.reason === null || c.reason === undefined || typeof c.reason === "string" && c.reason.length <= 300)) return { status: "unreadable" };
    checks.push({ method: c.method as string, text: c.text, ok: c.ok, reason: typeof c.reason === "string" ? c.reason : null });
  }
  return { status: "ok", methods, checks };
}

// ── strict readers (a spec kept on this device is data: anything malformed is refused whole, and the automatic table returns) ──

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** A control character (U+0000–U+001F, U+007F), and with `brackets` an angle bracket too — checked by code point (no regex). */
function hasControl(v: string, brackets: boolean): boolean {
  for (let i = 0; i < v.length; i++) { const c = v.charCodeAt(i); if (c < 0x20 || c === 0x7f || (brackets && (c === 0x3c || c === 0x3e))) return true; }
  return false;
}
const CONTROL = { test: (v: string) => hasControl(v, true) };
/** A column as the table reads it: `x`, `a[index]`, `x.Member` (columnValue in traceInsights.ts). */
export const COLUMN_TEXT = /^[A-Za-z_]\w*(\[[A-Za-z0-9_+\-*/%().]{1,40}\]|\.[A-Za-z_]\w*)?$/;
const okName = (v: unknown): v is string => typeof v === "string" && v.length >= 1 && v.length <= TRACE_SPEC_LIMITS.name && !CONTROL.test(v);
/** A title the user types: 1–40 characters, no control character, no angle bracket (shown as text, never as markup). */
export const okTitle = (v: unknown): v is string => typeof v === "string" && v.trim().length >= 1 && v.length <= TRACE_SPEC_LIMITS.title && !CONTROL.test(v);

export function readTraceTableSpec(raw: unknown): TraceTableSpec | null {
  if (!isRec(raw) || raw.v !== 1 || !okName(raw.method)) return null;
  if (!Array.isArray(raw.columns) || raw.columns.length > TRACE_SPEC_LIMITS.columns) return null;
  if (!Array.isArray(raw.hide) || raw.hide.length > TRACE_FIXED.length) return null;
  if (typeof raw.rows !== "string" || !(TRACE_ROW_MODES as readonly string[]).includes(raw.rows)) return null;
  const hide: TraceFixedId[] = [];
  for (const h of raw.hide) {
    if (typeof h !== "string" || !(TRACE_FIXED as readonly string[]).includes(h) || hide.includes(h as TraceFixedId)) return null;
    hide.push(h as TraceFixedId);
  }
  const columns: TraceColumn[] = [];
  for (const c of raw.columns) {
    if (!isRec(c) || !okName(c.method) || typeof c.on !== "boolean") return null;
    if (c.expr !== undefined && c.expr !== true) return null;
    if (c.expr ? !okExpr(c.text) : typeof c.text !== "string" || c.text.length > TRACE_SPEC_LIMITS.text || !COLUMN_TEXT.test(c.text)) return null;
    if (c.title !== undefined && !okTitle(c.title)) return null;
    const col: TraceColumn = { method: c.method, text: c.text as string, on: c.on, ...(c.title !== undefined ? { title: c.title as string } : {}), ...(c.expr ? { expr: true as const } : {}) };
    if (columns.some(x => sameColumn(x, col))) return null;
    columns.push(col);
  }
  if (columns.filter(c => c.expr).length > EXPR_MAX) return null;
  return { v: 1, method: raw.method, columns, hide, rows: raw.rows as TraceRowMode };
}

/** The specs kept on this device: for each program (its fingerprint, `programKey`), the specs of its methods; the latest first. */
export type TraceTableStore = { v: 1; programs: { key: string; specs: TraceTableSpec[] }[] };
const KEY = /^[0-9a-f]{8}$/;
export function readTraceTableStore(raw: unknown): TraceTableStore | null {
  if (!isRec(raw) || raw.v !== 1 || !Array.isArray(raw.programs) || raw.programs.length > TRACE_SPEC_LIMITS.programs) return null;
  const programs: TraceTableStore["programs"] = [];
  for (const p of raw.programs) {
    if (!isRec(p) || typeof p.key !== "string" || !KEY.test(p.key) || !Array.isArray(p.specs) || p.specs.length > TRACE_SPEC_LIMITS.methods) return null;
    if (programs.some(x => x.key === p.key)) return null;
    const specs: TraceTableSpec[] = [];
    for (const s of p.specs) {
      const spec = readTraceTableSpec(s);
      if (!spec || specs.some(x => x.method === spec.method)) return null;
      specs.push(spec);
    }
    programs.push({ key: p.key, specs });
  }
  return { v: 1, programs };
}

/** A program's fingerprint (FNV-1a, 32 bits) — the key its specs are kept under on this device. Not a secret, never sent. */
export function programKey(lines: readonly string[]): string {
  let h = 0x811c9dc5;
  const text = lines.join("\n");
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}

/** The store with `specs` kept for `key` (first; the oldest program dropped beyond the limit); no specs forgets the program. */
export function storeWith(store: TraceTableStore | null, key: string, specs: TraceTableSpec[]): TraceTableStore {
  const rest = (store?.programs ?? []).filter(p => p.key !== key);
  const programs = specs.length ? [{ key, specs: specs.slice(0, TRACE_SPEC_LIMITS.methods) }, ...rest] : rest;
  return { v: 1, programs: programs.slice(0, TRACE_SPEC_LIMITS.programs) };
}

// ── V27 (docs/enterprise-csharp-book-trace-columns.md §2, §3): the columns a class's teacher kept with a book's C# example, per class —
//    { "<pageId>/<blockId>": the specs of its methods }. Read strictly, the SAME rules in the page and in the API (this file is also
//    generated for the API by scripts/build-shared-finalization.mjs): anything malformed is refused whole. ──
export const BOOK_COLUMN_LIMITS = { examples: 60, specs: 12 } as const;
const BLOCK_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** An example's key: its page and its block (ids of the generated content). */
export const okExampleKey = (k: unknown): k is string => {
  if (typeof k !== "string") return false;
  const parts = k.split("/");
  return parts.length === 2 && BLOCK_ID.test(parts[0]) && BLOCK_ID.test(parts[1]);
};
/** One example's specs: 1–12, each read by readTraceTableSpec, each method once. */
export function readExampleSpecs(raw: unknown): TraceTableSpec[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > BOOK_COLUMN_LIMITS.specs) return null;
  const out: TraceTableSpec[] = [];
  for (const s of raw) {
    const spec = readTraceTableSpec(s);
    if (!spec || out.some(x => x.method === spec.method)) return null;
    out.push(spec);
  }
  return out;
}
export type BookTraceColumns = Record<string, TraceTableSpec[]>;
/** A class's kept columns for one book: 1–60 examples, each key an example's place, each value its specs. */
export function readBookTraceColumns(raw: unknown): BookTraceColumns | null {
  if (!isRec(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length < 1 || keys.length > BOOK_COLUMN_LIMITS.examples) return null;
  const out: BookTraceColumns = {};
  for (const k of keys.sort()) {
    if (!okExampleKey(k)) return null;
    const specs = readExampleSpecs(raw[k]);
    if (!specs) return null;
    out[k] = specs;
  }
  return out;
}
