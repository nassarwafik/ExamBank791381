// WL — the XML editor's exercise: its config (read strictly) and its goals, checked on the parsed tree.
import { isObj, isStr, isText, onlyKeys, optional, readFrame, readGoals, type ExerciseFrame } from "../exercise";
import { elementsAt, ownText, parseXml, xmlRecords, type XmlResult } from "./xmlParse";

export type XmlGoal = { label: string } & (
  | { check: "wellFormed" }
  | { check: "root"; name: string }
  | { check: "count"; path: string; min?: number; max?: number }
  | { check: "attribute"; path: string; name: string; value?: string }
  | { check: "text"; path: string; value?: string }
  | { check: "records"; min?: number; columns?: string[] }
  | { check: "declaration" }
);
export type XmlConfig = ExerciseFrame & { starter: string; goals: XmlGoal[]; solution?: string };
export const XML_MAX = 6000;

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 500;
const isPath = (v: unknown): v is string => isText(v, 200) && /^[^\s/]+(\/[^\s/]+)*$/.test(v);

export function readXmlConfig(config: unknown): XmlConfig | null {
  if (!isObj(config) || !onlyKeys(config, ["mode", "intro", "hints", "starter", "goals", "solution"])) return null;
  const frame = readFrame(config);
  if (!frame || !isText(config.starter, XML_MAX) || !optional(config.solution, (v): v is string => isText(v, XML_MAX))) return null;
  const goals = readGoals<XmlGoal>(config, frame.mode, g => {
    const label = g.label as string;
    switch (g.check) {
      case "wellFormed": case "declaration": return onlyKeys(g, ["label", "check"]) ? { label, check: g.check } : null;
      case "root": return onlyKeys(g, ["label", "check", "name"]) && isText(g.name, 60) ? { label, check: "root", name: g.name } : null;
      case "count": return onlyKeys(g, ["label", "check", "path", "min", "max"]) && isPath(g.path) && optional(g.min, isCount) && optional(g.max, isCount)
        ? { label, check: "count", path: g.path, ...(g.min !== undefined ? { min: g.min } : {}), ...(g.max !== undefined ? { max: g.max } : {}) } : null;
      case "attribute": return onlyKeys(g, ["label", "check", "path", "name", "value"]) && isPath(g.path) && isText(g.name, 60) && optional(g.value, (v): v is string => isText(v, 200))
        ? { label, check: "attribute", path: g.path, name: g.name, ...(g.value !== undefined ? { value: g.value as string } : {}) } : null;
      case "text": return onlyKeys(g, ["label", "check", "path", "value"]) && isPath(g.path) && optional(g.value, (v): v is string => isText(v, 200))
        ? { label, check: "text", path: g.path, ...(g.value !== undefined ? { value: g.value as string } : {}) } : null;
      case "records": return onlyKeys(g, ["label", "check", "min", "columns"]) && optional(g.min, isCount) && optional(g.columns, (v): v is string[] => Array.isArray(v) && v.length <= 12 && v.every(c => isText(c, 60)))
        ? { label, check: "records", ...(g.min !== undefined ? { min: g.min } : {}), ...(g.columns ? { columns: g.columns as string[] } : {}) } : null;
      default: return null;
    }
  });
  if (!goals || (frame.mode === "task" && !isStr(config.solution))) return null;
  return { ...frame, starter: config.starter, goals, ...(isStr(config.solution) ? { solution: config.solution } : {}) };
}

export type XmlRun = { result: XmlResult; goals: boolean[]; done: boolean };
export function runXmlExercise(config: Pick<XmlConfig, "goals">, text: string): XmlRun {
  const result = parseXml(text);
  const goals = config.goals.map(g => {
    if (!result.ok) return false;
    const root = result.root;
    switch (g.check) {
      case "wellFormed": return true;
      case "declaration": return result.declaration;
      case "root": return root.name === g.name;
      case "count": { const n = elementsAt(root, g.path).length; return n >= (g.min ?? 1) && (g.max === undefined || n <= g.max); }
      case "attribute": { const els = elementsAt(root, g.path); return els.length > 0 && els.every(el => { const a = el.attributes.find(x => x.name === g.name); return !!a && (g.value === undefined || a.value.trim() === g.value); }); }
      case "text": { const els = elementsAt(root, g.path); return els.length > 0 && (g.value === undefined ? els.every(el => ownText(el) !== "") : els.some(el => ownText(el) === g.value)); }
      case "records": { const t = xmlRecords(root); return !!t && t.rows.length >= (g.min ?? 1) && (!g.columns || g.columns.every(c => t.columns.includes(c))); }
    }
  });
  return { result, goals, done: goals.length > 0 && goals.every(Boolean) };
}
