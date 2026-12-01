// WL — the SQL editor's exercise: its config (read strictly) and its goals.
//
// The learner's script always runs on a FRESH copy of the training database, so what the editor shows depends only on what is
// written in it — writing the same INSERT twice does not insert twice. A goal compares what the learner's script DID (its rows, a
// table after it, the statement tree) with what the authored answer does on the same fresh database; never the text itself.
import { freshChequeDb } from "./chequeDb.build";
import { runScript, tableSnapshot, type Database, type Raw, type RunResult } from "./engine";
import { AGGREGATES, parseScript, statementExprs, walkExpr, type Statement } from "./parser";
import { isObj, isStr, isText, onlyKeys, optional, readFrame, readGoals, type ExerciseFrame } from "../exercise";

export const SQL_FEATURES = ["where", "orderBy", "groupBy", "having", "join", "leftJoin", "distinct", "top", "like", "between", "in", "isNull", "and", "or",
  "count", "sum", "avg", "min", "max", "param", "insert", "update", "delete", "create", "alias"] as const;
export type SqlFeature = (typeof SQL_FEATURES)[number];

export type SqlGoal = { label: string } & (
  | { check: "result"; expected: string; ordered?: boolean; columns?: boolean }
  | { check: "table"; table: string; expected: string }
  | { check: "uses"; feature: SqlFeature }
  | { check: "refused"; because?: string }
  | { check: "runs" }
);
/** «حقن SQL»: the query is built by pasting what the user typed into a template — the lesson shows why that is dangerous. */
export type SqlInject = { label: string; template: string; value: string };
export type SqlConfig = ExerciseFrame & { starter: string; goals: SqlGoal[]; solution?: string; inject?: SqlInject; schema: boolean };

export const SQL_MAX = 4000;

export function readSqlConfig(config: unknown): SqlConfig | null {
  if (!isObj(config) || !onlyKeys(config, ["mode", "intro", "hints", "starter", "goals", "solution", "inject", "schema"])) return null;
  const frame = readFrame(config);
  if (!frame || !isText(config.starter, SQL_MAX) || !optional(config.solution, (v): v is string => isText(v, SQL_MAX)) || !optional(config.schema, (v): v is boolean => typeof v === "boolean")) return null;
  const goals = readGoals<SqlGoal>(config, frame.mode, g => {
    const label = g.label as string;
    switch (g.check) {
      case "result": return onlyKeys(g, ["label", "check", "expected", "ordered", "columns"]) && isText(g.expected, SQL_MAX) && optional(g.ordered, (v): v is boolean => typeof v === "boolean") && optional(g.columns, (v): v is boolean => typeof v === "boolean")
        ? { label, check: "result", expected: g.expected, ...(g.ordered ? { ordered: true } : {}), ...(g.columns ? { columns: true } : {}) } : null;
      case "table": return onlyKeys(g, ["label", "check", "table", "expected"]) && isText(g.table, 60) && isText(g.expected, SQL_MAX) ? { label, check: "table", table: g.table, expected: g.expected } : null;
      case "uses": return onlyKeys(g, ["label", "check", "feature"]) && isStr(g.feature) && (SQL_FEATURES as readonly string[]).includes(g.feature) ? { label, check: "uses", feature: g.feature as SqlFeature } : null;
      case "refused": return onlyKeys(g, ["label", "check", "because"]) && optional(g.because, (v): v is string => isText(v, 80)) ? { label, check: "refused", ...(g.because ? { because: g.because as string } : {}) } : null;
      case "runs": return onlyKeys(g, ["label", "check"]) ? { label, check: "runs" } : null;
      default: return null;
    }
  });
  if (!goals) return null;
  let inject: SqlInject | undefined;
  if (config.inject !== undefined) {
    const i = config.inject;
    if (!isObj(i) || !onlyKeys(i, ["label", "template", "value"]) || !isText(i.label, 80) || !isText(i.template, 600) || !i.template.includes("{input}") || !isText(i.value, 200)) return null;
    inject = { label: i.label, template: i.template, value: i.value };
  }
  if (frame.mode === "task" && !isStr(config.solution)) return null;
  return { ...frame, starter: config.starter, goals, ...(isStr(config.solution) ? { solution: config.solution } : {}), ...(inject ? { inject } : {}), schema: config.schema !== false };
}

