const { cleanText } = require("../roster-input");
const { GRADE_LEVELS } = require("./centers");
const { VersionedRefused, readPublished } = require("./versioned");

// TV4 — «تطوعي+»: the HOUR POLICY (docs/enterprise-volunteer-tv-plan.md §3, §5.4; ADRs 0008 and 0015 of the standalone app).
//
//   draft  → settings.policy.draft  { rev, categories, requirements, ... }
//   published → platform/volunteer/data/<centerId>/policies/<hp_12hex>.json   (create-only, never changes)
//   { schemaVersion: 1, policyId, version, categories: [{ code, label, kind: "place" | "project" }],
//     requirements: [{ gradeLevel, code, hours, mandatory }], publishedAt, publishedBy }
//
// A category has a STABLE code, so totals carry over between versions. Exactly one category is the group project's ("Project", kind
// "project"); every other category is for sessions at a place. A requirement is per grade and category, 0–500 hours in steps of 0.5.
// The starting template is the Ministry of Education's logbook, as the standalone app had it (owner decision 2026-10-28):
// 10th 60 personal + 9 project; 11th 30 personal + 21 project + 30 additional (optional, the excellence track); 12th 26 project + 60
// personal (optional, the social-excellence track).

const PROJECT_CODE = "Project";
const CODE_RE = /^[A-Za-z][A-Za-z0-9]{1,23}$/;
const MAX_CATEGORIES = 12;
const POLICY_TEMPLATE = Object.freeze({
  categories: [
    { code: "Personal", label: "تطوع شخصي", kind: "place" },
    { code: "Additional", label: "ساعات إضافية (التميّز)", kind: "place" },
    { code: PROJECT_CODE, label: "مشروع جماعي", kind: "project" }
  ],
  requirements: [
    { gradeLevel: 10, code: "Personal", hours: 60, mandatory: true },
    { gradeLevel: 10, code: PROJECT_CODE, hours: 9, mandatory: true },
    { gradeLevel: 11, code: "Personal", hours: 30, mandatory: true },
    { gradeLevel: 11, code: "Additional", hours: 30, mandatory: false },
    { gradeLevel: 11, code: PROJECT_CODE, hours: 21, mandatory: true },
    { gradeLevel: 12, code: "Personal", hours: 60, mandatory: false },
    { gradeLevel: 12, code: PROJECT_CODE, hours: 26, mandatory: true }
  ]
});

const validHours = v => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 500 && Number.isInteger(v * 2);

/** → { ok, value: { categories, requirements } } | { ok: false, code } — the content a draft may hold. */
function normalizePolicyContent(input) {
  const cats = Array.isArray(input && input.categories) ? input.categories : null;
  const reqs = Array.isArray(input && input.requirements) ? input.requirements : null;
  if (!cats || !reqs || !cats.length || cats.length > MAX_CATEGORIES) return { ok: false, code: "VOLUNTEER_POLICY_CATEGORIES" };
  const categories = [];
  for (const c of cats) {
    const code = String((c && c.code) || ""), label = cleanText(c && c.label).slice(0, 60), kind = c && c.kind === "project" ? "project" : "place";
    if (!CODE_RE.test(code) || !label || categories.some(x => x.code === code)) return { ok: false, code: "VOLUNTEER_POLICY_CATEGORIES" };
    if ((code === PROJECT_CODE) !== (kind === "project")) return { ok: false, code: "VOLUNTEER_POLICY_PROJECT_CATEGORY" };
    categories.push({ code, label, kind });
  }
  const requirements = [];
  for (const r of reqs) {
    const gradeLevel = Number(r && r.gradeLevel), code = String((r && r.code) || ""), hours = Number(r && r.hours);
    if (!GRADE_LEVELS.includes(gradeLevel) || !categories.some(c => c.code === code) || !validHours(hours)) return { ok: false, code: "VOLUNTEER_POLICY_REQUIREMENTS" };
    if (requirements.some(x => x.gradeLevel === gradeLevel && x.code === code)) return { ok: false, code: "VOLUNTEER_POLICY_REQUIREMENTS" };
    requirements.push({ gradeLevel, code, hours, mandatory: r.mandatory === true });
  }
  return { ok: true, value: { categories, requirements } };
}

/** The publish check: the content is valid and has the group project's category (the settings file rule of the standalone app). */
function checkPolicy(draft) {
  const n = normalizePolicyContent(draft);
  if (!n.ok) throw new VersionedRefused(n.code, 400);
  if (!n.value.categories.some(c => c.code === PROJECT_CODE)) throw new VersionedRefused("VOLUNTEER_POLICY_PROJECT_CATEGORY", 400);
}
const buildPolicy = (draft, version, policyId) => ({ schemaVersion: 1, policyId, version, ...normalizePolicyContent(draft).value });
const validPolicy = (doc, id) => Boolean(doc && doc.schemaVersion === 1 && doc.policyId === id && Number.isInteger(doc.version) && Array.isArray(doc.categories) && Array.isArray(doc.requirements));

/** The policy in force, or null when the center has not published one yet. */
const readActivePolicy = (container, centerId, settings, deps) => readPublished(container, centerId, settings, ["policy"], "policies", validPolicy, deps);
const categoryOf = (policy, code) => (policy ? policy.categories.find(c => c.code === code) || null : null);

module.exports = { PROJECT_CODE, POLICY_TEMPLATE, normalizePolicyContent, checkPolicy, buildPolicy, validPolicy, readActivePolicy, categoryOf };
