// Phase L.6b — the answer material leaves the browser. Two pure derivations of the authored content, both written by
// scripts/build-learning-content.mjs and pinned by src/learning/content/contentData.sync.test.ts:
//
//   • the SERVED module body (api/src/data/learning-content/<course>/<module>.json): the authored module with the answer material
//     of every `practice` and `practice-table` block removed — option `correct` flags, `answer` / `answers`, the whole `feedback`
//     (hints, right / wrong messages, explanation) and every select cell's `key`. A block that could be checked gets
//     `serverCheck: true` instead, so the Reader still knows to offer it;
//   • the CHECK INDEX (api/src/data/learning-check/<course>.json): per page, every checkable block's key, its feedback and whether
//     it is a study activity. The API judges every answer against it and returns the verdict with the matching feedback.
//
// A NETWORK LAB (`simulation` / `network-lab`, 791381s Phase 8B) follows the same rule: its `checks`, `feedback` and `solution`
// stay in the check index / the authored source; the served block keeps the public `topology` and `task` and gets `serverCheck`.
// A «صمّم الآلة» exercise (`simulation` / `automaton-design`, AUTO-A3) likewise: its `reference` machine and `feedback` stay in the
// check index; the served block keeps the public `task` only and gets `serverCheck`.
//
// Which blocks are checkable is the eligibility rule's key (practiceQuestionKey / practiceTableKey); `study` is the study rule
// itself (studyActivityOf), so the check index's study activities are exactly the study index's.
import { hintLadder, isNetworkLabBlock, isAutomatonDesignBlock, isMachineDesignBlock, isNetworkBuildBlock, type NetworkBuildConfig, type MachineDesignConfig, type AutomatonDesignConfig, type SimulationBlock, type ContentBlock, type ContentModule, type LearningCourseManifest, type NetworkLabConfig, type PracticeQuestion } from "../content/types";
import { orderedModules } from "../content/navigation";
import { automatonDesignKey, networkBuildKey, networkLabKey, practiceQuestionKey, practiceTableKey, studyActivityOf, type StudyActivityKey } from "./eligibility";
import { machineDesignJudgeKey } from "./judgeWords";

/** What the server says after an answer: the right / wrong message, the hint ladder (after a wrong answer), the explanation (after a right one). */
export interface CheckFeedback { correct?: string; incorrect?: string; hints?: string[]; explanation?: string }
/** `reveal`: the block is in reveal mode (types.ts RevealMarker) — the server returns the right answer with every verdict (BGB-A1: also a
 *  «صمّم الآلة» exercise, whose right answer is the reference machine).
 *  `shown` (BGB1): a reveal shortInput's authored answer as written — the key holds it normalised, which is not the text to show.
 *  `afterQuestions` (BGB3 RF3): a build-the-network exercise judged for a student only after its page's questions (types.ts);
 *  `afterPages` (RF4): the earlier pages of its lesson whose questions it waits for too. */
export interface CheckActivity { key: StudyActivityKey; study: boolean; feedback: CheckFeedback; reveal?: true; shown?: string; afterQuestions?: true; afterPages?: string[] }
export interface CheckIndexPage { moduleId: string; activities: Record<string, CheckActivity> }
export interface CheckIndex {
  schemaVersion: 1;
  courseId: string;
  /** Only pages that carry at least one checkable block, keyed by page id (content order). */
  pages: Record<string, CheckIndexPage>;
}

function feedbackOf(question: PracticeQuestion): CheckFeedback {
  const fb = question.feedback, out: CheckFeedback = {};
  if (fb?.correctFeedback) out.correct = fb.correctFeedback;
  if (fb?.incorrectFeedback) out.incorrect = fb.incorrectFeedback;
  const hints = hintLadder(fb);
  if (hints.length) out.hints = [...hints];
  if (fb?.explanation) out.explanation = fb.explanation;
  return out;
}

