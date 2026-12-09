// BGR1 — «بجروتي+»: the RULE SET of a cohort and its validation (docs/enterprise-bagrut-bgr-plan.md §4.5, §5).
//
// Pure: no I/O, no clock, no randomness. Compiled into the shared server build (scripts/build-shared-finalization.mjs), so the web
// app and the API read the same rules with the same code. The API's result is the authoritative one.
//
// A rule set is DATA: weights, the pass mark, rounding, the retake policy and the magen ratios. A cohort pins one rule set, so a later
// change never moves an earlier cohort's results. Weights and ratios are INTEGERS per mille (0.175 → 175): no floating point enters
// the arithmetic (./grades.ts), so a value sitting exactly on a rounding boundary is decided by integer arithmetic.
//
// A QUESTIONNAIRE is one official component a student is graded on (it may carry several Ministry codes). A SUBJECT weighs
// questionnaires; the same questionnaire may count in two subjects (English «C» counts in 3 and in 4 units). A component may also be
// the FINAL grade of another subject (Arabic 5 units takes the final of Arabic 3 units).
//
// Nothing here is guessed: a rule set that is not well formed cannot be compiled (compileRuleSet throws), and what the owner's
// brief leaves to the layer coordinator (the units of some subjects) is reported as «unconfirmed» instead of being invented.

/** Weights and ratios are integers out of this (per mille). */
export const PERMILLE = 1000;

export type GradeStatus = "not_taken" | "graded" | "blocked" | "suspected" | "exempt" | "absent" | "appeal";
export const GRADE_STATUSES: readonly GradeStatus[] = Object.freeze(["not_taken", "graded", "blocked", "suspected", "exempt", "absent", "appeal"]);

export type Labels = Readonly<{ he: string; ar?: string }>;
export type QuestionnaireKind = "external" | "alternative" | "internal" | "oral" | "lab" | "project" | "school";
export const QUESTIONNAIRE_KINDS: readonly QuestionnaireKind[] = Object.freeze(["external", "alternative", "internal", "oral", "lab", "project", "school"]);

/** The share of the school's annual grade (magen) in a questionnaire grade; absent → the rule set's default; per session when it differs. */
export type MagenRule = Readonly<{ ratioPermille?: number; bySession?: Readonly<Record<string, number>> }>;
/**
 * `headers` (BGR4, optional): other texts a school workbook uses for this questionnaire's column, for the Excel import to recognise a
 * column that carries no Ministry code and is not written as the label. Presentation of a workbook, never part of a grade.
 */
export type QuestionnaireRule = Readonly<{ key: string; labels: Labels; codes: readonly string[]; kind: QuestionnaireKind; magen: MagenRule | null; headers?: readonly string[] }>;
export type ComponentRule = Readonly<{ weightPermille: number; questionnaire: string } | { weightPermille: number; fromSubject: string }>;
/**
 * `units: null` — the brief does not state them; the coordinator confirms (reported as «unconfirmed», never guessed).
 * `units: 0` (owner request 2026-12-09) — a subject that is GRADED and required by a track but adds no units to the certificate
 * (physical education, 041083): it passes or fails like any subject and counts for nothing in «الوحدات». 1..10 for every other one.
 * BGR10 (optional, owner decision 2026-12-05): `mainCode` — the Ministry's MAIN questionnaire number of the subject (899580), shown
 * next to it; `listed` — questionnaires the coordinator lists under the subject with an EMPTY share: «a field left empty does not enter
 * the grade». They are shown, never weighed: the subject's final comes from `components` alone.
 */
export type SubjectRule = Readonly<{ subjectId: string; labels: Labels; units: number | null; components: readonly ComponentRule[]; mainCode?: string; listed?: readonly string[] }>;
/** A requirement of a track: the student passes ONE of these subjects (English at 3, 4 or 5 units). */
export type TrackSlot = Readonly<{ slotId: string; labels: Labels; anyOf: readonly string[] }>;
export type TrackRule = Readonly<{ trackId: string; labels: Labels; slots: readonly TrackSlot[] }>;
export type SchoolItemRule = Readonly<{ itemId: string; labels: Labels }>;
export type EligibilityRule = Readonly<{
  minUnits: number;
  minFiveUnitSubjects: number;
  schoolItems: readonly SchoolItemRule[];
  /** A remaining required grade at or above this marks the student «at risk»; null = not used. */
  atRiskRequiredGrade: number | null;
}>;

