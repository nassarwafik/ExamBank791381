// Study Practice Strength — WHICH in-page exercises can earn a study point, and the answer key each one is judged
// against. This is the ONE eligibility rule, shared by the Reader (to show the page's study bar and to report an
// attempt) and by the server index generator (scripts/build-learning-study-index.mjs → api/src/data/learning-study/
// <courseId>.json), so the client and the server always agree on the set of eligible activity ids.
//
// Eligible (the platform can PROVE the answer automatically):
//   • `practice` multipleChoice with at least one `correct: true` option   → key: the correct option ids
//   • `practice` trueFalse with an `answer`                                 → key: the boolean
//   • `practice` shortInput with a non-empty `answer`                       → key: the normalized text
//   • `practice-table` (every select cell carries its expected choice)      → key: every select cell's choice
//   • `practice` wordBank / matching / ordering / classify with their key   → key: answers / pairs / order / assign
//   • `simulation` / `automaton-design` v1 (AUTO-A3) with a task and a reference machine → key: { rules, reference }; the SERVER
//     judges the learner's machine by language equivalence (api/src/lib/learning-automaton-design.js);
//   • `simulation` / `network-lab` v1 (791381s Phase 8B) with a topology and checks → key: { topology, checks }; the SERVER
//     replays the learner's actions and every check must pass (api/src/lib/learning-lab.js). It may opt out with
//     `studyEligible: false` like any practice block (checked, never counted).
//   • `exam-item` (791381s Phase 8D) → key: { itemId }. Judged by the official grader on its own route
//     (/api/learning-exam-item/…/check): completed only when EVERY question of the item is answered right; a wrong answer shows
//     the explanation, which marks the item revealed (a later full-marks check is answered, never counted — as reveal mode).
// NOT eligible (deferred or not auto-provable): `practice` fillBlank (no interactive answering surface in the Reader
// yet), the browser-engine CLI simulator exercises (`cli-terminal`) (their goal checking runs in the browser engine only — no server verification yet),
// diagrams / animations / guided activities, open or reflective prompts, and every reading block.
//
// IDENTITY: the activity id is the block's own id, which the content validator guarantees unique per course and
// which the authoring contract treats as stable (renaming a block id is a content change, never a cosmetic one).
import { isNetworkLabBlock, NETWORK_LAB_VERSION, isAutomatonDesignBlock, isMachineDesignBlock, MACHINE_DESIGN_VERSION, isNetworkBuildBlock, NETWORK_BUILD_VERSION, isServerJudgedSimulation, AUTOMATON_DESIGN_VERSION, type ContentBlock, type ContentPage, type PracticeQuestion, type PracticeTableBlock, type SimulationBlock } from "../content/types";

/** Decision Q10 (899371 plan §18): Arabic-Indic «٠–٩» and Persian «۰–۹» digits and the Arabic decimal separator «٫» read as «0–9» / «.». */
export const foldArabicDigits = (s: string): string =>
  s.replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0)).replace(/\u066B/g, ".");
/** The normalization shared with the local evaluator (src/learning/practice/evaluator.ts) and the server. */
export const normalizeStudyText = (s: string): string => foldArabicDigits(String(s ?? "")).trim().toLocaleLowerCase("ar").replace(/\s+/g, " ");

export type StudyActivityKey =
  | { kind: "multipleChoice"; correct: string[] }
  | { kind: "trueFalse"; answer: boolean }
  | { kind: "shortInput"; answer: string; accept?: string[] }
  | { kind: "practice-table"; cells: Record<string, string> }
  | { kind: "wordBank"; answers: Record<string, string> }
  | { kind: "matching"; pairs: Record<string, string> }
  | { kind: "ordering"; order: string[] }
  | { kind: "classify"; assign: Record<string, string> }
  | { kind: "network-lab"; topology: Record<string, unknown>; checks: Record<string, unknown>[] }
  | { kind: "automaton-design"; rules: { machine: string; alphabet: string[]; maxStates?: number; complete?: boolean }; reference: Record<string, unknown> }
  | { kind: "machine-design"; rules: { machine: string; alphabet: string[]; maxStates?: number; mode?: string; leftEnd?: boolean; maxLength?: number }; reference: Record<string, unknown>; words?: string[] }
  | { kind: "network-build"; rules: { kinds: string[]; lab?: true }; reference: Record<string, unknown>; checks: Record<string, unknown>[] }
  | { kind: "exam-item"; itemId: string };

export interface StudyActivitySpec { activityId: string; key: StudyActivityKey; }

