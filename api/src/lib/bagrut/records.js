const crypto = require("crypto");
const storage = require("../platform-storage");
const { isSafeId, cleanText } = require("../roster-input");
const { recordAuditEventStrict, recordAuditEvent } = require("../audit-log");
const { dataPrefix } = require("./rulesets");
const engine = require("../shared-finalization/bagrut/engine/index.js");

// BGR3 — «بجروتي+»: a student's Bagrut RECORD and the module's CHANGE LOG (docs/enterprise-bagrut-bgr-plan.md §4.5, §4.6, §17).
//
//   platform/bagrut/data/<cohortId>/students/<userId>.json
//     { schemaVersion: 1, cohortId, studentId, rev, plan: { trackId, subjects, schoolItemsDone },
//       grades: { <questionnaire key>: [attempt …] },      // every attempt is kept; the rule set's retake policy picks the one that counts
//       estimate: null | "eligible" | "chance" | "slim",    // the homeroom teacher's manual estimate (never shown to the student)
//       staffNote, changeKeys: [<change key> …], updatedAt,
//       interventions?: [{ interventionId, type, date, followUp, status: "open" | "done", createdAt, createdBy, closedAt?, closedBy?,
//                         assignee?, priority?, outcome? }] }     BGR52 (§64): a task — who is responsible (absent: who recorded it), "high" |
//                         "normal", and how it ended (a fixed list; null: closed without saying)
//       BGR34: what the staff DID for the student (§48) — a fixed type, its day and a follow-up day; NO free text. Absent = none.
//       Never shown to the student, never in a report or an export; recorded in the change log like every other change.
//   platform/bagrut/data/<cohortId>/changes/<inverted stamp>-<ch_16hex>.json     ONE IMMUTABLE DOCUMENT PER CHANGE (create-only)
//     { schemaVersion: 1, changeId, key, cohortId, studentId, kind, questionnaire, attemptId, before, after, baseRev,
//       actor, actorName, at, source: "manual" | "revert:<changeId>" | "import:<batchId>" | "revert:import:<batchId>" (BGR42) }
//     The inverted stamp makes the storage listing newest-first. These are AUDIT RECORDS: never rewritten, never deleted by any code
//     (400 days at least, owner decision D17), and the only place a replaced grade value is kept.
//   platform/bagrut/data/<cohortId>/void/<changeId>.json     a change that was RECORDED but did not apply (a lost write race)
//
// EVERY WRITE IS RECORDED BEFORE IT HAPPENS (the order of P10-L):
//   1. the change documents (create-only)                      — cannot be written → nothing changes (the caller answers 503)
//   2. one event in the platform audit log, WITHOUT any value  — cannot be written → nothing changes
//   3. the record, with a compare-and-set on its ETag          — lost the race → 409, and the changes are marked «void»
// So a change without a record of it cannot exist; a record of a change that did not happen is visible as such.
// A change IS APPLIED exactly when the student's record lists its key.
//
// The engine decides what a grade is: an entry the engine cannot read with certainty is refused here and never stored.
// Nothing in this file computes a grade, and nothing in it deletes.

const INVERT_BASE = 9999999999999;
const CHANGE_ID_RE = /^ch_[a-f0-9]{16}$/;
const CHANGE_KEY_RE = /^\d{13}-ch_[a-f0-9]{16}$/;
const ESTIMATES = ["eligible", "chance", "slim"];
const WORKBOOK_ATTEMPT_ID = "wb";
const MAX_NOTE = 500, MAX_SESSION = 40, MAX_OPS = 80, MAX_SUBJECTS = 40;
// BGR34 (§48): the fixed kinds of an intervention (owner default: no free text), and how many one student's record keeps.
const INTERVENTION_TYPES = ["meeting", "parents", "tutoring", "counselor", "plan"];
const MAX_INTERVENTIONS = 50;
// BGR52 (§64): a task's priority and its outcome — fixed lists too (owner decision 2026-12-24: no free text about a student).
const TASK_PRIORITIES = ["normal", "high"];
const TASK_OUTCOMES = ["improved", "unchanged", "more", "notDone"];
/** Who is responsible for a task: whoever it was given to; one recorded before BGR52 stays with whoever recorded it. */
const responsibleOf = iv => String(iv.assignee || iv.createdBy || "");
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDay = v => typeof v === "string" && DAY_RE.test(v) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;

