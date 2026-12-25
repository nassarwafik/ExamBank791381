const crypto = require("crypto");
const storage = require("../platform-storage");
const registry = require("../learning-materials-registry");
const { isSafeId, cleanText } = require("../roster-input");
const { recordAuditEventStrict, recordAuditEvent } = require("../audit-log");
const { getVisibleLearningModuleIds } = require("../class-learning-materials");
const { servingClass, offersCourse } = require("../student-classes");
const { classCourseDecision } = require("../access/course-access");
const { dataPrefix } = require("./rulesets");

// BGR58 — «بجروتي+»: Tadris+ learning materials for what a student misses (docs/enterprise-bagrut-bgr-plan.md §69).
//
//   platform/bagrut/data/<cohortId>/materials/<userId>.json
//     { schemaVersion: 1, cohortId, studentId, rev, updatedAt, sent: [{ sendId, questionnaire, courseId, moduleIds, note, sentAt, sentBy, sentByName }] }
//     `moduleIds` []: the whole course (what of it is open to the student when it is read).
//
// Owner decisions of 2026-12-24: the module only SUGGESTS; nothing reaches a student until the homeroom teacher or the coordinator sends it.
// What is sent is a course that fits the paper, or chosen units of it, with one line of text. A course that is not open to the student's class
// is shown and cannot be sent — and is NEVER opened for the class from here. The student sees only what is open to him at that moment: every
// reading asks the same class publication and course access the learning routes ask. Sending is recorded before it is written.

/** The courses that prepare for a paper, by its Ministry number (the older numbers of a paper with it). */
const COURSES_BY_CODE = Object.freeze({
  "791381": ["791381", "791381s", "791381b"],
  "791283": ["791283"], "791282": ["791283"],
  "899371": ["899371", "899371b"], "899381": ["899371", "899371b"],
  "899271": ["899271d", "9899271", "899271", "899271b"],
  "883589": ["883589w"], "899589": ["883589w"]
});
const MAX_NOTE = 160;
const SEND_ID_RE = /^bm_[a-f0-9]{16}$/;

class MaterialError extends Error {
  constructor(status, code) { super(code); this.name = "MaterialError"; this.status = status; this.code = code; }
}

const materialsPrefix = cohortId => dataPrefix(cohortId) + "materials/";
const materialsName = (cohortId, studentId) => { if (!isSafeId(studentId)) throw new Error("Invalid student id."); return materialsPrefix(cohortId) + studentId + ".json"; };

const validSent = s => Boolean(s && typeof s === "object" && SEND_ID_RE.test(String(s.sendId)) && typeof s.questionnaire === "string" && typeof s.courseId === "string"
  && Array.isArray(s.moduleIds) && s.moduleIds.every(id => typeof id === "string") && typeof s.note === "string" && !Number.isNaN(Date.parse(s.sentAt)));
const validDoc = (doc, cohortId, studentId) => Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.cohortId === cohortId && doc.studentId === studentId
  && Number.isInteger(doc.rev) && Array.isArray(doc.sent) && doc.sent.every(validSent));

/** → { doc, etag }; an absent document is an empty one. Unreadable → an error, never «nothing was sent». */
async function readMaterials(container, cohortId, studentId) {
  const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, materialsName(cohortId, studentId));
  if (value === null || value === undefined) return { doc: { schemaVersion: 1, cohortId, studentId, rev: 0, sent: [] }, etag: null };
  if (!validDoc(value, cohortId, studentId)) throw new MaterialError(503, "BAGRUT_MATERIALS_UNREADABLE");
  return { doc: value, etag };
}

const coursesOf = codes => [...new Set(codes.flatMap(code => (Object.prototype.hasOwnProperty.call(COURSES_BY_CODE, code) ? COURSES_BY_CODE[code] : [])))].filter(id => registry.findLearningCourse(id));

/** The papers of the student's own card that still need work: no grade that counts, or one below the pass mark. The nearest exam first. */
function neededPapers(card) {
  const papers = new Map(), dates = new Map();
  for (const e of card.exams) if (!dates.has(e.questionnaire)) dates.set(e.questionnaire, e.date);   // the exams are in date order
  const walk = part => {
    if (part.kind === "subject") { part.components.forEach(walk); return; }
    const why = part.state === "missing" ? "missing" : part.state === "counted" && part.gradeMilli < card.passMark * 1000 ? "low" : null;
    if (why && !papers.has(part.key)) papers.set(part.key, { questionnaire: part.key, labels: part.labels, codes: part.codes, why, date: dates.get(part.key) || null });
  };
  for (const s of card.subjects) s.components.forEach(walk);
  return [...papers.values()].sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : 0));
}

