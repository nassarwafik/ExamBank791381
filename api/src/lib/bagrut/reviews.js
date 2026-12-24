const crypto = require("crypto");
const storage = require("../platform-storage");
const { isSafeId } = require("../roster-input");
const { recordAuditEventStrict, recordAuditEvent } = require("../audit-log");
const { dataPrefix } = require("./rulesets");
const engine = require("../shared-finalization/bagrut/engine/index.js");
const { studentCardView } = require("./student-card");

// BGR57 — «بجروتي+»: grade review requests (docs/enterprise-bagrut-bgr-plan.md §65). A student asks the staff to check ONE questionnaire of
// their own card; the class's own teacher or the layer's coordinator answers.
//
//   platform/bagrut/data/<cohortId>/reviews/<userId>.json     (a document of its own: a student NEVER writes to the grades' record)
//     { schemaVersion: 1, cohortId, studentId, rev, updatedAt, reviews: [{ reviewId, questionnaire, reason, expected, askedAt, was,
//       status: "open" | "answered", answer?, answeredAt?, answeredBy?, answeredByName?, then? }] }
//     `was` / `then`: the questionnaire's marks when it was asked and when it was answered ([{ status, exam, magen }]).
//
// Owner decisions of 2026-12-24: a reason from a fixed list and an optional expected grade, no free text; one open request for a
// questionnaire and five in all; after an answer the same questionnaire again in 14 days, or at once when its marks changed. An answer is one
// of three, it changes no grade, and «corrected» is refused unless the marks really changed since the request.
// Every write is recorded in the audit log before it happens (no grade in it), then written with a compare-and-set.

const REASONS = ["exam", "magen", "missing", "status"];
const ANSWERS = ["corrected", "confirmed", "seeTeacher"];
const MAX_OPEN = 5, AGAIN_DAYS = 14, ANSWERED_DAYS = 30, MAX_SHOWN = 30;
const DAY_MS = 86_400_000;
const REVIEW_ID_RE = /^rv_[a-f0-9]{16}$/;

class ReviewError extends Error {
  constructor(status, code, extra = {}) { super(code); this.name = "ReviewError"; this.status = status; this.code = code; this.extra = extra; }
}

const reviewsPrefix = cohortId => dataPrefix(cohortId) + "reviews/";
const reviewsName = (cohortId, studentId) => { if (!isSafeId(studentId)) throw new Error("Invalid student id."); return reviewsPrefix(cohortId) + studentId + ".json"; };

const validReview = r => Boolean(r && typeof r === "object" && REVIEW_ID_RE.test(String(r.reviewId)) && typeof r.questionnaire === "string" && REASONS.includes(r.reason)
  && Array.isArray(r.was) && !Number.isNaN(Date.parse(r.askedAt)) && (r.status === "open" || (r.status === "answered" && ANSWERS.includes(r.answer) && Array.isArray(r.then) && !Number.isNaN(Date.parse(r.answeredAt)))));
const validDoc = (doc, cohortId, studentId) => Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.cohortId === cohortId && doc.studentId === studentId
  && Number.isInteger(doc.rev) && Array.isArray(doc.reviews) && doc.reviews.every(validReview));

/** → { doc, etag }; an absent document is an empty one. Unreadable → an error, never «no requests». */
async function readReviews(container, cohortId, studentId) {
  const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, reviewsName(cohortId, studentId));
  if (value === null || value === undefined) return { doc: { schemaVersion: 1, cohortId, studentId, rev: 0, reviews: [] }, etag: null };
  if (!validDoc(value, cohortId, studentId)) throw new ReviewError(503, "BAGRUT_REVIEWS_UNREADABLE");
  return { doc: value, etag };
}

/** The requests of these students: [{ studentId, reviews }], only those who ever asked. The folder is listed, not one read per student. */
async function readReviewsOf(container, cohortId, studentIds) {
  const wanted = new Set(studentIds), folder = reviewsPrefix(cohortId);
  if (!wanted.size) return [];
  const ids = (await storage.listBlobNames(container, folder)).map(n => n.slice(folder.length).replace(/\.json$/, "")).filter(id => wanted.has(id));
  return storage.mapConcurrent(ids, storage.getReadConcurrency(), async studentId => ({ studentId, reviews: (await readReviews(container, cohortId, studentId)).doc.reviews }));
}