class RecordError extends Error {
  constructor(status, code, extra = {}) { super(code); this.name = "RecordError"; this.status = status; this.code = code; this.extra = extra; }
}

const recordName = (cohortId, studentId) => { if (!isSafeId(studentId)) throw new Error("Invalid student id."); return dataPrefix(cohortId) + "students/" + studentId + ".json"; };
const BAGRUT_CHANGES = cohortId => dataPrefix(cohortId) + "changes/";
const changeName = (cohortId, key) => { if (!CHANGE_KEY_RE.test(String(key))) throw new Error("Invalid change key."); return BAGRUT_CHANGES(cohortId) + key + ".json"; };
const voidPrefix = cohortId => dataPrefix(cohortId) + "void/";
const voidName = (cohortId, changeId) => { if (!CHANGE_ID_RE.test(String(changeId))) throw new Error("Invalid change id."); return voidPrefix(cohortId) + changeId + ".json"; };
const emptyRecord = (cohortId, studentId) => ({ schemaVersion: 1, cohortId, studentId, rev: 0, plan: { trackId: null, subjects: [], schoolItemsDone: [] }, grades: {}, estimate: null, staffNote: "", changeKeys: [] });

function validRecord(doc, cohortId, studentId) {
  return Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.cohortId === cohortId && doc.studentId === studentId && Number.isInteger(doc.rev) && doc.rev >= 0
    && doc.grades && typeof doc.grades === "object" && !Array.isArray(doc.grades) && doc.plan && typeof doc.plan === "object" && Array.isArray(doc.plan.subjects)
    && Array.isArray(doc.plan.schoolItemsDone) && Array.isArray(doc.changeKeys) && (doc.interventions === undefined || Array.isArray(doc.interventions)));
}