/** What a script uses, read from its statement tree (never from its text). */
export function featuresOf(sql: string): Set<SqlFeature> {
  const out = new Set<SqlFeature>();
  let statements: Statement[];
  try { statements = parseScript(sql); } catch { return out; }
  for (const st of statements) {
    if (st.k === "insert" || st.k === "update" || st.k === "delete" || st.k === "create") out.add(st.k);
    if (st.k === "declare") out.add("param");
    if ((st.k === "select" || st.k === "update" || st.k === "delete") && st.where) out.add("where");
    if (st.k === "select") {
      if (st.orderBy.length) out.add("orderBy");
      if (st.groupBy.length) out.add("groupBy");
      if (st.having) out.add("having");
      if (st.distinct) out.add("distinct");
      if (st.top) out.add("top");
      if (st.from.some(f => f.join === "inner" || f.join === "left")) out.add("join");
      if (st.from.some(f => f.join === "left")) out.add("leftJoin");
      if (st.items.some(i => !i.star && i.alias) || st.from.some(f => f.alias)) out.add("alias");
    }
    for (const e of statementExprs(st)) walkExpr(e, x => {
      if (x.k === "like") out.add("like");
      else if (x.k === "between") out.add("between");
      else if (x.k === "in") out.add("in");
      else if (x.k === "isnull") out.add("isNull");
      else if (x.k === "param") out.add("param");
      else if (x.k === "bin" && x.op === "AND") out.add("and");
      else if (x.k === "bin" && x.op === "OR") out.add("or");
      else if (x.k === "fn" && AGGREGATES.has(x.name)) out.add(x.name.toLowerCase() as SqlFeature);
    });
  }
  return out;
}

const cell = (v: Raw): string => (v === null ? "\u0000" : typeof v === "number" ? "n" + Math.round(v * 1e6) / 1e6 : "s" + v);
const lastRows = (r: RunResult) => { for (let i = r.results.length - 1; i >= 0; i--) { const x = r.results[i]; if (x.kind === "rows") return x; } return null; };
function sameRows(a: Raw[][], b: Raw[][], ordered: boolean): boolean {
  if (a.length !== b.length) return false;
  const x = a.map(r => r.map(cell).join("\u0001")), y = b.map(r => r.map(cell).join("\u0001"));
  if (!ordered) { x.sort(); y.sort(); }
  return x.every((v, i) => v === y[i]);
}

export type SqlRun = { result: RunResult; db: Database; goals: boolean[]; done: boolean; changedTables: string[] };
const expectedCache = new Map<string, { result: RunResult; db: Database }>();
function expectedOf(sql: string, now: string) {
  const key = now + "\u0000" + sql;
  let hit = expectedCache.get(key);
  if (!hit) {
    const db = freshChequeDb();
    hit = { result: runScript(db, sql, { now }), db };
    if (expectedCache.size > 200) expectedCache.clear();
    expectedCache.set(key, hit);
  }
  return hit;
}

/** Runs the learner's script on a fresh database and checks the goals. */
export function runSqlExercise(config: Pick<SqlConfig, "goals">, sql: string, now = "2026-01-01 08:00:00"): SqlRun {
  const db = freshChequeDb();
  const result = runScript(db, sql, { now });
  const mine = lastRows(result);
  const features = config.goals.some(g => g.check === "uses") ? featuresOf(sql) : new Set<SqlFeature>();
  const goals = config.goals.map(g => {
    switch (g.check) {
      case "runs": return !result.error && result.results.length > 0;
      case "refused": return !!result.error && (!g.because || result.error.message.includes(g.because));
      case "uses": return !result.error && features.has(g.feature);
      case "result": {
        const want = lastRows(expectedOf(g.expected, now).result);
        if (result.error || !mine || !want || mine.columns.length !== want.columns.length) return false;
        if (g.columns && !mine.columns.every((c, i) => c.toLowerCase() === want.columns[i].toLowerCase())) return false;
        return sameRows(mine.raw, want.raw, !!g.ordered);
      }
      case "table": {
        if (result.error) return false;
        const a = tableSnapshot(db, g.table, 100000), b = tableSnapshot(expectedOf(g.expected, now).db, g.table, 100000);
        return !!a && !!b && a.columns.length === b.columns.length && a.columns.every((c, i) => c.toLowerCase() === b.columns[i].toLowerCase()) && sameRows(a.rows, b.rows, false);
      }
    }
  });
  const changedTables = [...new Set(result.results.flatMap(r => (r.kind === "changed" ? [r.table] : r.kind === "done" && /^أُنشئ الجدول (\S+)/.test(r.message) ? [/^أُنشئ الجدول (\S+)/.exec(r.message)![1]] : [])))].filter(t => !!tableSnapshot(db, t, 1));
  return { result, db, goals, done: goals.length > 0 && goals.every(Boolean), changedTables };
}

/** The query «حقن SQL» builds: the template with the typed text pasted in, exactly as a careless program would. */
export const injectedSql = (inject: SqlInject, typed: string): string => inject.template.split("{input}").join(typed);
