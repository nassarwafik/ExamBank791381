// Phase 16A — decides whether changing a node's question type would discard meaningful authored data (→ the shared
// confirmation dialog in QuestionComposer) and turns the canonical changeQuestionType / changePartType result into the PATCH
// form the builder hosts merge. Pure, builder-only: kept out of the shared build and the initial graph.
import type { BuilderPart, BuilderPartType, BuilderQuestion, BuilderQuestionType } from "../examTypes";
import { changePartType, changeQuestionType } from "../examBuilderState";
import { codingStarterTemplate } from "../codingLanguages";
// Phase 19B / 19C — the default parametric variables (v1 and the v2 questionTypeDefaults) serialized, so an untouched default never
// counts as content.
const PARAMETRIC_DEFAULT_VARIABLES = [JSON.stringify([{ id: "a", kind: "int", min: 1, max: 10, step: 1 }, { id: "b", kind: "int", min: 1, max: 10, step: 1 }]), JSON.stringify([{ id: "a", kind: "integer", min: 1, max: 10, step: 1 }, { id: "b", kind: "integer", min: 1, max: 10, step: 1 }])];

/** The PATCH form of changeQuestionType for hosts that merge patches: every key of the previous question that the new
 *  shape does not carry is reset explicitly (undefined → removed by mergePatch), so no stale option / field / key survives. */
export function typeChangePatch(q: BuilderQuestion, type: BuilderQuestionType): Partial<BuilderQuestion> {
  const next = changeQuestionType(q, type) as unknown as Record<string, unknown>;
  const patch: Record<string, unknown> = { ...next };
  for (const k of Object.keys(q)) if (!(k in next)) patch[k] = undefined;
  return patch as Partial<BuilderQuestion>;
}
export function partTypeChangePatch(p: BuilderPart, type: BuilderPartType): Partial<BuilderPart> {
  const next = changePartType(p, type) as unknown as Record<string, unknown>;
  const patch: Record<string, unknown> = { ...next };
  for (const k of Object.keys(p)) if (!(k in next)) patch[k] = undefined;
  return patch as Partial<BuilderPart>;
}