function labFeedbackOf(config: NetworkLabConfig["feedback"] | AutomatonDesignConfig["feedback"] | MachineDesignConfig["feedback"] | NetworkBuildConfig["feedback"] | undefined): CheckFeedback {
  const out: CheckFeedback = {};
  if (typeof config?.correctFeedback === "string" && config.correctFeedback) out.correct = config.correctFeedback;
  if (typeof config?.incorrectFeedback === "string" && config.incorrectFeedback) out.incorrect = config.incorrectFeedback;
  const hints = Array.isArray(config?.hints) ? config.hints.filter(h => typeof h === "string" && h.trim()) : [];
  if (hints.length) out.hints = hints;
  if (typeof config?.explanation === "string" && config.explanation) out.explanation = config.explanation;
  return out;
}

/** BGB3 RF4 — the earlier pages an `afterQuestions` exercise waits for (page ids only; anything else is dropped). Pure. */
function afterPagesOf(sim: SimulationBlock): { afterPages?: string[] } {
  const pages = Array.isArray(sim.afterPages) ? sim.afterPages.filter((p): p is string => typeof p === "string" && p.trim() !== "") : [];
  return pages.length ? { afterPages: pages } : {};
}

/** The check entry of one block, or null when the block cannot be checked automatically. Pure. */
export function checkActivityOf(block: ContentBlock): CheckActivity | null {
  if (isNetworkBuildBlock(block)) {
    const sim = block as SimulationBlock;
    const key = networkBuildKey(sim);
    return key ? { key, study: studyActivityOf(sim) !== null, feedback: labFeedbackOf((sim.config as Partial<NetworkBuildConfig> | undefined)?.feedback), ...(sim.afterQuestions === true ? { afterQuestions: true as const, ...afterPagesOf(sim) } : {}) } : null;
  }
  if (isMachineDesignBlock(block)) {
    const sim = block as SimulationBlock;
    const key = machineDesignJudgeKey(sim);
    return key ? { key, study: studyActivityOf(sim) !== null, feedback: labFeedbackOf((sim.config as Partial<MachineDesignConfig> | undefined)?.feedback), ...(sim.reveal === true ? { reveal: true as const } : {}) } : null;
  }
  if (isAutomatonDesignBlock(block)) {
    const sim = block as SimulationBlock;
    const key = automatonDesignKey(sim);
    return key ? { key, study: studyActivityOf(sim) !== null, feedback: labFeedbackOf((sim.config as Partial<AutomatonDesignConfig> | undefined)?.feedback), ...(sim.reveal === true ? { reveal: true as const } : {}) } : null;
  }
  if (isNetworkLabBlock(block)) {
    const key = networkLabKey(block);
    return key ? { key, study: studyActivityOf(block) !== null, feedback: labFeedbackOf((block.config as Partial<NetworkLabConfig> | undefined)?.feedback) } : null;
  }
  if (block.type === "practice") {
    const key = practiceQuestionKey(block.question);
    if (!key) return null;
    const q = block.question;
    const shown = block.reveal === true && q.kind === "shortInput" && typeof q.answer === "string" ? q.answer.trim() : "";
    return { key, study: studyActivityOf(block) !== null, feedback: feedbackOf(q), ...(block.reveal === true ? { reveal: true as const } : {}), ...(shown ? { shown } : {}) };
  }
  if (block.type === "practice-table") {
    const key = practiceTableKey(block);
    return key ? { key, study: studyActivityOf(block) !== null, feedback: { ...(block.feedback?.hints?.length ? { hints: [...block.feedback.hints] } : {}), ...(block.feedback?.explanation ? { explanation: block.feedback.explanation } : {}) } } : null;
  }
  return null;
}