/** → { record, etag }: the stored record, or an empty one (etag null) for a student nothing was entered for. Unreadable → an error, never «empty». */
async function readRecord(container, cohortId, studentId) {
  const { value, etag } = await storage.downloadJsonWithEtagOrNull(container, recordName(cohortId, studentId));
  if (value === null || value === undefined) return { record: emptyRecord(cohortId, studentId), etag: null };
  if (!validRecord(value, cohortId, studentId)) throw new RecordError(503, "BAGRUT_RECORD_UNREADABLE");
  return { record: value, etag };
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const gradeOrNull = v => (v === null || v === undefined || v === "" ? null : v);

/** The task's responsible an op names: `current` when it names none (or the same); otherwise ctx.actor, or one the ROUTE allows (ctx.assignable). */
function assigneeFor(op, ctx, current) {
  const wanted = op.assignee === undefined || op.assignee === null || op.assignee === "" ? current : op.assignee;
  if (wanted !== current && wanted !== ctx.actor && !(Array.isArray(ctx.assignable) && ctx.assignable.includes(wanted))) throw new RecordError(400, "BAGRUT_ASSIGNEE_INVALID");
  return wanted;
}
function priorityFor(op, current) {
  const wanted = op.priority === undefined || op.priority === null || op.priority === "" ? current : op.priority;
  if (!TASK_PRIORITIES.includes(wanted)) throw new RecordError(400, "BAGRUT_INTERVENTION_INVALID");
  return wanted;
}

/**
 * One operation applied to a record (a copy) → the change it makes, or null when it changes nothing.
 *   grade.set     { questionnaire, attemptId?, status, exam, magen, sessionId }   a new attempt, or an edit of one attempt
 *   grade.delete  { questionnaire, attemptId }                                    the attempt stays in the record, marked deleted
 *   estimate.set  { estimate }      note.set { staffNote }      plan.set { trackId, subjects, schoolItemsDone }
 *   intervention.add   { type, date, followUp, assignee?, priority? }   BGR34: a fixed type, its day, an optional follow-up day (not before
 *                      it); BGR52: given to ctx.actor, or to one of ctx.assignable — then with a follow-up day, or nobody is ever told
 *   intervention.update { interventionId, assignee?, followUp?, priority? }   BGR52: what an OPEN task's coordinator changes (ctx.manageTasks),
 *                      and anyone else only in a task of his own that he recorded himself
 *   intervention.close { interventionId, outcome? }   BGR34: marked done (kept; nothing is removed); BGR52: with its outcome
 *   restore       (internal: a revert) puts back exactly what a change replaced
 *   grade.import  (internal: the Excel import, BGR4) { questionnaire, status, exam } — the WORKBOOK's value of a questionnaire is ONE
 *                 attempt with the fixed id "wb": importing the same value again changes nothing; manual attempts are never touched
 */
function applyOp(record, op, compiled, ctx) {
  const kind = op && typeof op.kind === "string" ? op.kind : "";
  if (kind === "grade.import") {
    const key = String(op.questionnaire || "");
    if (!compiled.questionnaire.has(key)) throw new RecordError(400, "BAGRUT_QUESTIONNAIRE_UNKNOWN");
    const attempts = Array.isArray(record.grades[key]) ? record.grades[key].map(a => ({ ...a })) : [];
    const index = attempts.findIndex(a => a.attemptId === WORKBOOK_ATTEMPT_ID);
    const before = index >= 0 ? attempts[index] : null;
    const fields = { status: op.status, exam: gradeOrNull(op.exam), magen: null, sessionId: null };
    if (before && before.deleted !== true && same({ status: before.status, exam: before.exam, magen: before.magen ?? null, sessionId: before.sessionId ?? null }, fields)) return null;
    const after = { attemptId: WORKBOOK_ATTEMPT_ID, ...fields, source: ctx.source, enteredAt: ctx.iso, enteredBy: ctx.actor };
    if (index >= 0) attempts[index] = after; else attempts.push(after);
    if (engine.readQuestionnaire(compiled, key, { [key]: attempts }).state === "invalid") throw new RecordError(400, "BAGRUT_GRADE_INVALID");
    record.grades = { ...record.grades, [key]: attempts };
    return { kind, questionnaire: key, attemptId: WORKBOOK_ATTEMPT_ID, before, after };
  }
  if (kind === "grade.set" || kind === "grade.delete" || (kind === "restore" && op.target === "grade")) {
    const key = String(op.questionnaire || "");
    if (!compiled.questionnaire.has(key)) throw new RecordError(400, "BAGRUT_QUESTIONNAIRE_UNKNOWN");
    const attempts = Array.isArray(record.grades[key]) ? record.grades[key].map(a => ({ ...a })) : [];
    const index = op.attemptId ? attempts.findIndex(a => a.attemptId === op.attemptId) : -1;
    if (op.attemptId && index < 0 && kind !== "restore") throw new RecordError(404, "BAGRUT_ATTEMPT_NOT_FOUND");
    const before = index >= 0 ? attempts[index] : null;
    let after;
    if (kind === "restore") after = op.value;
    else if (kind === "grade.delete") {
      if (!before || before.deleted === true) throw new RecordError(404, "BAGRUT_ATTEMPT_NOT_FOUND");
      after = { ...before, deleted: true, deletedAt: ctx.iso, deletedBy: ctx.actor };
    } else {
      if (before && before.deleted === true) throw new RecordError(404, "BAGRUT_ATTEMPT_NOT_FOUND");
      const sessionId = op.sessionId === null || op.sessionId === undefined || op.sessionId === "" ? null : String(op.sessionId);
      if (sessionId !== null && (sessionId.length > MAX_SESSION || !/^[a-z0-9][a-z0-9-]*$/.test(sessionId))) throw new RecordError(400, "BAGRUT_GRADE_INVALID");
      const fields = { status: op.status, exam: gradeOrNull(op.exam), magen: gradeOrNull(op.magen), sessionId };
      if (before && same({ status: before.status, exam: before.exam, magen: before.magen, sessionId: before.sessionId }, fields)) return null;
      after = { attemptId: before ? before.attemptId : "at_" + crypto.randomBytes(6).toString("hex"), ...fields, source: ctx.source, enteredAt: ctx.iso, enteredBy: ctx.actor };
    }
    if (same(before, after)) return null;
    if (after === null) { if (index >= 0) attempts.splice(index, 1); }
    else if (index >= 0) attempts[index] = after;
    else attempts.push(after);
    // The ENGINE reads the questionnaire as it would stand: anything it cannot read with certainty is refused, never stored.
    if (engine.readQuestionnaire(compiled, key, { [key]: attempts }).state === "invalid") throw new RecordError(400, "BAGRUT_GRADE_INVALID");
    record.grades = { ...record.grades, [key]: attempts };
    return { kind: kind === "restore" ? "grade.restore" : kind, questionnaire: key, attemptId: (after || before).attemptId, before, after };
  }
  if (kind === "estimate.set" || (kind === "restore" && op.target === "estimate")) {
    const after = kind === "restore" ? op.value : op.estimate === null || op.estimate === "" || op.estimate === undefined ? null : op.estimate;
    if (after !== null && !ESTIMATES.includes(after)) throw new RecordError(400, "BAGRUT_ESTIMATE_INVALID");
    const before = record.estimate ?? null;
    if (same(before, after)) return null;
    record.estimate = after;
    return { kind: "estimate.set", questionnaire: "", attemptId: "", before, after };
  }
  if (kind === "note.set" || (kind === "restore" && op.target === "note")) {
    const after = kind === "restore" ? op.value : cleanText(op.staffNote).slice(0, MAX_NOTE);
    const before = String(record.staffNote || "");
    if (same(before, after)) return null;
    record.staffNote = after;
    return { kind: "note.set", questionnaire: "", attemptId: "", before, after };
  }
  if (kind === "plan.set" || (kind === "restore" && op.target === "plan")) {
    let after;
    if (kind === "restore") after = op.value;
    else {
      const trackId = op.trackId === null || op.trackId === undefined || op.trackId === "" ? null : op.trackId;
      const subjects = Array.isArray(op.subjects) ? [...new Set(op.subjects)] : null, items = Array.isArray(op.schoolItemsDone) ? [...new Set(op.schoolItemsDone)] : null;
      const knownItems = new Set(compiled.rules.eligibility.schoolItems.map(i => i.itemId));
      if ((trackId !== null && !compiled.track.has(trackId)) || !subjects || subjects.length > MAX_SUBJECTS || !subjects.every(s => compiled.subject.has(s)) || !items || !items.every(i => knownItems.has(i))) throw new RecordError(400, "BAGRUT_PLAN_INVALID");
      after = { trackId, subjects, schoolItemsDone: items };
    }
    const before = record.plan;
    if (same(before, after)) return null;
    record.plan = after;
    return { kind: "plan.set", questionnaire: "", attemptId: "", before, after };
  }
  if (kind === "intervention.add") {
    const type = String(op.type || ""), date = String(op.date || "");
    const followUp = op.followUp === null || op.followUp === undefined || op.followUp === "" ? null : String(op.followUp);
    if (!INTERVENTION_TYPES.includes(type) || !validDay(date) || (followUp !== null && (!validDay(followUp) || followUp < date))) throw new RecordError(400, "BAGRUT_INTERVENTION_INVALID");
    const assignee = assigneeFor(op, ctx, ctx.actor), priority = priorityFor(op, "normal");
    if (assignee !== ctx.actor && followUp === null) throw new RecordError(400, "BAGRUT_TASK_NEEDS_DAY");
    const list = Array.isArray(record.interventions) ? record.interventions : [];
    if (list.length >= MAX_INTERVENTIONS) throw new RecordError(409, "BAGRUT_TOO_MANY_INTERVENTIONS");
    const after = { interventionId: "iv_" + crypto.randomBytes(6).toString("hex"), type, date, followUp, assignee, priority, status: "open", createdAt: ctx.iso, createdBy: ctx.actor };
    record.interventions = [...list, after];
    return { kind, questionnaire: "", attemptId: after.interventionId, before: null, after };
  }
  if (kind === "intervention.update") {
    const id = String(op.interventionId || "");
    const list = Array.isArray(record.interventions) ? record.interventions : [];
    const index = list.findIndex(x => x && x.interventionId === id);
    if (index < 0) throw new RecordError(404, "BAGRUT_INTERVENTION_NOT_FOUND");
    const before = list[index];
    if (ctx.manageTasks !== true && !(before.createdBy === ctx.actor && responsibleOf(before) === ctx.actor)) throw new RecordError(403, "BAGRUT_TASK_NOT_YOURS");
    if (before.status !== "open") throw new RecordError(409, "BAGRUT_TASK_CLOSED");
    const followUp = op.followUp === undefined ? before.followUp ?? null : op.followUp === null || op.followUp === "" ? null : String(op.followUp);
    if (followUp !== null && (!validDay(followUp) || followUp < before.date)) throw new RecordError(400, "BAGRUT_INTERVENTION_INVALID");
    const assignee = assigneeFor(op, ctx, responsibleOf(before));
    if (assignee !== ctx.actor && followUp === null && (op.assignee !== undefined || op.followUp !== undefined)) throw new RecordError(400, "BAGRUT_TASK_NEEDS_DAY");
    const after = { ...before, followUp, assignee, priority: priorityFor(op, before.priority || "normal") };
    if (after.followUp === (before.followUp ?? null) && after.assignee === responsibleOf(before) && after.priority === (before.priority || "normal")) return null;
    record.interventions = list.map((x, i) => (i === index ? after : x));
    return { kind, questionnaire: "", attemptId: id, before, after };
  }
  if (kind === "intervention.close") {
    const id = String(op.interventionId || "");
    const list = Array.isArray(record.interventions) ? record.interventions : [];
    const index = list.findIndex(x => x && x.interventionId === id);
    if (index < 0) throw new RecordError(404, "BAGRUT_INTERVENTION_NOT_FOUND");
    const before = list[index];
    if (before.status === "done") return null;
    const outcome = op.outcome === undefined || op.outcome === null || op.outcome === "" ? null : op.outcome;   // a page opened before BGR52 sends none
    if (outcome !== null && !TASK_OUTCOMES.includes(outcome)) throw new RecordError(400, "BAGRUT_INTERVENTION_INVALID");
    const after = { ...before, status: "done", closedAt: ctx.iso, closedBy: ctx.actor, outcome };
    record.interventions = list.map((x, i) => (i === index ? after : x));
    return { kind, questionnaire: "", attemptId: id, before, after };
  }
  throw new RecordError(400, "BAGRUT_OPERATION_UNKNOWN");
}

/**
 * Applies `ops` to ONE student's record, recorded before it happens (see the header).
 *   ctx: { cohortId, studentId, expectedRev, actor, actorName, source, nowMs, compiled, deps }
 * → { ok: true, rev, changed: n, changeKeys } | { ok: false, code: "BAGRUT_STALE", rev }.  Throws RecordError for a refused operation
 * (nothing written), AuditUnavailableError-like RecordError(503, "AUDIT_UNAVAILABLE") when a record of the change cannot be written.
 */
async function saveStudent(container, ops, ctx) {
  const { cohortId, studentId, expectedRev, actor, nowMs, compiled } = ctx;
  if (!Array.isArray(ops) || !ops.length || ops.length > MAX_OPS) throw new RecordError(400, "BAGRUT_OPERATIONS_INVALID");
  const deps = ctx.deps || {};
  const iso = new Date(nowMs).toISOString();
  const { record, etag } = await readRecord(container, cohortId, studentId);
  if (!Number.isInteger(expectedRev) || expectedRev !== record.rev) return { ok: false, code: "BAGRUT_STALE", rev: record.rev };

  const next = JSON.parse(JSON.stringify(record));
  const changes = [];
  for (const op of ops) {
    const change = applyOp(next, op, compiled, { iso, actor, source: ctx.source || "manual", assignable: ctx.assignable, manageTasks: ctx.manageTasks });
    if (change) changes.push(change);
  }
  if (!changes.length) return { ok: true, rev: record.rev, changed: 0, changeKeys: [] };

  const stamp = String(INVERT_BASE - nowMs).padStart(13, "0");
  const docs = changes.map(change => {
    const changeId = "ch_" + crypto.randomBytes(8).toString("hex");
    return { schemaVersion: 1, changeId, key: stamp + "-" + changeId, cohortId, studentId, ...change, baseRev: record.rev, actor, actorName: String(ctx.actorName || ""), at: iso, source: ctx.source || "manual" };
  });
  const written = [];
  const voidAll = async reason => { for (const d of written) { try { await storage.uploadJson(container, voidName(cohortId, d.changeId), { schemaVersion: 1, changeId: d.changeId, key: d.key, reason, at: iso }); } catch { /* the change did not happen; its «void» mark is best effort */ } } };
  const event = { actor, action: "bagrut.record.changed", targetType: "bagrut-student", targetId: studentId, details: { cohortId, baseRev: record.rev, changes: docs.map(d => ({ changeId: d.changeId, kind: d.kind, questionnaire: d.questionnaire })), source: ctx.source || "manual" } };
  try {
    // 1. the change documents — 2. the platform audit event (no value in it)
    // BGR21: the change documents are independent create-only writes, so they go a bounded number at a time (an imported student
    // carries two dozen of them). mapConcurrent waits for every write in flight before it rethrows, so `written` is complete and the
    // «void» marks below cover exactly the documents that exist.
    await storage.mapConcurrent(docs, storage.getReadConcurrency(), async d => { await (deps.writeChange || storage.uploadJsonConditional)(container, changeName(cohortId, d.key), d, null); written.push(d); });
    await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, event);
  } catch (e) {
    await voidAll("not-recorded");
    throw new RecordError(503, "AUDIT_UNAVAILABLE", { cause: String(e && e.message || "") });
  }
  // 3. the record itself, only if nobody changed it since it was read
  next.rev = record.rev + 1;
  next.changeKeys = [...record.changeKeys, ...docs.map(d => d.key)];
  next.updatedAt = iso;
  try { await storage.uploadJsonConditional(container, recordName(cohortId, studentId), next, etag); } catch (e) {
    await voidAll("stale");
    try { await (deps.recordAuditEvent || recordAuditEvent)(container, { ...event, action: event.action + ".not-applied" }); } catch { /* best effort */ }
    if (storage.isConcurrencyConflict(e)) return { ok: false, code: "BAGRUT_STALE", rev: null };
    throw e;
  }
  return { ok: true, rev: next.rev, changed: docs.length, changeKeys: docs.map(d => d.key) };
}