export type RuleSet = Readonly<{
  schemaVersion: 1;
  ruleSetId: string;
  label: string;
  passMark: number;
  rounding: "halfUp";
  retakePolicy: "highest" | "latest";
  /** Whether a questionnaire grade built from an exam and a magen is rounded to an integer before it is weighed in a subject. */
  questionnaireRounding: "none" | "halfUp";
  defaultMagenRatioPermille: number;
  /** What an exemption does to a subject. Only «needsDecision» exists: the engine never decides it by itself. */
  exemptPolicy: "needsDecision";
  questionnaires: readonly QuestionnaireRule[];
  subjects: readonly SubjectRule[];
  tracks: readonly TrackRule[];
  eligibility: EligibilityRule;
}>;

export type RuleProblem = Readonly<{ severity: "error" | "unconfirmed"; code: string; path: string }>;

const ID_RE = /^[a-z][A-Za-z0-9_.-]{0,63}$/;
const CODE_RE = /^\d{3,8}$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
const hasOwn = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

function labelsProblem(v: unknown): boolean {
  if (!isObject(v) || typeof v.he !== "string" || !v.he.trim()) return true;
  return v.ar !== undefined && typeof v.ar !== "string";
}

/**
 * Every problem of a rule set read from storage or typed by a coordinator (its shape is not trusted). «error» problems make the rule
 * set unusable; «unconfirmed» ones are facts the coordinator still has to supply (they block publishing, not computing what does not
 * need them).
 */