/** The key of one `practice` question when it is eligible, else null. Pure. */
export function practiceQuestionKey(question: PracticeQuestion): StudyActivityKey | null {
  switch (question.kind) {
    case "multipleChoice": {
      const correct = question.options.filter(o => o.correct === true).map(o => o.id);
      return correct.length > 0 ? { kind: "multipleChoice", correct } : null;
    }
    case "trueFalse":
      return typeof question.answer === "boolean" ? { kind: "trueFalse", answer: question.answer } : null;
    case "shortInput": {
      const answer = typeof question.answer === "string" ? normalizeStudyText(question.answer) : "";
      if (!answer) return null;
      // BGB1 — other right spellings, normalised the same way; absent (as before) when the question names none.
      const accept = [...new Set((question.accept ?? []).map(a => (typeof a === "string" ? normalizeStudyText(a) : "")))].filter(a => a && a !== answer);
      return accept.length ? { kind: "shortInput", answer, accept } : { kind: "shortInput", answer };
    }
    case "wordBank":
      return question.answers && Object.keys(question.answers).length > 0 ? { kind: "wordBank", answers: { ...question.answers } } : null;
    case "matching":
      return question.pairs && Object.keys(question.pairs).length > 0 ? { kind: "matching", pairs: { ...question.pairs } } : null;
    case "ordering":
      return question.order && question.order.length > 0 ? { kind: "ordering", order: [...question.order] } : null;
    case "classify":
      return question.assign && Object.keys(question.assign).length > 0 ? { kind: "classify", assign: { ...question.assign } } : null;
    default:
      return null;                                   // fillBlank: no interactive surface yet → never a study point
  }
}

/** The key of a `practice-table` (its select cells by "row:col"), or null when it has no select cell or a cell carries no
 *  key (a served body, L.6b: the server holds the key). Pure. */