async function readChange(container, cohortId, key) {
  if (!CHANGE_KEY_RE.test(String(key))) return null;
  const doc = await storage.downloadJsonOrNull(container, changeName(cohortId, key));
  return doc && doc.schemaVersion === 1 && doc.key === key && doc.cohortId === cohortId && CHANGE_ID_RE.test(String(doc.changeId)) ? doc : null;
}

/**
 * Reverts ONE applied change: a NEW change that puts back what it replaced — only while the value is still the one that change
 * left (otherwise 409 BAGRUT_CHANGED_SINCE: somebody edited it afterwards, and the coordinator decides). History is never removed.
 * The CALLER has already checked that the change's student is in its scope (functions/bagrut-history.js).
 */
async function revertChange(container, key, ctx) {
  const change = await readChange(container, ctx.cohortId, key);
  if (!change) throw new RecordError(404, "BAGRUT_CHANGE_NOT_FOUND");
  const { record } = await readRecord(container, ctx.cohortId, change.studentId);
  if (!record.changeKeys.includes(key)) throw new RecordError(404, "BAGRUT_CHANGE_NOT_FOUND");   // recorded, but it never applied
  let current, op;
  if (change.kind.startsWith("grade.")) {
    current = (record.grades[change.questionnaire] || []).find(a => a.attemptId === change.attemptId) || null;
    op = { kind: "restore", target: "grade", questionnaire: change.questionnaire, attemptId: change.attemptId, value: change.before };
  } else if (change.kind === "estimate.set") { current = record.estimate ?? null; op = { kind: "restore", target: "estimate", value: change.before }; }
  else if (change.kind === "note.set") { current = String(record.staffNote || ""); op = { kind: "restore", target: "note", value: change.before }; }
  else if (change.kind === "plan.set") { current = record.plan; op = { kind: "restore", target: "plan", value: change.before }; }
  else throw new RecordError(409, "BAGRUT_CHANGE_NOT_REVERTIBLE");
  if (!same(current, change.after)) throw new RecordError(409, "BAGRUT_CHANGED_SINCE");
  return saveStudent(container, [op], { ...ctx, studentId: change.studentId, expectedRev: record.rev, source: "revert:" + change.changeId });
}

