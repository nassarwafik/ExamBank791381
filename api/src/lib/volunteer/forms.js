const { cleanText } = require("../roster-input");
const { VersionedRefused, readPublished } = require("./versioned");

// TV7 — «تطوعي+»: the logbook's FORMS (docs/enterprise-volunteer-tv-plan.md §5.8; ADRs 0010 and 0015 of the standalone app).
//
//   draft     → settings.forms[kind].draft  { rev, title, criteria }
//   published → platform/volunteer/data/<centerId>/forms/<vf_12hex>.json   (create-only, never changes)
//   { schemaVersion: 1, formId, kind, version, title, criteria: [{ id, label, type: "scale" | "text", max, required }], publishedAt, … }
//
// Four kinds, and who fills each (owner decisions of the standalone app, 2026-10-28, and ق9 here):
//   supervisor      the place's supervisor, on the student's phone, confirmed with the place's code (no account, ق1, ق9)
//   project         the student's OWN self-evaluation of the group project (the project's supervisor reads it)
//   reflection      the student's reflection, written answers
//   reflectionEval  the homeroom teacher's evaluation of the reflection
// The starting templates are the Ministry of Education's logbook in the Arabic translation the standalone app carried. Answers are
// appended (the newest of a kind is the one reports show; earlier ones stay as history) and keep the version they answered.

const KINDS = Object.freeze(["supervisor", "project", "reflection", "reflectionEval"]);
const KIND_LABELS = Object.freeze({ supervisor: "تقييم المشرف في مكان التطوع", project: "التقييم الذاتي للمشروع الجماعي", reflection: "التأمل: تلخيص التجربة", reflectionEval: "تقييم المربّي للتأمل" });
const MAX_CRITERIA = 30, MAX_LABEL = 300, MAX_TITLE = 150, MAX_ANSWER = 1000, MAX_REFLECTION_ANSWER = 2000, LOGBOOK_SCALE = 3;
const BAND_LABELS = Object.freeze({ Excellence: "تميّز", Meets: "يستوفي المتطلبات", DoesNotMeet: "لا يستوفي المتطلبات" });

const scale = label => ({ label, type: "scale", max: LOGBOOK_SCALE, required: true });
const text = (label, required = true) => ({ label, type: "text", max: null, required });
const TEMPLATES = Object.freeze({
  supervisor: { title: "استبيان تقييم من جهة الاتصال في مكان التطوع", criteria: [
    text("وصف النشاط الذي قام به الطالب"),
    scale("مدى مسؤولية الطالب في أداء دوره في النشاط"),
    scale("مدى تعاون الطالب مع الجهات ذات الصلة"),
    scale("مدى مبادرة الطالب في تخطيط النشاط وتنفيذه"),
    text("ملاحظات", false)] },
  project: { title: "التقييم الذاتي للمشروع الجماعي", criteria: [
    scale("مسؤولية الطالب في أداء أدواره"),
    scale("تعاون الطالب مع زملائه في مجموعة المشروع"),
    scale("إظهار المبادرة من الطالب"),
    text("تعليق", false)] },
  reflection: { title: "التأمل: تلخيص التجربة", criteria: [
    text("أحداث وتحديات مهمة خلال تجربتي في المشاركة الاجتماعية، وكيف تعاملت معها"),
    text("مساهمة التجربة في تطوّري الشخصي (مهارات شخصية واجتماعية، ومساهمتها في مجالات أخرى من حياتي)"),
    text("مساهمة تجربتي العملية في المشاركة الاجتماعية في المجتمع المحيط"),
    text("إن قدّمت عملي بشكل آخر (عرض تقديمي، معرض، فيلم): وصفه", false)] },
  reflectionEval: { title: "تقييم المربّي: تقييم التأمل وتلخيص التجربة", criteria: [
    scale("وصف أحداث وتحديات مهمة والتعامل معها خلال تجربة المشاركة الاجتماعية"),
    scale("وصف مساهمة التجربة في التطور الشخصي للطالب (مهارات شخصية واجتماعية، ومساهمة في مجالات حياة أخرى)"),
    scale("وصف مساهمة التجربة العملية في المشاركة الاجتماعية في المجتمع المحيط"),
    text("ملاحظات", false)] }
});
/** A template as draft content: each criterion gets its stable id. */
const templateContent = kind => ({ title: TEMPLATES[kind].title, criteria: TEMPLATES[kind].criteria.map((c, i) => ({ id: "c" + (i + 1), ...c })) });