export function practiceTableKey(block: PracticeTableBlock): StudyActivityKey | null {
  const cells: Record<string, string> = {};
  let keyless = false;
  block.rows.forEach((row, r) => row.forEach((cell, c) => {
    if (typeof cell === "string" || cell.kind !== "select") return;
    if (typeof cell.key === "string") cells[r + ":" + c] = cell.key; else keyless = true;
  }));
  return !keyless && Object.keys(cells).length > 0 ? { kind: "practice-table", cells } : null;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** The key of a network lab (v1, a topology object and at least one check), or null — e.g. a served body (the checks stayed on the
 *  server) or another version. Structural only: the simulator itself judges the topology and the checks (fail closed). Pure. */
export function networkLabKey(block: SimulationBlock): StudyActivityKey | null {
  if (!isNetworkLabBlock(block) || block.version !== NETWORK_LAB_VERSION || !isPlainObject(block.config)) return null;
  const { topology, checks } = block.config as { topology?: unknown; checks?: unknown };
  if (!isPlainObject(topology) || !Array.isArray(checks) || checks.length === 0 || !checks.every(isPlainObject)) return null;
  return { kind: "network-lab", topology, checks: checks as Record<string, unknown>[] };
}

/** AUTO-A3 — the key of a «صمّم الآلة» exercise (v1, a task and a reference machine), or null — e.g. a served body (the reference
 *  stayed on the server) or another version. Structural only: the server judge reads the rules and the reference (fail closed). */
export function automatonDesignKey(block: SimulationBlock): StudyActivityKey | null {
  if (!isAutomatonDesignBlock(block) || block.version !== AUTOMATON_DESIGN_VERSION || !isPlainObject(block.config)) return null;
  const { task, reference } = block.config as { task?: unknown; reference?: unknown };
  if (!isPlainObject(task) || !isPlainObject(reference) || typeof task.machine !== "string" || !Array.isArray(task.alphabet)) return null;
  const rules: { machine: string; alphabet: string[]; maxStates?: number; complete?: boolean } = { machine: task.machine, alphabet: (task.alphabet as unknown[]).map(String) };
  if (typeof task.maxStates === "number") rules.maxStates = task.maxStates;
  if (typeof task.complete === "boolean") rules.complete = task.complete;
  return { kind: "automaton-design", rules, reference };
}

/** AUTO-A10 — the key of a push-down / Turing machine «صمّم الآلة» exercise (v1, a task and a reference machine), or null. Structural
 *  only: the server judge reads the rules and the reference (fail closed). */
export function machineDesignKey(block: SimulationBlock): StudyActivityKey | null {
  if (!isMachineDesignBlock(block) || block.version !== MACHINE_DESIGN_VERSION || !isPlainObject(block.config)) return null;
  const { task, reference } = block.config as { task?: unknown; reference?: unknown };
  if (!isPlainObject(task) || !isPlainObject(reference) || typeof task.machine !== "string" || !Array.isArray(task.alphabet)) return null;
  const rules: { machine: string; alphabet: string[]; maxStates?: number; mode?: string; leftEnd?: boolean; maxLength?: number } = { machine: task.machine, alphabet: (task.alphabet as unknown[]).map(String) };
  if (typeof task.maxStates === "number") rules.maxStates = task.maxStates;
  if (typeof task.mode === "string") rules.mode = task.mode;
  if (task.leftEnd === true) rules.leftEnd = true;
  if (typeof task.maxLength === "number") rules.maxLength = task.maxLength;
  // EDU-13 — the judge also runs the page's example words and the author's private longer words, whatever their length
  const { probes } = block.config as { probes?: unknown };
  const examples = isPlainObject(task.examples) ? task.examples : {};
  const listed = [examples.accept, examples.reject, examples.compute, probes].flatMap(v => (Array.isArray(v) ? (v as unknown[]) : []));
  const words = [...new Set(listed.map(w => String(isPlainObject(w) ? w.word : w)))];
  return { kind: "machine-design", rules, reference, ...(words.length ? { words } : {}) };
}

/** «ابنِ الشبكة» — the key of a build-the-network exercise (v1: the offered kinds, the checks and the solution's network as the reference
 *  the server verifies the checks against), or null — e.g. a served body (the checks stayed on the server). Structural only. Pure. */
export function networkBuildKey(block: SimulationBlock): StudyActivityKey | null {
  if (!isNetworkBuildBlock(block) || block.version !== NETWORK_BUILD_VERSION || !isPlainObject(block.config)) return null;
  const { task, checks, solution } = block.config as { task?: unknown; checks?: unknown; solution?: unknown };
  if (!isPlainObject(task) || !Array.isArray(task.kinds) || !Array.isArray(checks) || checks.length === 0 || !checks.every(isPlainObject)) return null;
  if (!isPlainObject(solution) || !isPlainObject(solution.config)) return null;
  return { kind: "network-build", rules: { kinds: (task.kinds as unknown[]).map(String), ...(task.lab === true ? { lab: true as const } : {}) }, reference: solution.config, checks: checks as Record<string, unknown>[] };
}

/** The key of a server-judged simulation (a network lab, a «صمّم الآلة» or an «ابنِ الشبكة» exercise), or null. Pure. */
export function serverSimulationKey(block: SimulationBlock): StudyActivityKey | null {
  return isNetworkLabBlock(block) ? networkLabKey(block) : isAutomatonDesignBlock(block) ? automatonDesignKey(block) : isMachineDesignBlock(block) ? machineDesignKey(block) : isNetworkBuildBlock(block) ? networkBuildKey(block) : null;
}

/** The eligible activity of one block, or null. Pure.
 *  A practice-capable block may explicitly opt OUT with `studyEligible: false` (local self-check only): it stays
 *  interactive in the Reader but never earns a study point. This is generic — no page id is ever special-cased. */
export function studyActivityOf(block: ContentBlock): StudyActivitySpec | null {
  if (block.type === "practice") { if (block.studyEligible === false) return null; const key = practiceQuestionKey(block.question); return key ? { activityId: block.id, key } : null; }
  if (block.type === "practice-table") { if (block.studyEligible === false) return null; const key = practiceTableKey(block); return key ? { activityId: block.id, key } : null; }
  if (isServerJudgedSimulation(block)) { if (block.studyEligible === false) return null; const key = serverSimulationKey(block); return key ? { activityId: block.id, key } : null; }
  if (block.type === "exam-item") return typeof block.itemId === "string" && block.itemId ? { activityId: block.id, key: { kind: "exam-item", itemId: block.itemId } } : null;
  return null;
}

/** Every eligible activity of a page, in authored order. Pure. */
export function eligibleStudyActivities(page: Pick<ContentPage, "blocks">): StudyActivitySpec[] {
  const out: StudyActivitySpec[] = [];
  for (const block of page.blocks) { const spec = studyActivityOf(block); if (spec) out.push(spec); }
  return out;
}

/**
 * The study activity ids of a page, for an AUTHORED body (judged by its key) and for a SERVED one alike (L.6b: the key stayed on
 * the server and the block carries `serverCheck`). The two always name the same set: the served body keeps `serverCheck` exactly
 * on the blocks that had a key, and the opt-out flag travels unchanged. Pure.
 */
export function studyActivityIds(page: Pick<ContentPage, "blocks">): string[] {
  const out: string[] = [];
  for (const block of page.blocks) {
    if (block.type === "exam-item") { if (studyActivityOf(block)) out.push(block.id); continue; }   // metadata only: same authored / served
    if (block.type !== "practice" && block.type !== "practice-table" && !isServerJudgedSimulation(block)) continue;
    if (block.serverCheck === true ? block.studyEligible !== false : studyActivityOf(block) !== null) out.push(block.id);
  }
  return out;
}