const text = (v: unknown) => String(v ?? "").trim();
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
/** True when the node carries authored, type-specific content beyond an untouched default (options text, keys, rows, parts…). */
export function typeSpecificContentPresent(node: Record<string, unknown>): boolean {
  const options = Array.isArray(node.options) ? node.options : [];
  if (options.some(o => isObj(o) && (text(o.text) || text(o.label) || text(o.value)))) return true;
  const fields = Array.isArray(node.fields) ? node.fields : [];
  if (fields.some(f => isObj(f) && (text(f.label) || text(f.statement) || f.correct !== undefined && text(f.correct) !== "" || (Array.isArray(f.options) && f.options.length)))) return true;
  if (Array.isArray(node.wordBank) && node.wordBank.some(w => text(w))) return true;
  if (text(node.cli)) return true;
  if (Array.isArray(node.tableRows) && node.tableRows.some(r => Array.isArray(r) && r.some(c => text(c)))) return true;
  if (Array.isArray(node.tableHeaders) && node.tableHeaders.some(h => text(h))) return true;
  if (Array.isArray(node.parts) && node.parts.some(p => isObj(p) && (text(p.text) || typeSpecificContentPresent(p)))) return true;
  // Phase 20D — composite: any shared context, or any group title / instructions, or any part carrying a prompt or authored type content.
  if (isObj(node.composite)) {
    const c = node.composite;
    if (Array.isArray(c.contexts) && c.contexts.length) return true;
    if (Array.isArray(c.groups) && c.groups.some(g => isObj(g) && (text(g.title) || text(g.instructions) || (Array.isArray(g.parts) && g.parts.some(p => isObj(p) && (text(p.text) || typeSpecificContentPresent({ ...p, presentationType: p.type }))))))) return true;
  }
  for (const cfgKey of ["matrix", "categorization"]) {
    const cfg = node[cfgKey];
    if (isObj(cfg)) for (const list of Object.values(cfg)) if (Array.isArray(list) && list.some(e => isObj(e) && text(e.label))) return true;
  }
  const answer = isObj(node.answer) ? node.answer : {};
  // Phase 17A — coding: starter code, public samples, hidden tests or reference solutions are authored content.
  if (isObj(node.coding)) {
    const c = node.coding;
    if (isObj(c.starterCode) && Object.entries(c.starterCode).some(([l, v]) => text(v) && v !== codingStarterTemplate(l))) return true;   // ES4: a language's untouched empty shell is not authored
    if (Array.isArray(c.publicTests) && c.publicTests.length) return true;
  }
  // Phase 18C — networkCli: a non-default initial state or any target check is authored content.
  if (isObj(node.networkCli) && isObj(node.networkCli.initialState)) {
    const st = node.networkCli.initialState;
    if (text(st.hostname) && st.hostname !== "Switch") return true;
    if (isObj(st.vlans) && Object.keys(st.vlans).length) return true;
    if (isObj(st.interfaces) && Object.keys(st.interfaces).length) return true;
  }
  if (isObj(answer.targetState) && Object.values(answer.targetState).some(v => (isObj(v) ? Object.keys(v).length > 0 : text(v) !== ""))) return true;
  // Phase 20A — smartSim: any topology device / link or any private check is authored content.
  if (isObj(node.smartSim) && isObj(node.smartSim.config) && ((Array.isArray(node.smartSim.config.devices) && node.smartSim.config.devices.length) || (Array.isArray(node.smartSim.config.links) && node.smartSim.config.links.length))) return true;
  if (node.presentationType === "smartSim" && Array.isArray(answer.checks) && answer.checks.length) return true;
  // Phase 19A — inlineCloze: more than the default single blank, any non-default passage text, or any accepted answer / option.
  if (isObj(node.inlineCloze) && Array.isArray(node.inlineCloze.segments)) {
    const segs = node.inlineCloze.segments as unknown[];
    if (segs.length > 2 || segs.some(s => isObj(s) && ((s.type === "text" && s.text !== "اكتب النص هنا، ثم أدرج فراغًا: ") || s.control === "dropdown"))) return true;
  }
  if (isObj(answer.blanks) && Object.values(answer.blanks).some(b => isObj(b) && ((Array.isArray(b.accepted) && b.accepted.some(a => text(a))) || text(b.correctOptionId)))) return true;
  // Phase 19B — parametricNumeric: an answer expression, any constraint, or variables other than the default a / b.
  if (text(answer.expression)) return true;
  if (isObj(node.parametric) && ((Array.isArray(node.parametric.constraints) && node.parametric.constraints.length > 0) || (Array.isArray(node.parametric.derivedVariables) && node.parametric.derivedVariables.length > 0) || !PARAMETRIC_DEFAULT_VARIABLES.includes(JSON.stringify(node.parametric.variables)))) return true;
  // Phase 19D — visual types: an image description, any target region, drop zone or label counts as content.
  if (isObj(node.hotspot) && (text(node.hotspot.alt) || node.hotspot.mode === "multiple")) return true;
  if (Array.isArray(answer.regions) && answer.regions.length) return true;
  if (isObj(node.labelDiagram) && (text(node.labelDiagram.alt) || (Array.isArray(node.labelDiagram.zones) && node.labelDiagram.zones.length) || (Array.isArray(node.labelDiagram.labels) && node.labelDiagram.labels.length))) return true;
  // Phase 21A.1 — chart selection: an authored chart or a correct target would be lost on a type change.
  if (isObj(node.chartSelection) && isObj(node.chartSelection.chart)) return true;
  if (node.presentationType === "chartSelection" && Array.isArray(answer.correct) && answer.correct.length) return true;
  // Phase 21A.2 — function-graph selection: an authored graph or a correct target would be lost on a type change.
  if (isObj(node.functionGraphSelection) && isObj(node.functionGraphSelection.graph)) return true;
  if (node.presentationType === "functionGraphSelection" && Array.isArray(answer.correct) && answer.correct.length) return true;
  if (isObj(node.scene3DSelection) && isObj(node.scene3DSelection.scene)) return true;
  if (node.presentationType === "scene3DSelection" && Array.isArray(answer.correct) && answer.correct.length) return true;
  if (isObj(node.meshPartSelection) && isObj(node.meshPartSelection.model)) return true;
  if (node.presentationType === "meshPartSelection" && Array.isArray(answer.correct) && answer.correct.length) return true;
  // AUTO-A8 — automaton design: a built reference machine would be lost on a type change.
  if (node.presentationType === "automatonDesign" && isObj(answer.reference) && Array.isArray(answer.reference.transitions) && answer.reference.transitions.length) return true;
  // AUTO-A11a — the same for a push-down / Turing machine reference.
  if (node.presentationType === "machineDesign" && isObj(answer.reference) && Array.isArray(answer.reference.transitions) && answer.reference.transitions.length) return true;
  // AUTO-A15a — a machine to trace (the question's whole content) would be lost on a type change.
  if (isObj(node.machineTrace) && isObj(node.machineTrace.machine) && Array.isArray(node.machineTrace.machine.transitions) && node.machineTrace.machine.transitions.length) return true;
  // Phase 19E — open response: authored instructions, rubric criteria or a model answer would be lost on a type change.
  if (isObj(node.openResponse) && text(node.openResponse.instructions)) return true;
  if (node.presentationType === "openResponse" && isObj(node.answer) && ((isObj(node.answer.rubric) && Array.isArray(node.answer.rubric.criteria) && node.answer.rubric.criteria.length) || text(node.answer.modelAnswer))) return true;
  if (Array.isArray(answer.hiddenTests) && answer.hiddenTests.length) return true;
  if (isObj(answer.referenceSolutions) && Object.values(answer.referenceSolutions).some(v => text(v))) return true;
  if (Array.isArray(answer.correctOptionIds) && answer.correctOptionIds.length) return true;
  if (isObj(answer.correctColumnByRow) && Object.keys(answer.correctColumnByRow).length) return true;
  if (isObj(answer.correctCategoryByItem) && Object.keys(answer.correctCategoryByItem).length) return true;
  if (text(answer.text)) return true;
  if (Array.isArray(answer.values) && answer.values.some(v => text(v))) return true;
  if (answer.mode === "range" || (answer.mode === "tolerance" && (Number(answer.expected) !== 0 || Number(answer.tolerance) !== 0))) return true;
  if (text(answer.unit)) return true;
  return false;
}