// BGR22 — reading the change log (docs/enterprise-bagrut-bgr-plan.md §36).
const FEED_PAGE = 100, FEED_SCAN_PAGES = 10;
/** A change key is its time: the inverted stamp it starts with → the change's moment (ms). */
const changeKeyMs = key => INVERT_BASE - Number(String(key).slice(0, 13));
/** The cohort's newest change key (one listing of one name), or null while it has none. */
async function newestChangeKey(container, cohortId) {
  const page = await storage.listBlobNamesPage(container, BAGRUT_CHANGES(cohortId), { maxPageSize: 1 });
  const name = page.names[0];
  return name ? name.slice(BAGRUT_CHANGES(cohortId).length, -".json".length) : null;
}

/**
 * The newest changes of a cohort that `inScope(studentId)` (async) accepts, newest first, from `after` (a listing cursor of an earlier
 * answer) on. The listing is read a page of 100 names at a time, whole pages only, until `limit` changes of the scope were found or
 * ten pages were read: a class's changes are found however much the rest of the layer changed since (BGR22; it read one window of
 * 500 before). → { changes, next } — `next` is the cursor of the older changes, null when there are none.
 *
 * A change is APPLIED exactly when its student's record lists its key (design §4.6, the pilot runbook's restore rule) — never merely
 * because no «void» mark was written: a record restored to an earlier version, or a write the host never finished, leaves changes no
 * record lists, and they are shown as not applied. An unreadable record or a storage error rejects the whole read — never a guess.
 */
