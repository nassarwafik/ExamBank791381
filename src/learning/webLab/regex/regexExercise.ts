// WL-V — the «محاكي Regex» exercise: its config (read strictly, like the other editors) and its goals.
//
// example — a pattern and some values to try; the learner changes both freely.
// task    — the learner writes the pattern; goals list values it must ACCEPT and values it must REJECT. «Accept» is what C#'s
//           Regex.IsMatch and JavaScript's RegExp.test say: a match somewhere in the value. That is why a pattern without ^ … $
//           accepts «1234567890» for nine digits — and the lesson is to anchor it.
import { isObj, isStr, isText, onlyKeys, optional, readFrame, readGoals, type ExerciseFrame } from "../exercise";
import { parseRegex, REGEX_PATTERN_MAX, REGEX_VALUE_MAX, testValues, type RegexError, type RegexLine } from "./regexEngine";

export type RegexGoal = { label: string; check: "accepts" | "rejects"; values: string[] };
export type RegexConfig = ExerciseFrame & { pattern: string; samples: string[]; goals: RegexGoal[]; solution?: string };
export const REGEX_SAMPLES_MAX = 12;

const isValue = (v: unknown): v is string => isText(v, REGEX_VALUE_MAX) && !v.includes("\n");
const isValues = (v: unknown, min: number): v is string[] => Array.isArray(v) && v.length >= min && v.length <= REGEX_SAMPLES_MAX && v.every(isValue);
const isPattern = (v: unknown): v is string => isText(v, REGEX_PATTERN_MAX) && !v.includes("\n");

export function readRegexConfig(config: unknown): RegexConfig | null {
  if (!isObj(config) || !onlyKeys(config, ["mode", "intro", "hints", "pattern", "samples", "goals", "solution"])) return null;
  const frame = readFrame(config);
  if (!frame || !isPattern(config.pattern) || !optional(config.solution, isPattern)) return null;
  const samples = config.samples === undefined ? [] : config.samples;
  if (!isValues(samples, 0) || (frame.mode === "example" && !samples.length)) return null;
  const goals = readGoals<RegexGoal>(config, frame.mode, g =>
    onlyKeys(g, ["label", "check", "values"]) && (g.check === "accepts" || g.check === "rejects") && isValues(g.values, 1)
      ? { label: g.label as string, check: g.check, values: g.values } : null);
  if (!goals || (frame.mode === "task" && !isStr(config.solution))) return null;
  return { ...frame, pattern: config.pattern, samples, goals, ...(isStr(config.solution) ? { solution: config.solution } : {}) };
}

export type RegexRun = { error?: RegexError; lines: RegexLine[]; goalLines: RegexLine[][]; goals: boolean[]; done: boolean };
/** The pattern on the sample values and on every goal's values. */
export function runRegexExercise(config: Pick<RegexConfig, "goals">, pattern: string, samples: string[]): RegexRun {
  const parsed = parseRegex(pattern);
  if (!parsed.ok) return { error: parsed.error, lines: [], goalLines: config.goals.map(() => []), goals: config.goals.map(() => false), done: false };
  const lines = testValues(parsed.node, samples);
  const goalLines = config.goals.map(g => testValues(parsed.node, g.values));
  const goals = config.goals.map((g, i) => goalLines[i].every(l => !l.slow && (g.check === "accepts" ? !!l.match : !l.match)));
  return { lines, goalLines, goals, done: goals.length > 0 && goals.every(Boolean) };
}