/** → { ok, value: { title, criteria } } | { ok: false, code } — the content a form draft may hold. */
function normalizeFormContent(input) {
  const title = cleanText(input && input.title).slice(0, MAX_TITLE);
  const list = Array.isArray(input && input.criteria) ? input.criteria : null;
  if (!title || !list || !list.length || list.length > MAX_CRITERIA) return { ok: false, code: "VOLUNTEER_FORM_INVALID" };
  const criteria = [];
  for (const c of list) {
    const id = String((c && c.id) || ""), label = cleanText(c && c.label).slice(0, MAX_LABEL);
    if (!/^c[0-9]{1,3}$/.test(id) || !label || criteria.some(x => x.id === id)) return { ok: false, code: "VOLUNTEER_FORM_INVALID" };
    if (c.type === "scale") {
      const max = Number(c.max);
      if (!Number.isInteger(max) || max < 2 || max > 10) return { ok: false, code: "VOLUNTEER_FORM_INVALID" };
      criteria.push({ id, label, type: "scale", max, required: c.required !== false });
    } else criteria.push({ id, label, type: "text", max: null, required: c.required !== false });
  }
  return { ok: true, value: { title, criteria } };
}
function checkForm(draft) { const n = normalizeFormContent(draft); if (!n.ok) throw new VersionedRefused(n.code, 400); }
const buildForm = kind => (draft, version, formId) => ({ schemaVersion: 1, formId, kind, version, ...normalizeFormContent(draft).value });
const validForm = (doc, id) => Boolean(doc && doc.schemaVersion === 1 && doc.formId === id && KINDS.includes(doc.kind) && Array.isArray(doc.criteria));
const readActiveForm = (container, centerId, settings, kind, deps) => readPublished(container, centerId, settings, ["forms", kind], "forms", validForm, deps);

/**
 * Answers to a form → { ok, answers } | { ok: false, fields }: each to a question of the form (once), a score within its scale or a
 * non-empty text within the limit; every required question answered (the standalone app's checkAnswers).
 */
function checkAnswers(form, answers, maxText = MAX_ANSWER) {
  const fields = {};
  const byId = new Map(form.criteria.map(c => [c.id, c]));
  const given = new Map();
  for (const a of Array.isArray(answers) ? answers.slice(0, MAX_CRITERIA + 5) : []) {
    const id = String((a && a.id) || "");
    if (!byId.has(id)) fields[id || "?"] = "unknown";
    else if (given.has(id)) fields[id] = "duplicate";
    else given.set(id, a);
  }
  const out = [];
  for (const c of form.criteria) {
    if (fields[c.id] !== undefined) continue;
    const a = given.get(c.id);
    if (c.type === "scale") {
      const score = a && a.score !== undefined && a.score !== null && a.score !== "" ? Number(a.score) : null;
      if (score === null) { if (c.required) fields[c.id] = "required"; }
      else if (!Number.isInteger(score) || score < 1 || score > c.max) fields[c.id] = "invalid";
      else out.push({ id: c.id, score, text: null });
    } else {
      const value = cleanText(a && a.text);
      if (!value) { if (c.required) fields[c.id] = "required"; }
      else if (value.length > maxText) fields[c.id] = "too-long";
      else out.push({ id: c.id, score: null, text: value });
    }
  }
  return Object.keys(fields).length ? { ok: false, fields } : { ok: true, answers: out };
}

/** The total of the scored answers and its band, the logbook's proportions (≥ 8/9 excellence, ≥ 4/9 meets). Null without scores. */
function evaluationResult(form, answers) {
  let total = 0, max = 0;
  for (const a of answers) {
    const c = form.criteria.find(x => x.id === a.id);
    if (!c || c.type !== "scale" || a.score === null) continue;
    total += a.score; max += c.max;
  }
  if (!max) return null;
  const band = total * 9 >= max * 8 ? "Excellence" : total * 9 >= max * 4 ? "Meets" : "DoesNotMeet";
  return { total, max, band };
}

module.exports = { KINDS, KIND_LABELS, BAND_LABELS, TEMPLATES, MAX_ANSWER, MAX_REFLECTION_ANSWER, templateContent, normalizeFormContent, checkForm, buildForm, validForm, readActiveForm, checkAnswers, evaluationResult };