/**
 * What of these courses is open to the student now → Map(courseId → { state: "open" | "closed" | "notEntitled", visible: [moduleId] }).
 * `openClasses`: the student's open classes, home first (lib/student-classes.js); the first that offers a course serves it, exactly as on the
 * learning routes. `classId`: the class asked about a course that none of them offers. A course archived in the catalog is not in the answer.
 */
async function courseOffers(container, openClasses, classId, courseIds, deps = {}) {
  const offers = new Map();
  for (const courseId of new Set(courseIds)) {
    const serving = servingClass({ open: openClasses }, offersCourse(courseId));
    const room = serving || openClasses.find(c => c.classId === classId);
    if (!room) { offers.set(courseId, { state: "closed", visible: [] }); continue; }
    const decision = await classCourseDecision(container, room.classroom, courseId, deps);
    if (decision.code === "COURSE_ACCESS_UNAVAILABLE") throw new MaterialError(503, "ACCESS_UNAVAILABLE");
    if (!decision.ok && decision.code !== "COURSE_NOT_ENTITLED") continue;
    const visible = decision.ok && serving ? getVisibleLearningModuleIds(serving.classroom, courseId) : [];
    offers.set(courseId, { state: !decision.ok ? "notEntitled" : visible.length ? "open" : "closed", visible });
  }
  return offers;
}

/** What of a sent item the student may open now, in the course's order. */
const openOf = (sent, offers) => { const o = offers.get(sent.courseId); return !o ? [] : sent.moduleIds.length ? o.visible.filter(id => sent.moduleIds.includes(id)) : o.visible; };
const titleOf = (courseId, moduleId) => { const course = registry.findLearningCourse(courseId); const mod = course && course.modules.find(m => m.moduleId === moduleId); return mod ? String(mod.title || "") : ""; };
const courseTitle = courseId => String((registry.findLearningCourse(courseId) || {}).title || "");

/** The body's request: { questionnaire, courseId, moduleIds, note }, or null when it is not one. Nothing else of it is read. */
function readAsk(body) {
  const b = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const moduleIds = b.moduleIds === undefined ? [] : b.moduleIds, note = b.note === undefined ? "" : b.note;
  if (typeof b.questionnaire !== "string" || !b.questionnaire || typeof b.courseId !== "string" || typeof note !== "string") return null;
  if (!Array.isArray(moduleIds) || moduleIds.length > 100 || !moduleIds.every(id => typeof id === "string")) return null;
  const line = cleanText(note);
  if (line.length > MAX_NOTE) return null;   // never cut: the teacher would not know what the student read
  const known = registry.findLearningCourse(b.courseId) ? registry.canonicalizeLearningModuleIds(b.courseId, moduleIds) : [];
  if (known.length !== new Set(moduleIds).size) return null;
  return { questionnaire: b.questionnaire, courseId: b.courseId, moduleIds: known, note: line };
}

/** Writes `sent` recorded before it happens. A lost race → 409, and the audit log says that it did not happen. */
async function write(container, doc, etag, sent, event, { iso, deps }) {
  try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, event); } catch { throw new MaterialError(503, "AUDIT_UNAVAILABLE"); }
  const next = { ...doc, rev: doc.rev + 1, updatedAt: iso, sent };
  try { await storage.uploadJsonConditional(container, materialsName(doc.cohortId, doc.studentId), next, etag); } catch (e) {
    if (!storage.isConcurrencyConflict(e)) throw e;   // whether it was written is not known: nothing is claimed
    try { await (deps.recordAuditEvent || recordAuditEvent)(container, { ...event, action: event.action + ".not-applied" }); } catch { /* best effort */ }
    throw new MaterialError(409, "BAGRUT_STALE");
  }
  return next;
}

/** The teacher sends. The CALLER has checked that the student is in the scope. The same course again for the same paper replaces the first. */
async function sendMaterial(container, { cohortId, studentId, ask, card, offers, actor, actorName, nowMs, deps = {} }) {
  const { doc, etag } = await readMaterials(container, cohortId, studentId);
  const paper = neededPapers(card).find(p => p.questionnaire === ask.questionnaire);
  if (!paper) throw new MaterialError(409, "BAGRUT_MATERIAL_NOT_NEEDED");
  if (!coursesOf(paper.codes).includes(ask.courseId)) throw new MaterialError(400, "BAGRUT_MATERIAL_INVALID");
  const open = openOf(ask, offers);
  if (!open.length || (ask.moduleIds.length && open.length !== ask.moduleIds.length)) throw new MaterialError(409, "BAGRUT_MATERIAL_CLOSED");
  const before = doc.sent.find(s => s.questionnaire === ask.questionnaire && s.courseId === ask.courseId);
  if (before && before.note === ask.note && before.moduleIds.join() === ask.moduleIds.join()) return { doc, sendId: before.sendId, replaced: null, repeated: true };   // nothing is written
  const iso = new Date(nowMs).toISOString(), sendId = "bm_" + crypto.randomBytes(8).toString("hex");
  const event = { actor, action: "bagrut.material.sent", targetType: "bagrut-student", targetId: studentId,
    details: { cohortId, sendId, questionnaire: ask.questionnaire, courseId: ask.courseId, modules: ask.moduleIds.length, ...(before ? { replaces: before.sendId } : {}) } };
  const next = await write(container, doc, etag, [...doc.sent.filter(s => s !== before), { sendId, ...ask, sentAt: iso, sentBy: actor, sentByName: String(actorName || "") }], event, { iso, deps });
  return { doc: next, sendId, replaced: before ? before.sendId : null, repeated: false };
}