/** A questionnaire's marks as they stand: status, exam and magen of each attempt that is not deleted; who entered one, or its session, is no mark. */
const marksOf = (record, key) => (Array.isArray(record.grades[key]) ? record.grades[key] : []).filter(a => a && a.deleted !== true)
  .map(a => ({ status: String(a.status || ""), exam: a.exam ?? null, magen: a.magen ?? null }));
const flat = marks => JSON.stringify(marks.map(m => (m && typeof m === "object" ? [m.status, m.exam, m.magen].join("|") : "")).sort());
const changed = (before, now) => flat(before) !== flat(now);

/** The questionnaires on the student's own card. */
function ownQuestionnaires(card) {
  const keys = new Set();
  const walk = part => (part.kind === "subject" ? part.components.forEach(walk) : keys.add(part.key));
  for (const s of card.subjects) s.components.forEach(walk);
  card.others.forEach(walk);
  return keys;
}

/** The request of the body: { questionnaire, reason, expected }, or null when it is not one. Nothing else of it is read. */
function readAsk(body) {
  const b = body && typeof body === "object" && !Array.isArray(body) ? body : {};
  const expected = b.expected === undefined || b.expected === null ? null : b.expected;
  if (typeof b.questionnaire !== "string" || !b.questionnaire || b.questionnaire.length > 64 || !REASONS.includes(b.reason)) return null;
  if (expected !== null && (b.reason === "status" || !engine.isGrade(expected))) return null;
  return { questionnaire: b.questionnaire, reason: b.reason, expected };
}

/** Writes `next` recorded before it happens. A lost race → 409, and the audit log says that it did not happen. */
async function write(container, doc, etag, next, event, { iso, deps }) {
  try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, event); } catch { throw new ReviewError(503, "AUDIT_UNAVAILABLE"); }
  try { await storage.uploadJsonConditional(container, reviewsName(doc.cohortId, doc.studentId), { ...doc, rev: doc.rev + 1, updatedAt: iso, reviews: next }, etag); } catch (e) {
    if (!storage.isConcurrencyConflict(e)) throw e;   // whether it was written is not known: nothing is claimed
    try { await (deps.recordAuditEvent || recordAuditEvent)(container, { ...event, action: event.action + ".not-applied" }); } catch { /* best effort */ }
    throw new ReviewError(409, "BAGRUT_STALE");
  }
  return next;
}

/** The student's request. `student`: { compiled, settings, record, today } — the student's own card, read now. → the student's requests. */
async function askReview(container, { cohortId, studentId, ask, student, nowMs, deps = {} }) {
  const { doc, etag } = await readReviews(container, cohortId, studentId);
  if (!ownQuestionnaires(studentCardView(student)).has(ask.questionnaire)) throw new ReviewError(400, "BAGRUT_REVIEW_INVALID");
  const was = marksOf(student.record, ask.questionnaire);
  if ((ask.reason === "exam" && !was.some(m => m.exam !== null)) || (ask.reason === "status" && !was.some(m => m.status !== "graded"))
    || (ask.reason === "magen" && !student.compiled.questionnaire.get(ask.questionnaire).magen && !was.some(m => m.magen !== null))) throw new ReviewError(400, "BAGRUT_REVIEW_INVALID");
  const same = doc.reviews.filter(r => r.questionnaire === ask.questionnaire);
  if (same.some(r => r.status === "open")) throw new ReviewError(409, "BAGRUT_REVIEW_OPEN");
  if (doc.reviews.filter(r => r.status === "open").length >= MAX_OPEN) throw new ReviewError(409, "BAGRUT_REVIEW_LIMIT");
  const last = same[same.length - 1], again = last ? Date.parse(last.answeredAt) + AGAIN_DAYS * DAY_MS : 0;
  if (last && nowMs < again && !changed(last.then, was)) throw new ReviewError(409, "BAGRUT_REVIEW_WAIT", { againAt: new Date(again).toISOString() });
  const iso = new Date(nowMs).toISOString(), reviewId = "rv_" + crypto.randomBytes(8).toString("hex");
  const event = { actor: studentId, action: "bagrut.review.asked", targetType: "bagrut-student", targetId: studentId, details: { cohortId, reviewId, questionnaire: ask.questionnaire, reason: ask.reason } };
  return write(container, doc, etag, [...doc.reviews, { reviewId, ...ask, askedAt: iso, was, status: "open" }], event, { iso, deps });
}