/** The question as the browser receives it: the prompt and the option texts, nothing that tells or explains the answer. */
function servedQuestion(q: PracticeQuestion): PracticeQuestion {
  const items = (xs: { id: string; text: string }[]) => xs.map(x => ({ id: x.id, text: x.text }));
  switch (q.kind) {
    case "multipleChoice": return { kind: q.kind, prompt: q.prompt, options: q.options.map(o => ({ id: o.id, text: o.text })) };
    // Structured kinds keep their presentation only — never `answers` / `pairs` / `order` / `assign` (the key).
    case "wordBank": return { kind: q.kind, prompt: q.prompt, segments: q.segments.map(s => (typeof s === "string" ? s : { blank: s.blank })), bank: [...q.bank] };
    case "matching": return { kind: q.kind, prompt: q.prompt, left: items(q.left), right: items(q.right) };
    case "ordering": return { kind: q.kind, prompt: q.prompt, items: items(q.items) };
    case "classify": return { kind: q.kind, prompt: q.prompt, groups: items(q.groups), items: items(q.items) };
    case "trueFalse": case "shortInput": case "fillBlank": return { kind: q.kind, prompt: q.prompt };
  }
}

/** One block as the browser receives it. Pure; blocks other than `practice` / `practice-table` / a network lab are returned unchanged. */
export function servedBlock(block: ContentBlock): ContentBlock {
  if (isAutomatonDesignBlock(block) || isMachineDesignBlock(block) || isNetworkBuildBlock(block)) {
    // AUTO-A3 / A10 / «ابنِ الشبكة» — the PUBLIC task only (an allowlist): the reference machine and the feedback never leave the server.
    const { serverCheck: _authored, config, ...rest } = block as SimulationBlock;
    const c = (config ?? {}) as Partial<AutomatonDesignConfig>;
    const served: Record<string, unknown> = {};
    if (c.task !== undefined) served.task = c.task;
    return { ...rest, config: served, ...(checkActivityOf(block) ? { serverCheck: true as const } : {}) };
  }
  if (isNetworkLabBlock(block)) {
    // The PUBLIC part only (an allowlist, never a denylist): the topology and the task statement. Checks, feedback and the
    // authored solution never leave the server.
    const { serverCheck: _authored, config, ...rest } = block;
    const c = (config ?? {}) as Partial<NetworkLabConfig>;
    const served: Record<string, unknown> = {};
    if (c.topology !== undefined) served.topology = c.topology;
    if (c.task !== undefined) served.task = c.task;
    return { ...rest, config: served, ...(checkActivityOf(block) ? { serverCheck: true as const } : {}) };
  }

  if (block.type === "practice") {
    const { question, serverCheck: _authored, ...rest } = block;
    return { ...rest, question: servedQuestion(question), ...(checkActivityOf(block) ? { serverCheck: true as const } : {}) };
  }
  if (block.type === "practice-table") {
    const { rows, serverCheck: _authored, feedback: _held, ...rest } = block;
    const servedRows = rows.map(row => row.map(cell => (typeof cell === "string" ? cell : { kind: cell.kind, options: [...cell.options] })));
    return { ...rest, rows: servedRows, ...(checkActivityOf(block) ? { serverCheck: true as const } : {}) };
  }
  return block;
}

/** The module body the API serves: the authored module with every answer removed (see the header). Pure. */
export function servedModuleBody(module: ContentModule): ContentModule {
  return { ...module, lessons: module.lessons.map(lesson => ({ ...lesson, pages: lesson.pages.map(page => ({ ...page, blocks: page.blocks.map(servedBlock) })) })) };
}

export async function buildCheckIndex(courseId: string, manifest: LearningCourseManifest, loadModule: (courseId: string, moduleId: string) => Promise<ContentModule>): Promise<CheckIndex> {
  const pages: Record<string, CheckIndexPage> = {};
  for (const ref of orderedModules(manifest)) {
    const mod = await loadModule(courseId, ref.id);
    for (const lesson of [...mod.lessons].sort((a, b) => a.order - b.order)) {
      for (const page of [...lesson.pages].sort((a, b) => a.order - b.order)) {
        const activities: Record<string, CheckActivity> = {};
        for (const block of page.blocks) { const a = checkActivityOf(block); if (a) activities[block.id] = a; }
        if (Object.keys(activities).length) pages[page.id] = { moduleId: mod.id, activities };
      }
    }
  }
  return { schemaVersion: 1, courseId, pages };
}