/** The teacher takes one back: it leaves the student's card at once (the route withdraws its notification). */
async function withdrawMaterial(container, { cohortId, studentId, sendId, actor, nowMs, deps = {} }) {
  const { doc, etag } = await readMaterials(container, cohortId, studentId);
  const sent = doc.sent.find(s => s.sendId === sendId);
  if (!sent) throw new MaterialError(404, "BAGRUT_NOT_FOUND");
  const event = { actor, action: "bagrut.material.withdrawn", targetType: "bagrut-student", targetId: studentId, details: { cohortId, sendId, questionnaire: sent.questionnaire, courseId: sent.courseId } };
  return write(container, doc, etag, doc.sent.filter(s => s !== sent), event, { iso: new Date(nowMs).toISOString(), deps });
}

/** The courses the staff's view asks about: those of the papers still needed, and those already sent. */
const coursesAsked = (card, doc) => [...neededPapers(card).flatMap(p => coursesOf(p.codes)), ...doc.sent.map(s => s.courseId)];

/** Why the student does not see a sent item now, or null when he does. */
function hiddenReason(sent, needed, offers) {
  if (!needed.some(p => p.questionnaire === sent.questionnaire)) return "done";
  if (openOf(sent, offers).length) return null;
  const offer = offers.get(sent.courseId);
  return !offer ? "archived" : offer.state === "notEntitled" ? "notEntitled" : "closed";
}

/** What the STAFF see: what fits each paper the student still needs — with what of it is open — and what was sent and whether he sees it. */
function staffMaterials(card, doc, offers) {
  const needed = neededPapers(card), names = new Map();
  const walk = part => (part.kind === "subject" ? part.components.forEach(walk) : names.set(part.key, part));
  for (const s of card.subjects) s.components.forEach(walk);
  card.others.forEach(walk);
  const papers = needed.map(p => ({ ...p, courses: coursesOf(p.codes).filter(id => offers.has(id)).map(courseId => {
    const { state, visible } = offers.get(courseId);
    return { courseId, title: courseTitle(courseId), state, modules: registry.findLearningCourse(courseId).modules.map(m => ({ moduleId: m.moduleId, title: String(m.title || ""), open: visible.includes(m.moduleId) })) };
  }) }));
  const sent = [...doc.sent].reverse().map(s => {
    const paper = names.get(s.questionnaire), open = openOf(s, offers);
    return { sendId: s.sendId, questionnaire: s.questionnaire, labels: paper ? paper.labels : { he: s.questionnaire }, courseId: s.courseId, title: courseTitle(s.courseId),
      modules: s.moduleIds.map(id => ({ title: titleOf(s.courseId, id), open: open.includes(id) })), note: s.note, sentAt: s.sentAt, sentByName: String(s.sentByName || ""),
      hidden: hiddenReason(s, needed, offers) };
  });
  return { planned: card.subjects.length > 0, papers, sent };
}

/** What the STUDENT sees, field by field: only for a paper he still needs, only what is open to him now; never who sent it, nor an account. */
function studentMaterials(card, doc, offers) {
  const needed = new Map(neededPapers(card).map(p => [p.questionnaire, p]));
  return [...doc.sent].reverse().flatMap(s => {
    const open = openOf(s, offers), paper = needed.get(s.questionnaire);
    if (!paper || !open.length) return [];
    return [{ questionnaire: s.questionnaire, labels: paper.labels, codes: paper.codes, courseId: s.courseId, title: courseTitle(s.courseId), whole: !s.moduleIds.length,
      modules: (s.moduleIds.length ? open : open.slice(0, 1)).map(moduleId => ({ moduleId, title: titleOf(s.courseId, moduleId) })), note: s.note, sentAt: s.sentAt }];
  });
}

module.exports = {
  COURSES_BY_CODE, MAX_NOTE, SEND_ID_RE, MaterialError, materialsPrefix, materialsName, readMaterials, coursesOf, neededPapers, courseOffers, coursesAsked, readAsk,
  sendMaterial, withdrawMaterial, staffMaterials, studentMaterials
};
