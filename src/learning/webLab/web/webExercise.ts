// WL — the web editor's exercise: its config (read strictly) and its goals, checked on the parsed page and style sheet.
//
// A goal looks at STRUCTURE — which elements the learner wrote, their attributes and text, which CSS rule sets which property. It
// never looks at the drawn page: the preview frame has an opaque origin and cannot be read (and that is what keeps it safe).
import { isObj, isText, onlyKeys, optional, readFrame, readGoals, type ExerciseFrame } from "../exercise";
import { declarationsFor, normalizeCssValue, parseCss, type CssSheet } from "./cssParse";
import { attributeOf, inlineStyles, linksStyleSheet, lintHtml, parseHtml, queryAll, textOf, type HtmlNode, type WebFiles, type WebNote } from "./webPreview";

export type WebGoal = { label: string } & (
  | { check: "element"; selector: string; min?: number; max?: number; text?: string }
  | { check: "attribute"; selector: string; name: string; value?: string }
  | { check: "css"; selector: string; property: string; value?: string }
  | { check: "media" }
  | { check: "linked" }
  | { check: "clean" }
);
export type WebConfig = ExerciseFrame & { html: string; css?: string; fragment: boolean; goals: WebGoal[]; solution?: WebFiles; height: number };
export const WEB_MAX = 8000;

const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 200;
const isSelector = (v: unknown): v is string => isText(v, 120) && !!v.trim();
const optText = (max: number) => (v: unknown): v is string => isText(v, max);

export function readWebConfig(config: unknown): WebConfig | null {
  if (!isObj(config) || !onlyKeys(config, ["mode", "intro", "hints", "html", "css", "fragment", "goals", "solution", "height"])) return null;
  const frame = readFrame(config);
  if (!frame || !isText(config.html, WEB_MAX) || !optional(config.css, optText(WEB_MAX)) || !optional(config.fragment, (v): v is boolean => typeof v === "boolean")) return null;
  if (!optional(config.height, (v): v is number => Number.isInteger(v) && (v as number) >= 120 && (v as number) <= 700)) return null;
  const goals = readGoals<WebGoal>(config, frame.mode, g => {
    const label = g.label as string;
    switch (g.check) {
      case "element": return onlyKeys(g, ["label", "check", "selector", "min", "max", "text"]) && isSelector(g.selector) && optional(g.min, isCount) && optional(g.max, isCount) && optional(g.text, optText(200))
        ? { label, check: "element", selector: g.selector, ...(g.min !== undefined ? { min: g.min } : {}), ...(g.max !== undefined ? { max: g.max } : {}), ...(g.text !== undefined ? { text: g.text as string } : {}) } : null;
      case "attribute": return onlyKeys(g, ["label", "check", "selector", "name", "value"]) && isSelector(g.selector) && isText(g.name, 40) && optional(g.value, optText(200))
        ? { label, check: "attribute", selector: g.selector, name: g.name, ...(g.value !== undefined ? { value: g.value as string } : {}) } : null;
      case "css": return onlyKeys(g, ["label", "check", "selector", "property", "value"]) && isSelector(g.selector) && isText(g.property, 40) && optional(g.value, optText(120))
        ? { label, check: "css", selector: g.selector, property: g.property, ...(g.value !== undefined ? { value: g.value as string } : {}) } : null;
      case "media": case "linked": case "clean": return onlyKeys(g, ["label", "check"]) ? { label, check: g.check } : null;
      default: return null;
    }
  });
  if (!goals) return null;
  let solution: WebFiles | undefined;
  if (config.solution !== undefined) {
    const s = config.solution;
    if (!isObj(s) || !onlyKeys(s, ["html", "css"]) || !isText(s.html, WEB_MAX) || !optional(s.css, optText(WEB_MAX))) return null;
    solution = { html: s.html, css: (s.css as string | undefined) ?? "" };
  }
  if (frame.mode === "task" && !solution) return null;
  return { ...frame, html: config.html, ...(config.css !== undefined ? { css: config.css as string } : {}), fragment: config.fragment === true, goals, ...(solution ? { solution } : {}), height: (config.height as number | undefined) ?? 260 };
}

export type WebRun = { notes: WebNote[]; goals: boolean[]; done: boolean; doc: HtmlNode; sheet: CssSheet };
/** Reads the learner's files: what to tell them about their HTML and CSS, and which goals hold. */
export function runWebExercise(config: Pick<WebConfig, "goals" | "fragment">, files: WebFiles): WebRun {
  const doc = parseHtml(files.html);
  const linked = linksStyleSheet(doc);
  // the rules that reach the page: the <style> elements, and style.css when the page links it
  const sheet = parseCss(inlineStyles(doc) + "\n" + (linked ? files.css : ""));
  const fileSheet = parseCss(files.css);
  const notes: WebNote[] = [
    ...lintHtml(files.html, { fragment: config.fragment }),
    ...fileSheet.issues.map(i => ({ ...i, message: "style.css — " + i.message })),
    ...parseCss(inlineStyles(doc)).issues.map(i => ({ ...i, line: 0, message: "<style> — " + i.message })),
  ];
  const clean = !notes.some(n => n.level === "error");
  const goals = config.goals.map(g => {
    switch (g.check) {
      case "element": {
        let found = queryAll(doc, g.selector);
        if (g.text !== undefined) found = found.filter(n => textOf(n).includes(g.text!));
        return found.length >= (g.min ?? 1) && (g.max === undefined || found.length <= g.max);
      }
      case "attribute": {
        const found = queryAll(doc, g.selector);
        return found.length > 0 && found.every(n => { const v = attributeOf(n, g.name); return v !== undefined && (g.value === undefined ? true : v.trim().toLowerCase() === g.value.trim().toLowerCase()); });
      }
      case "css": {
        const ds = declarationsFor(sheet, g.selector, g.property);
        return ds.length > 0 && (g.value === undefined || normalizeCssValue(ds[ds.length - 1].value) === normalizeCssValue(g.value));
      }
      case "media": return sheet.rules.some(r => !!r.media && r.declarations.length > 0);
      case "linked": return linked;
      case "clean": return clean;
    }
  });
  return { notes, goals, done: goals.length > 0 && goals.every(Boolean), doc, sheet };
}