async function readFeed(container, cohortId, { limit = 100, inScope, after = null } = {}) {
  const out = [];
  let token = after, next = null;
  for (let page = 0; page < FEED_SCAN_PAGES; page++) {
    const listed = await storage.listBlobNamesPage(container, BAGRUT_CHANGES(cohortId), { continuationToken: token || undefined, maxPageSize: FEED_PAGE });
    const docs = await storage.downloadManyJson(container, listed.names);
    for (const d of docs) {
      if (!d || d.schemaVersion !== 1 || d.cohortId !== cohortId || !CHANGE_KEY_RE.test(String(d.key)) || !isSafeId(String(d.studentId || ""))) continue;
      if (await inScope(d.studentId)) out.push(d);
    }
    token = next = listed.continuationToken;
    if (!next || out.length >= limit) break;
  }
  const students = [...new Set(out.map(d => d.studentId))];
  const lists = await storage.mapConcurrent(students, storage.getReadConcurrency(), async id => new Set((await readRecord(container, cohortId, id)).record.changeKeys));
  const applied = new Map(students.map((id, i) => [id, lists[i]]));
  return { changes: out.map(d => ({ ...d, applied: applied.get(d.studentId).has(d.key) })), next };
}

/**
 * BGR60 — an attempt as a LIST of students shows it: the grade and how it was sat for. Who entered it, when and from where stays with the
 * student's own card and the change log: a table of a layer never shows them, and they were more than half of what it sent.
 */
