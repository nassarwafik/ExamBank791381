const crypto = require("crypto");
const storage = require("./platform-storage");
const { parseAssignmentTypeInput } = require("./assignment-type");
const { parseLatePolicyInput } = require("./late-policy");
const { normalizeReleaseMode } = require("./results-release");
const { ATTEMPT_POLICIES } = require("./assignment-availability");

// Assignment templates P5 (owner decision 2026-12-16: «قوالب ثابتة + قوالب المعلم»، «الإعدادات والتعليمات») — the teacher's OWN saved
// assignment settings, reused from «ابدأ من قالب» in the create form. The four built-in templates live in the app
// (src/assignments/assignmentTemplates.ts) and are never stored; this module stores only what a teacher saves:
//
//   assignment-templates/<ownerKey>/<templateId>.json      ownerKey = sha256("assignment-template:" + actorId)[0..32]
//
// A template holds SETTINGS and INSTRUCTIONS only — never content (an exam), classes, a title or dates: the window is a length
// (dueAfterHours) that the form turns into dates when the template is applied. Every field is validated with the SAME rules the
// create request uses (manage-assignments.js), so a template can never carry a value an assignment would refuse. Ownership is ALWAYS
// the authenticated session subject handed in by the function layer; nothing here reads a body owner. Records are create-only
// (If-None-Match:*); delete is ETag-conditional. Another teacher's template is a plain not-found.
const TEMPLATE_PREFIX = "assignment-templates/";
const SAFE_ID = /^atp-[A-Za-z0-9-]{8,64}$/;
const MAX_TEMPLATES = 30, MAX_NAME = 60, MAX_INSTRUCTIONS = 5000, MAX_DUE_AFTER_HOURS = 2160, MAX_ATTEMPTS = 10;

class TemplateError extends Error {
  constructor(status, code, message, extra) { super(message || code); this.name = "TemplateError"; this.status = status; this.code = code; if (extra) Object.assign(this, extra); }
}
const notFound = () => new TemplateError(404, "TEMPLATE_NOT_FOUND", "القالب غير موجود.");
const invalid = message => new TemplateError(400, "TEMPLATE_INVALID", message);
const nowOf = deps => (deps && typeof deps.now === "function" ? deps.now() : new Date().toISOString());
const newId = deps => (deps && typeof deps.newId === "function" ? deps.newId() : crypto.randomUUID());

function ownerKey(actorId) { return crypto.createHash("sha256").update("assignment-template:" + String(actorId || "")).digest("hex").slice(0, 32); }
function ownerPrefix(actorId) { return TEMPLATE_PREFIX + ownerKey(actorId) + "/"; }
function templateName(actorId, templateId) { if (!SAFE_ID.test(String(templateId))) throw notFound(); return ownerPrefix(actorId) + templateId + ".json"; }
function requireOwner(ownerId) { if (typeof ownerId !== "string" || !ownerId) throw new TemplateError(401, "UNAUTHORIZED", "Unauthorized"); return ownerId; }
const isInt = (v, lo, hi) => typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/** The template content a teacher sent, validated and rebuilt field by field (unknown keys are dropped, never stored). */
function validatedTemplate(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw invalid("القالب غير صالح.");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) throw invalid("اسم القالب مطلوب.");
  if (name.length > MAX_NAME) throw invalid("اسم القالب أطول من " + MAX_NAME + " حرفًا.");
  const type = parseAssignmentTypeInput(input.assignmentType);
  if (!type.ok) throw invalid(type.error);
  if (!isInt(input.dueAfterHours, 0, MAX_DUE_AFTER_HOURS)) throw invalid("مدة الواجب حتى آخر موعد غير صالحة.");
  if (!isInt(input.maxAttempts, 1, MAX_ATTEMPTS)) throw invalid("عدد المحاولات غير صالح.");
  if (!isInt(input.durationMinutes, 0, 1440)) throw invalid("مدة المحاولة غير صالحة.");
  if (!ATTEMPT_POLICIES.includes(input.attemptPolicy)) throw invalid("طريقة المحاولة غير صالحة.");
  const resultsRelease = input.resultsRelease === undefined ? null : normalizeReleaseMode(input.resultsRelease);
  if (!resultsRelease) throw invalid("طريقة إظهار النتائج غير صالحة.");
  const late = parseLatePolicyInput(input.latePolicy);
  if (!late.ok) throw invalid(late.error);
  if (late.value && input.dueAfterHours === 0) throw invalid("التسليم المتأخر يحتاج آخر موعد.");
  const instructions = typeof input.instructions === "string" ? input.instructions.trim() : "";
  if (instructions.length > MAX_INSTRUCTIONS) throw invalid("التعليمات أطول من " + MAX_INSTRUCTIONS + " حرف.");
  return {
    name, ...(type.value ? { assignmentType: type.value } : {}), dueAfterHours: input.dueAfterHours, maxAttempts: input.maxAttempts,
    durationMinutes: input.durationMinutes, attemptPolicy: input.attemptPolicy, resultsRelease, latePolicy: late.value, instructions
  };
}
const isRecord = (d, ownerId) => !!d && d.schemaVersion === 1 && d.ownerId === ownerId && typeof d.templateId === "string" && !!d.template && typeof d.template === "object";
const summaryOf = d => ({ templateId: d.templateId, createdAt: d.createdAt, ...d.template });