/** The staff's answer. The CALLER has checked that the student is in its scope. It changes no grade. `seen`: the marks on the screen the
 *  answer was given from — an answer about other marks than those on record now is refused, and the list is read again. */
async function answerReview(container, { cohortId, studentId, reviewId, answer, seen, record, actor, actorName, nowMs, deps = {} }) {
  if (!ANSWERS.includes(answer)) throw new ReviewError(400, "BAGRUT_REVIEW_INVALID");
  const { doc, etag } = await readReviews(container, cohortId, studentId);
  const review = doc.reviews.find(r => r.reviewId === reviewId);
  if (!review) throw new ReviewError(404, "BAGRUT_NOT_FOUND");
  if (review.status !== "open") throw new ReviewError(409, "BAGRUT_REVIEW_ANSWERED");
  const then = marksOf(record, review.questionnaire);
  if (answer === "corrected" && !changed(review.was, then)) throw new ReviewError(409, "BAGRUT_REVIEW_UNCHANGED");
  if (!Array.isArray(seen) || changed(seen, then)) throw new ReviewError(409, "BAGRUT_REVIEW_MOVED");
  const iso = new Date(nowMs).toISOString();
  const event = { actor, action: "bagrut.review.answered", targetType: "bagrut-student", targetId: studentId, details: { cohortId, reviewId, questionnaire: review.questionnaire, answer } };
  await write(container, doc, etag, doc.reviews.map(r => (r === review ? { ...r, status: "answered", answer, answeredAt: iso, answeredBy: actor, answeredByName: String(actorName || ""), then } : r)), event, { iso, deps });
}

const labelsOf = (compiled, key) => { const rule = compiled ? compiled.questionnaire.get(key) : null; return { labels: rule ? rule.labels : { he: key }, codes: rule ? rule.codes.map(String) : [] }; };

/** What the STUDENT sees of their requests, newest first, field by field: never who answered, nor an account. */
const studentReviews = (reviews, compiled) => [...reviews].reverse().slice(0, MAX_SHOWN).map(r => ({
  questionnaire: r.questionnaire, ...labelsOf(compiled, r.questionnaire), reason: r.reason, expected: r.expected ?? null, askedAt: r.askedAt,
  status: r.status, answer: r.status === "answered" ? r.answer : null, answeredAt: r.status === "answered" ? r.answeredAt : null
}));

/** The questionnaires that have a magen in the rules: «المجين غير صحيح» is offered for these. */
const magenKeys = compiled => compiled.rules.questionnaires.filter(q => q.magen).map(q => q.key);

/** What the STAFF of a scope see: the open requests, the oldest first, and those answered in the last days, the newest first. */
function staffReviews(homerooms, asked, compiled, nowMs) {
  const people = new Map();
  for (const room of homerooms) for (const s of room.students) if (!people.has(s.userId)) people.set(s.userId, { displayName: s.displayName, className: room.name, record: s.record });
  const open = [], answered = [];
  for (const { studentId, reviews } of asked) {
    const who = people.get(studentId);
    for (const r of reviews) {
      const row = { studentId, displayName: who.displayName, className: who.className, reviewId: r.reviewId, questionnaire: r.questionnaire, ...labelsOf(compiled, r.questionnaire), reason: r.reason, expected: r.expected ?? null, askedAt: r.askedAt };
      if (r.status === "open") { const now = marksOf(who.record, r.questionnaire); open.push({ ...row, was: r.was, now, changed: changed(r.was, now) }); }
      else if (Date.parse(r.answeredAt) > nowMs - ANSWERED_DAYS * DAY_MS) answered.push({ ...row, answer: r.answer, answeredAt: r.answeredAt, answeredByName: String(r.answeredByName || "") });
    }
  }
  open.sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  answered.sort((a, b) => b.answeredAt.localeCompare(a.answeredAt));
  return { open, answered, days: ANSWERED_DAYS };
}

module.exports = { REASONS, ANSWERS, MAX_OPEN, AGAIN_DAYS, ANSWERED_DAYS, ReviewError, reviewsPrefix, reviewsName, readReviews, readReviewsOf, readAsk, askReview, answerReview, studentReviews, magenKeys, staffReviews };
