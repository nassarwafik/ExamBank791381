import { DS_LIMITS, readDsTrace, type DsTrace } from "../learning/activities/ds";
import type { InputUse } from "./csharpToolRun";

// Visual lab V3 (docs/enterprise-csharp-visual-lab-plan.md §11) — the teacher's «تشغيل مرئي»: what the on-device lab's trace recorder
// (tools/csharp-lab/Tracer.cs, phase V2) returns, read STRICTLY into the very shape the course's «تتبّع البرنامج على مبنى المعطيات»
// draws (src/learning/activities/ds.ts → DsTraceView). Nothing new is drawn; nothing is guessed.
//   • The recorder's steps go through the course's own reader (readDsTrace), with the lab's limits for the program and the trace
//     (5000 steps — owner decision, plan §7); everything else is checked exactly as for the course's traces.
//   • What the drawing cannot hold is CLIPPED, and the result says so (`clipped`): a text past 80 characters, more than 40 items in a
//     structure, more than 40 frames (the newest are kept), 30 variables, 80 objects (a reference to a dropped object then shows «…»).
//   • Anything unreadable → no trace (the editor says it could not show the steps) — never a partial guess.
//   • V5: the run is recorded RICH (refs, arrays, C#'s collections, pointers — read with the course reader's `rich`); a reference to an
//     object dropped for space becomes a plain value (its text stays), and the result says so.
// Light (no React): the editor imports it.

export const LAB_TRACE_LIMITS = { steps: 5000, lines: 1000 } as const;
export type LabTraceStatus = "success" | "compile-error" | "runtime-error" | "output-limit" | "step-limit" | "timeout" | "trace-unsupported" | "internal-error";
/** Visual lab V4: `inside` = «اكشف الداخل» (the book's Stack<T> / Queue<T> recorded as objects with their Node<T> chain). */
/** V24: `watch` — the expression columns to evaluate in C# while recording (at most 12, each its method and its text). */
export type LabTraceOptions = { inside?: boolean; watch?: { method: string; text: string }[] };
/** CE8c / CE8d (§18), from the lab on this device only: `input` — how the recorded program used its input; `compileMs` / `runMs` — how
 *  long compiling took, and running with every step recorded. */
export type LabTraceResult = { status: LabTraceStatus; stdout: string; stderr: string; trace: DsTrace | null; clipped: boolean; input?: InputUse; compileMs?: number; runMs?: number };

