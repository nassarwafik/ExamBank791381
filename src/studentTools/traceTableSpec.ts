// Visual lab V22 (docs/enterprise-csharp-trace-table-columns.md §3, §5) — «أعمدة جدول التتبّع»: what the user chose for a method's
// «جدول التتبّع» — its columns (switched on or off, in their order, with a title of their own), the fixed columns hidden, and when a
// row is added. Types, strict readers and the store kept on this device only; the table itself is built in traceInsights.ts
// (columnCandidates, specFor, traceTableWith). Display only: nothing here reaches grading, permissions or the server.

export type TraceFixedId = "step" | "line" | "call" | "depth" | "cond" | "ret" | "out";
export const TRACE_FIXED: readonly TraceFixedId[] = ["step", "line", "call", "depth", "cond", "ret", "out"];
export const TRACE_FIXED_NAMES: Record<TraceFixedId, string> = { step: "الخطوة", line: "السطر", call: "الاستدعاء", depth: "العمق", cond: "الشرط", ret: "تُعيد", out: "الناتج" };
/** change: a row when a shown column changed (in the same call), a condition was tested, something printed or a value returned;
 *  step: a row for every step of the method; loop: a row for every test of a loop's condition (while / for / do … while). */
export type TraceRowMode = "change" | "step" | "loop";
export const TRACE_ROW_MODES: readonly TraceRowMode[] = ["change", "step", "loop"];
export const TRACE_ROW_NAMES: Record<TraceRowMode, string> = { change: "عند تغيّر قيمة", step: "كل خطوة", loop: "كل دورة" };
/** One column of values: `text` read in the frame of `method` (the table's own method, or one that called it). */
export type TraceColumn = { method: string; text: string; title?: string; on: boolean };
export type TraceTableSpec = { v: 1; method: string; columns: TraceColumn[]; hide: TraceFixedId[]; rows: TraceRowMode };
export const TRACE_SPEC_LIMITS = { columns: 48, text: 120, title: 40, name: 80, methods: 12, programs: 20 } as const;

export const sameColumn = (a: TraceColumn, b: TraceColumn) => a.method === b.method && a.text === b.text;

// ── strict readers (a spec kept on this device is data: anything malformed is refused whole, and the automatic table returns) ──

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f<>]/;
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
    if (typeof c.text !== "string" || c.text.length > TRACE_SPEC_LIMITS.text || !COLUMN_TEXT.test(c.text)) return null;
    if (c.title !== undefined && !okTitle(c.title)) return null;
    const col: TraceColumn = { method: c.method, text: c.text, on: c.on, ...(c.title !== undefined ? { title: c.title as string } : {}) };
    if (columns.some(x => sameColumn(x, col))) return null;
    columns.push(col);
  }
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