const listedAttempt = a => ({ attemptId: a.attemptId, status: a.status, exam: a.exam ?? null, magen: a.magen ?? null, sessionId: a.sessionId ?? null });
const listedGrades = grades => Object.fromEntries(Object.entries(grades).map(([key, list]) => [key, list.map(listedAttempt)]));

/** One student's applied changes, newest first: the record's own list is the authority. */
async function readStudentHistory(container, record, { limit = 100 } = {}) {
  const keys = [...record.changeKeys].sort().slice(0, limit);
  const docs = await storage.downloadManyJson(container, keys.map(key => changeName(record.cohortId, key)));
  return docs.filter(d => d && d.studentId === record.studentId).map(d => ({ ...d, applied: true }));
}

/**
 * BGR7 — the records of every student of a roster ([{ classId, name, students: [{ userId, … }] }], as readScopeRoster answers), read with
 * the platform's bounded read concurrency instead of one after another: a layer is a few hundred records. Each student gets its
 * `record` (an empty one when nothing was entered). An unreadable record or a storage error rejects the whole read — never «empty».
 */
async function readRosterRecords(container, cohortId, homerooms) {
  const students = homerooms.flatMap(room => room.students);
  const read = await storage.mapConcurrent(students, storage.getReadConcurrency(), s => readRecord(container, cohortId, s.userId));
  students.forEach((s, i) => { s.record = read[i].record; });
  return homerooms;
}

/** What the engine says about a record under the cohort's active rules (null while the cohort has no rule set). */
function studentResults(compiled, record) {
  if (!compiled) return null;
  const certificate = engine.certificateStatus(compiled, record.plan, record.grades);
  return {
    subjects: Object.fromEntries(certificate.subjects.map(s => [s.subjectId, { standing: s.standing, state: s.result.state, final: s.result.final, passed: s.result.passed, missing: s.result.missing, required: s.required }])),
    certificate: { status: certificate.status, reasons: certificate.reasons, risks: certificate.risks, units: certificate.units, fiveUnitSubjects: certificate.fiveUnitSubjects },
    estimateDisagrees: engine.estimateDisagrees(record.estimate ?? null, certificate.status)
  };
}

module.exports = {
  RecordError, CHANGE_KEY_RE, ESTIMATES, WORKBOOK_ATTEMPT_ID, recordName, BAGRUT_CHANGES, changeName, voidName, emptyRecord, readRecord, saveStudent, readChange, revertChange,
  readFeed, newestChangeKey, changeKeyMs, readStudentHistory, readRosterRecords, listedGrades, studentResults, responsibleOf
};