const STATUSES: ReadonlySet<string> = new Set(["success", "compile-error", "runtime-error", "output-limit", "step-limit", "timeout", "trace-unsupported", "internal-error"]);
const ELLIPSIS = "…";
type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function readLabTrace(raw: unknown, source: string, stdin: string): LabTraceResult {
  const r = rec(raw);
  const status = (STATUSES.has(str(r.status)) ? str(r.status) : "internal-error") as LabTraceStatus;
  const base = { status, stdout: str(r.stdout), stderr: str(r.stderr), trace: null, clipped: false };
  if (!Array.isArray(r.steps) || r.steps.length === 0) return base;
  let clipped = false;
  const clip = (s: unknown): unknown => {
    if (typeof s !== "string") return s;
    if (s.length <= DS_LIMITS.text) return s;
    clipped = true;
    return s.slice(0, DS_LIMITS.text - 1) + ELLIPSIS;
  };
  const clipList = (items: unknown, max: number): unknown => {
    if (!Array.isArray(items)) return items;
    const list = items.length > max ? (clipped = true, [...items.slice(0, max - 1), ELLIPSIS]) : items;
    return list.map(clip);
  };
  // `dropped`: objects left out for space (past DS_LIMITS.objs). A reference to one of THEM shows «…» / ends the drawn chain; a
  // reference to an object that was never there is left as it is, so the course's reader refuses the trace.
  const val = (v: unknown, dropped: Set<number>): unknown => {
    const o = rec(v);
    if (o.t === "v") return { t: "v", s: clip(o.s) };
    if (o.t === "arr") return { t: "arr", items: clipList(o.items, DS_LIMITS.items) };
    if (o.t === "ref" && typeof o.id === "number" && dropped.has(o.id)) { clipped = true; return { t: "v", s: ELLIPSIS }; }
    if (o.t === "rec") return { t: "rec", type: clip(o.type), fields: pairs(o.fields, dropped) };   // V11: a struct's fields, clipped alike
    return v;
  };
  const pairs = (list: unknown, dropped: Set<number>): unknown => {   // (val and pairs call each other: a struct's fields are pairs)
    if (!Array.isArray(list)) return list;
    const kept = list.length > DS_LIMITS.vars ? (clipped = true, list.slice(0, DS_LIMITS.vars)) : list;
    return kept.map(p => (Array.isArray(p) && p.length === 2 ? [clip(p[0]), val(p[1], dropped)] : p));
  };
  const link = (id: unknown, dropped: Set<number>) => (typeof id === "number" && dropped.has(id) ? (clipped = true, null) : id);
  // V5: `refs` stays the length of its (clipped) items; a reference to a dropped object becomes null (a plain value)
  const clipRefs = (refs: unknown, items: unknown, dropped: Set<number>): unknown => {
    if (!Array.isArray(refs)) return refs;
    const kept = Array.isArray(items) && items.length > DS_LIMITS.items && refs.length === items.length ? [...refs.slice(0, DS_LIMITS.items - 1), null] : refs;
    return kept.map(r => link(r, dropped));
  };
  const withRefs = (x: Rec, dropped: Set<number>) => (x.refs === undefined ? {} : { refs: clipRefs(x.refs, x.items, dropped) });
  const withRef = (x: Rec, dropped: Set<number>) => {
    if (x.ref === undefined) return {};
    const r = link(x.ref, dropped);
    return r === null ? {} : { ref: r };
  };

  let out = "";
  const steps = r.steps.map(sRaw => {
    const s = rec(sRaw);
    const objsRaw = Array.isArray(s.objs) ? s.objs : [];
    const objsKept = objsRaw.length > DS_LIMITS.objs ? (clipped = true, objsRaw.slice(0, DS_LIMITS.objs)) : objsRaw;
    const dropped = new Set(objsRaw.slice(objsKept.length).map(o => rec(o).id).filter((id): id is number => typeof id === "number"));
    const framesRaw = Array.isArray(s.frames) ? s.frames : [];
    const framesKept = framesRaw.length > DS_LIMITS.frames ? (clipped = true, framesRaw.slice(framesRaw.length - DS_LIMITS.frames)) : framesRaw;
    const frames = framesKept.map(f => { const fr = rec(f); return { name: clip(fr.name), vars: pairs(fr.vars, dropped), ...(fr.call !== undefined ? { call: fr.call } : {}), ...(fr.from !== undefined ? { from: fr.from } : {}),
      // V9: the types stay aligned with the (clipped) variables
      ...(Array.isArray(fr.types) ? { types: fr.types.slice(0, DS_LIMITS.vars).map(t => (typeof t === "string" ? clip(t) : t)) } : {}),
      // V24: the expression columns' values, each clipped like any value
      ...(fr.w !== undefined ? { w: Array.isArray(fr.w) ? fr.w.map(x => (Array.isArray(x) && rec(x[1]).t === "v" ? [x[0], { ...rec(x[1]), s: clip(rec(x[1]).s) }] : x)) : fr.w } : {}) }; });
    const objs = objsKept.map(o => {
      const x = rec(o);
      if (x.k === "stack" || x.k === "queue") return { ...x, items: clipList(x.items, DS_LIMITS.items), ...withRefs(x, dropped) };
      if (x.k === "array" || x.k === "set") return { ...x, type: clip(x.type), items: clipList(x.items, DS_LIMITS.items), ...withRefs(x, dropped) };
      if (x.k === "grid") return { ...x, type: clip(x.type), rows: Array.isArray(x.rows) ? (x.rows.length > 20 ? (clipped = true, x.rows.slice(0, 20)) : x.rows).map(r => clipList(r, 20)) : x.rows };
      if (x.k === "map") return { ...x, type: clip(x.type), keys: clipList(x.keys, DS_LIMITS.items), items: clipList(x.items, DS_LIMITS.items), ...withRefs(x, dropped) };
      if (x.k === "node") { const { ref: _ref, ...rest } = x; return { ...rest, v: clip(x.v), next: link(x.next, dropped), ...withRef(x, dropped) }; }
      if (x.k === "bin") { const { ref: _ref, ...rest } = x; return { ...rest, v: clip(x.v), l: link(x.l, dropped), r: link(x.r, dropped), ...withRef(x, dropped) }; }
      if (x.k === "obj") return { ...x, type: clip(x.type), fields: pairs(x.fields, dropped) };
      return x;
    });
    // V11: the static fields, type by type (at most 10 types; their values clipped as a frame's)
    const statics = Array.isArray(s.statics) ? (s.statics.length > 10 ? (clipped = true, s.statics.slice(0, 10)) : s.statics)
      .map(t => { const x = rec(t); return { name: clip(x.name), vars: pairs(x.vars, dropped) }; }) : undefined;
    const printed = str(s.out);
    if (printed.length > out.length) out = printed;
    const line = typeof s.line === "number" && s.line >= 0 ? s.line : -1;
    return { l: line, n: str(s.note).slice(0, 600), f: frames, h: objs, o: printed.length, ...(s.error === true ? { e: true } : {}), ...(s.pause === true ? { p: true } : {}), ...(s.ret !== undefined ? { r: clip(s.ret) } : {}),
      // V9: the expressions' values (at most 12, each text clipped)
      ...(Array.isArray(s.evals) ? { x: s.evals.slice(0, 12).map(p => (Array.isArray(p) ? [clip(p[0]), clip(p[1])] : p)) } : {}),
      ...(statics ? { s: statics } : {}) };
  });
  // every step's output must be a prefix of the last one (the course reader checks offsets into ONE output)
  const consistent = r.steps.every(sRaw => out.startsWith(str(rec(sRaw).out)));
  const pointers = Array.isArray(r.pointers) ? r.pointers : undefined;
  const digits = Array.isArray(r.digits) ? r.digits : undefined;   // V9
  // V12: the call sites — an argument's text clipped like any value; more than 300 are cut to 300 (said)
  const calls = Array.isArray(r.calls) ? (r.calls.length > 300 ? (clipped = true, r.calls.slice(0, 300)) : r.calls)
    .map(x => (Array.isArray(x) && Array.isArray(x[3]) ? [x[0], x[1], x[2], x[3].map(p => (Array.isArray(p) ? [p[0], p[1], clip(p[2]), p[3]] : p))] : x)) : undefined;
  const watch = Array.isArray(r.watch) ? r.watch : undefined;   // V24
  const trace = consistent ? readDsTrace({ code: source, ...(stdin ? { stdin } : {}), out, steps, ...(pointers ? { pointers } : {}), ...(digits ? { digits } : {}), ...(calls ? { calls } : {}), ...(watch ? { watch } : {}) }, LAB_TRACE_LIMITS, true) : null;
  return { ...base, trace, clipped: clipped && !!trace };
}