async function listTemplates(container, { ownerId: rawOwner }, deps = {}) {
  const ownerId = requireOwner(rawOwner);
  const listNames = deps.listBlobNames || storage.listBlobNames;
  const dl = deps.downloadJsonOrNull || storage.downloadJsonOrNull;
  const names = await listNames(container, ownerPrefix(ownerId));
  const docs = await storage.mapConcurrent(names.slice(0, MAX_TEMPLATES * 2), 8, name => dl(container, name));
  const items = docs.filter(d => isRecord(d, ownerId)).map(summaryOf);
  items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.templateId < b.templateId ? -1 : 1));
  return items;
}

async function createTemplate(container, { ownerId: rawOwner, template }, deps = {}) {
  const ownerId = requireOwner(rawOwner);
  const content = validatedTemplate(template);
  const listNames = deps.listBlobNames || storage.listBlobNames;
  // A bounded personal list: the count is read before the write (two simultaneous saves may pass it together — at most one over).
  if ((await listNames(container, ownerPrefix(ownerId))).length >= MAX_TEMPLATES) throw new TemplateError(409, "TEMPLATE_LIMIT", "وصلت إلى الحد الأقصى (" + MAX_TEMPLATES + " قالبًا). احذف قالبًا قبل حفظ قالب جديد.");
  const templateId = "atp-" + newId(deps);
  const record = { schemaVersion: 1, templateId, ownerId, createdAt: nowOf(deps), template: content };
  try { await storage.uploadJsonConditional(container, templateName(ownerId, templateId), record, null); }
  catch (e) { if (storage.isConcurrencyConflict(e)) throw new TemplateError(409, "TEMPLATE_EXISTS", "تعارض في معرّف القالب؛ أعد المحاولة."); throw e; }
  return summaryOf(record);
}

async function deleteTemplate(container, { ownerId: rawOwner, templateId }, deps = {}) {
  const ownerId = requireOwner(rawOwner);
  const name = templateName(ownerId, String(templateId || ""));
  const dl = deps.downloadJsonWithEtagOrNull || storage.downloadJsonWithEtagOrNull;
  const { value, etag } = await dl(container, name);
  // Absent, foreign or malformed records are all the same not-found: no directory information leaks through the error.
  if (!isRecord(value, ownerId) || value.templateId !== templateId) throw notFound();
  try { await storage.deleteBlobConditional(container, name, etag); }
  catch (e) { if (storage.isConcurrencyConflict(e)) throw new TemplateError(409, "STALE_VERSION", "تغيّر القالب أثناء الحذف؛ أعد المحاولة."); throw e; }
  return { deleted: true, templateId };
}

module.exports = { TEMPLATE_PREFIX, MAX_TEMPLATES, TemplateError, ownerKey, templateName, validatedTemplate, listTemplates, createTemplate, deleteTemplate };