export function validateRuleSet(input: unknown): RuleProblem[] {
  const out: RuleProblem[] = [];
  const err = (code: string, path: string) => { out.push({ severity: "error", code, path }); };
  if (!isObject(input)) { err("RULESET_NOT_AN_OBJECT", ""); return out; }
  const r = input;
  if (r.schemaVersion !== 1) err("SCHEMA_VERSION", "schemaVersion");
  if (!isId(r.ruleSetId)) err("ID", "ruleSetId");
  if (typeof r.label !== "string" || !r.label.trim()) err("LABEL", "label");
  if (!isInt(r.passMark, 0, 100)) err("PASS_MARK", "passMark");
  if (r.rounding !== "halfUp") err("ROUNDING", "rounding");
  if (r.retakePolicy !== "highest" && r.retakePolicy !== "latest") err("RETAKE_POLICY", "retakePolicy");
  if (r.questionnaireRounding !== "none" && r.questionnaireRounding !== "halfUp") err("QUESTIONNAIRE_ROUNDING", "questionnaireRounding");
  if (!isInt(r.defaultMagenRatioPermille, 0, PERMILLE)) err("MAGEN_RATIO", "defaultMagenRatioPermille");
  if (r.exemptPolicy !== "needsDecision") err("EXEMPT_POLICY", "exemptPolicy");

  const questionnaires = new Set<string>();
  if (!Array.isArray(r.questionnaires)) err("NOT_A_LIST", "questionnaires");
  else r.questionnaires.forEach((q: unknown, i: number) => {
    const p = "questionnaires[" + i + "]";
    if (!isObject(q)) { err("NOT_AN_OBJECT", p); return; }
    if (!isId(q.key)) err("ID", p + ".key");
    else if (questionnaires.has(q.key)) err("DUPLICATE", p + ".key");
    else questionnaires.add(q.key);
    if (labelsProblem(q.labels)) err("LABELS", p + ".labels");
    if (!Array.isArray(q.codes) || q.codes.some((c: unknown) => typeof c !== "string" || !CODE_RE.test(c)) || new Set(q.codes).size !== q.codes.length) err("CODES", p + ".codes");
    if (!(QUESTIONNAIRE_KINDS as readonly unknown[]).includes(q.kind)) err("KIND", p + ".kind");
    if (q.headers !== undefined && (!Array.isArray(q.headers) || q.headers.length > 12 || q.headers.some((h: unknown) => typeof h !== "string" || !h.trim() || h.length > 120) || new Set(q.headers).size !== q.headers.length)) err("HEADERS", p + ".headers");
    if (q.magen !== null) {
      if (!isObject(q.magen)) err("MAGEN", p + ".magen");
      else {
        if (q.magen.ratioPermille !== undefined && !isInt(q.magen.ratioPermille, 0, PERMILLE)) err("MAGEN_RATIO", p + ".magen.ratioPermille");
        if (q.magen.bySession !== undefined) {
          if (!isObject(q.magen.bySession)) err("MAGEN_SESSIONS", p + ".magen.bySession");
          else for (const [session, ratio] of Object.entries(q.magen.bySession)) if (!session || !isInt(ratio, 0, PERMILLE)) err("MAGEN_RATIO", p + ".magen.bySession." + session);
        }
      }
    }
  });

  const subjects = new Map<string, readonly unknown[]>();
  if (!Array.isArray(r.subjects)) err("NOT_A_LIST", "subjects");
  else r.subjects.forEach((s: unknown, i: number) => {
    const p = "subjects[" + i + "]";
    if (!isObject(s)) { err("NOT_AN_OBJECT", p); return; }
    const components = Array.isArray(s.components) ? s.components : [];
    if (!isId(s.subjectId)) err("ID", p + ".subjectId");
    else if (subjects.has(s.subjectId)) err("DUPLICATE", p + ".subjectId");
    else subjects.set(s.subjectId, components);
    if (labelsProblem(s.labels)) err("LABELS", p + ".labels");
    if (s.units === null) out.push({ severity: "unconfirmed", code: "UNITS_NOT_SET", path: p + ".units" });
    else if (!isInt(s.units, 0, 10)) err("UNITS", p + ".units");
    if (!Array.isArray(s.components) || !s.components.length) { err("NO_COMPONENTS", p + ".components"); return; }
    let sum = 0;
    const seen = new Set<string>();
    components.forEach((c: unknown, j: number) => {
      const cp = p + ".components[" + j + "]";
      if (!isObject(c)) { err("NOT_AN_OBJECT", cp); return; }
      if (!isInt(c.weightPermille, 1, PERMILLE)) err("WEIGHT", cp + ".weightPermille"); else sum += c.weightPermille;
      const byQuestionnaire = hasOwn(c, "questionnaire"), bySubject = hasOwn(c, "fromSubject");
      if (byQuestionnaire === bySubject) { err("COMPONENT_SOURCE", cp); return; }
      const ref = (byQuestionnaire ? "q:" : "s:") + String(byQuestionnaire ? c.questionnaire : c.fromSubject);
      if (seen.has(ref)) err("DUPLICATE", cp); else seen.add(ref);
      if (byQuestionnaire && !(typeof c.questionnaire === "string" && questionnaires.has(c.questionnaire))) err("UNKNOWN_QUESTIONNAIRE", cp + ".questionnaire");
    });
    if (sum !== PERMILLE) err("WEIGHTS_SUM", p + ".components");
    // BGR10 — the main questionnaire number, and the questionnaires listed under the subject without a share (never weighed).
    if (s.mainCode !== undefined && !(typeof s.mainCode === "string" && CODE_RE.test(s.mainCode))) err("MAIN_CODE", p + ".mainCode");
    if (s.listed !== undefined) {
      const counted = new Set(components.filter(isObject).filter(c => hasOwn(c, "questionnaire")).map(c => String(c.questionnaire)));
      if (!Array.isArray(s.listed) || s.listed.length > 40 || new Set(s.listed).size !== s.listed.length) err("LISTED", p + ".listed");
      else s.listed.forEach((key: unknown, j: number) => {
        if (typeof key !== "string" || !questionnaires.has(key)) err("UNKNOWN_QUESTIONNAIRE", p + ".listed[" + j + "]");
        else if (counted.has(key)) err("LISTED_AND_COUNTED", p + ".listed[" + j + "]");
      });
    }
  });
  // A component that is another subject's final: the subject exists, is not itself, and the references make no cycle.
  const sourcesOf = (id: string): string[] => (subjects.get(id) || []).filter(isObject).filter(c => hasOwn(c, "fromSubject")).map(c => String(c.fromSubject));
  for (const [id] of subjects) {
    for (const source of sourcesOf(id)) if (!subjects.has(source)) err("UNKNOWN_SUBJECT", "subjects." + id + ".fromSubject." + source);
    const visiting = new Set<string>();
    const cyclic = (at: string): boolean => {
      if (visiting.has(at)) return true;
      visiting.add(at);
      const hit = sourcesOf(at).some(next => subjects.has(next) && cyclic(next));
      visiting.delete(at);
      return hit;
    };
    if (cyclic(id)) err("SUBJECT_CYCLE", "subjects." + id);
  }

  const tracks = new Set<string>();
  if (!Array.isArray(r.tracks)) err("NOT_A_LIST", "tracks");
  else r.tracks.forEach((t: unknown, i: number) => {
    const p = "tracks[" + i + "]";
    if (!isObject(t)) { err("NOT_AN_OBJECT", p); return; }
    if (!isId(t.trackId)) err("ID", p + ".trackId");
    else if (tracks.has(t.trackId)) err("DUPLICATE", p + ".trackId");
    else tracks.add(t.trackId);
    if (labelsProblem(t.labels)) err("LABELS", p + ".labels");
    if (!Array.isArray(t.slots)) { err("NOT_A_LIST", p + ".slots"); return; }
    const slots = new Set<string>();
    t.slots.forEach((slot: unknown, j: number) => {
      const sp = p + ".slots[" + j + "]";
      if (!isObject(slot)) { err("NOT_AN_OBJECT", sp); return; }
      if (!isId(slot.slotId)) err("ID", sp + ".slotId");
      else if (slots.has(slot.slotId)) err("DUPLICATE", sp + ".slotId");
      else slots.add(slot.slotId);
      if (labelsProblem(slot.labels)) err("LABELS", sp + ".labels");
      if (!Array.isArray(slot.anyOf) || !slot.anyOf.length || slot.anyOf.some((id: unknown) => typeof id !== "string" || !subjects.has(id)) || new Set(slot.anyOf).size !== slot.anyOf.length) err("SLOT_SUBJECTS", sp + ".anyOf");
    });
  });

  const e = r.eligibility;
  if (!isObject(e)) err("NOT_AN_OBJECT", "eligibility");
  else {
    if (!isInt(e.minUnits, 0, 100)) err("MIN_UNITS", "eligibility.minUnits");
    if (!isInt(e.minFiveUnitSubjects, 0, 20)) err("MIN_FIVE_UNIT", "eligibility.minFiveUnitSubjects");
    if (e.atRiskRequiredGrade !== null && !isInt(e.atRiskRequiredGrade, 0, 100)) err("AT_RISK_GRADE", "eligibility.atRiskRequiredGrade");
    if (!Array.isArray(e.schoolItems)) err("NOT_A_LIST", "eligibility.schoolItems");
    else {
      const items = new Set<string>();
      e.schoolItems.forEach((item: unknown, i: number) => {
        const p = "eligibility.schoolItems[" + i + "]";
        if (!isObject(item)) { err("NOT_AN_OBJECT", p); return; }
        if (!isId(item.itemId)) err("ID", p + ".itemId");
        else if (items.has(item.itemId)) err("DUPLICATE", p + ".itemId");
        else items.add(item.itemId);
        if (labelsProblem(item.labels)) err("LABELS", p + ".labels");
      });
    }
  }
  return out;
}

export class RuleSetError extends Error {
  readonly problems: readonly RuleProblem[];
  constructor(problems: readonly RuleProblem[]) {
    super("The rule set is not usable: " + problems.map(p => p.code + (p.path ? " at " + p.path : "")).join("; "));
    this.name = "RuleSetError";
    this.problems = problems;
  }
}

/** A validated rule set with its lookups. The engine's functions take only this, so no computation can skip the validation. */
export type CompiledRules = Readonly<{
  rules: RuleSet;
  questionnaire: ReadonlyMap<string, QuestionnaireRule>;
  subject: ReadonlyMap<string, SubjectRule>;
  track: ReadonlyMap<string, TrackRule>;
  /** What the coordinator still has to confirm (never an error). */
  unconfirmed: readonly RuleProblem[];
}>;

/** Validates once and builds the lookups. Throws RuleSetError when the rule set has any «error» problem (fail closed). */
export function compileRuleSet(input: unknown): CompiledRules {
  const problems = validateRuleSet(input);
  const errors = problems.filter(p => p.severity === "error");
  if (errors.length) throw new RuleSetError(errors);
  const rules = input as RuleSet;
  return Object.freeze({
    rules,
    questionnaire: new Map(rules.questionnaires.map(q => [q.key, q])),
    subject: new Map(rules.subjects.map(s => [s.subjectId, s])),
    track: new Map(rules.tracks.map(t => [t.trackId, t])),
    unconfirmed: Object.freeze(problems.filter(p => p.severity === "unconfirmed"))
  });
}
