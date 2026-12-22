"use strict";
// The class notification «واجب جديد» of an assignment created as published — delivered at least once, written at most once per
// assignment (docs/data-integrity-assignment-notifications.md).
//
// Before: the notification was written after the assignment's create-only write, as a secondary step. A process that stopped
// between the two, or a notification write that failed, lost it for good — a retry with the same request key found the assignment
// and answered «duplicate» without writing anything.
//
// Now (an outbox that fits Blob Storage, where two documents cannot be written in one transaction):
//   1. OUTBOX RECORD, written create-only BEFORE the assignment (after its published-index pointer, the same «pointer first» order):
//        platform/assignment-notification-outbox/<classId>/<assignmentId>.json
//        { schemaVersion, kind:"assignment_published", classId, assignmentId, classOwnerId, state:"pending", recordedAt, attempts }
//      It holds identifiers only (no title, no content). An assignment created as published therefore always has its record — unless
//      the record was already delivered and removed. A record whose assignment never appeared (the process stopped between the two
//      writes) is harmless: it sends nothing and is removed once its request can no longer be running (ORPHAN_AFTER_MS).
//   2. DELIVERY (deliverAssignmentPublished): CLAIM the record with an ETag compare-and-set (state "delivering", claimedAt) — one
//      deliverer at a time; a claim older than CLAIM_TTL_MS belongs to a stopped process and may be taken over. Then CHECK AGAIN, from
//      storage, at delivery time: the assignment exists, is in the record's class and is published (not a draft, not archived), is
//      not older than MAX_DELIVERY_AGE_MS; the class exists, is not archived, and has the owner it had when the assignment was
//      created; and, for a repair from a teacher's request, that teacher may still create assignments there (the caller's `allow`).
//      Anything else removes the record without sending. A repair (a retry, a list, or a claim taken over) then LOOKS in the class's
//      stream for a notification of this assignment already written (by a stopped deliverer, by a write whose response was lost, or
//      by the assignment's own re-publication) and sends nothing when there is one. Then the notification is WRITTEN (its dedupe key
//      is the one the create always used, derived from the stored assignment), the record REMOVED (ETag-conditional), and the
//      students' devices pushed.
//   3. WHO DELIVERS: the create itself, right after its write; a retry of the same create (the same request key) that finds the
//      assignment; and the teacher's next list of assignments (GET), for the records of that teacher's own assignments. No timer and
//      no queue: an owed notification waits for the next retry or list of its teacher (docs: remaining cases, sweep design).
//
// Guarantees: never exactly-once (two documents, no transaction). At least once for every published create whose record was
// written, as long as a retry or a list of its teacher comes within MAX_DELIVERY_AGE_MS; at most one notification document per
// assignment except when a deliverer stalls beyond CLAIM_TTL_MS and another one takes over while it is still writing.
const { downloadJsonOrNull, downloadJsonWithEtagOrNull, uploadJsonConditional, deleteBlobConditional, listBlobNames, downloadManyJson, getReadConcurrency, isConcurrencyConflict, StorageConflictError } = require("./platform-storage");
const { normalizeAssignmentStatus } = require("./assignment-lifecycle");
const { normalizeClassStatus } = require("./class-lifecycle");
const { recordEvent, classEventPrefix, dedupeHash } = require("./notification-events");
const { PUSH_EVENT_TYPES, pushForEvent } = require("./event-push");
const { notifyWithTimeout } = require("./push-notify");
const { isSafeId } = require("./message-store");
const { listStreamIds } = require("./message-read-state");

const OUTBOX_PREFIX = "platform/assignment-notification-outbox/";
const ASSIGNMENT_PREFIX = "platform/assignments/";
const CLASS_PREFIX = "platform/classes/";
const KIND = "assignment_published";
const CLAIM_TTL_MS = 30 * 1000;                     // a delivery writes one event; the push comes after the record is removed
const ORPHAN_AFTER_MS = 10 * 60 * 1000;              // a record with no assignment: its create request cannot still be running
const MAX_DELIVERY_AGE_MS = 7 * 24 * 60 * 60 * 1000; // «a new assignment» is not announced a week late
const SCAN_LIMIT = 200, SCAN_BATCH = 20;             // how far back a repair looks in the class's notification stream
const CLOCK_MARGIN_MS = 5 * 60 * 1000;               // events are dated by the server that wrote them
const MAX_REPAIRS_PER_LIST = 3;                      // a list repairs a few records; the next list continues
const MAX_EXAMINED_PER_LIST = 10;                    // records of the teacher's classes a list reads at most (others: the next list)
const LIST_PUSH_BUDGET_MS = 2000;                    // what one list waits for device pushes in total (the bell event is already stored)
const RECORD_ATTEMPTS = 4;

// deps.now may answer milliseconds or an ISO time (both conventions exist among the handlers' dependencies).
const nowOf = deps => {
  const v = deps && typeof deps.now === "function" ? deps.now() : Date.now();
  const ms = typeof v === "number" ? v : Date.parse(String(v));
  return Number.isFinite(ms) ? ms : Date.now();
};
const iso = ms => new Date(ms).toISOString();

function outboxName(classId, assignmentId) {
  if (!isSafeId(String(classId || "")) || !isSafeId(String(assignmentId || ""))) throw new Error("Unsafe outbox id.");
  return OUTBOX_PREFIX + classId + "/" + assignmentId + ".json";
}
/** { classId, assignmentId } of an outbox blob name, or null. */
function parseOutboxName(name) {
  const m = /^platform\/assignment-notification-outbox\/([A-Za-z0-9_-]{1,128})\/([A-Za-z0-9_-]{1,128})\.json$/.exec(String(name || ""));
  return m ? { classId: m[1], assignmentId: m[2] } : null;
}
/** The dedupe key the create has always given its notification: the assignment and its stored creation time. */
const publishedCreateKey = assignment => "published:create:" + String(assignment.assignmentId) + ":" + String(assignment.createdAt);

/**
 * Step 1 of the create (before the assignment is written): the record of the notification this create owes. A record that already
 * exists (a concurrent or earlier request with the same key) is kept, its `recordedAt` renewed so that it is not taken for an orphan
 * while this request writes the assignment. Throws when it cannot be written: the create must then not happen (it is retryable).
 */
async function recordAssignmentNotificationOwed(container, { classId, assignmentId, classOwnerId }, deps = {}) {
  const upload = deps.uploadJsonConditional || uploadJsonConditional;
  const read = deps.downloadJsonWithEtagOrNull || downloadJsonWithEtagOrNull;
  const name = outboxName(classId, assignmentId);
  for (let attempt = 0; attempt < RECORD_ATTEMPTS; attempt++) {
    const now = nowOf(deps);
    try {
      await upload(container, name, { schemaVersion: 1, kind: KIND, classId, assignmentId, classOwnerId: String(classOwnerId || ""), state: "pending", recordedAt: iso(now), attempts: 0 }, null);
      return { created: true };
    } catch (e) { if (!isConcurrencyConflict(e)) throw e; }
    const { value, etag } = await read(container, name);
    if (!value) continue;                                                   // removed meanwhile → write it again
    const recordedAt = Date.parse(String(value.recordedAt || ""));
    if (Number.isFinite(recordedAt) && now - recordedAt < ORPHAN_AFTER_MS / 2) return { created: false };   // fresh: nobody removes it
    try { await upload(container, name, { ...value, recordedAt: iso(now) }, etag); return { created: false }; }
    catch (e) { if (!isConcurrencyConflict(e)) throw e; }                  // changed meanwhile → look again
  }
  throw new StorageConflictError("The assignment notification record is contended.");
}

/** Why the notification must not be sent (a reason), or "" when it may be. Read from storage at delivery time. */
function refusalOf(record, assignment, classroom, now) {
  if (String(assignment.classId || "") !== record.classId) return "class_mismatch";
  if (normalizeAssignmentStatus(assignment) !== "published") return "not_published";
  const created = Date.parse(String(assignment.createdAt || ""));
  if (!Number.isFinite(created)) return "unknown_creation_time";
  if (now - created > MAX_DELIVERY_AGE_MS) return "too_late";
  if (!classroom) return "class_missing";
  if (normalizeClassStatus(classroom) === "archived") return "class_archived";
  if (String(classroom.ownerId || "") !== String(record.classOwnerId || "")) return "class_owner_changed";
  return "";
}

/**
 * "found" when the class's stream already holds this assignment's publication notification (this key, or any «assignment_published»
 * of the same assignment), "absent" when it provably does not, "unknown" when the search stopped at SCAN_LIMIT.
 */
async function findPublication(container, classId, assignment, deps = {}) {
  const many = deps.downloadManyJson || downloadManyJson;
  const prefix = classEventPrefix(classId);
  const stamp = dedupeHash(publishedCreateKey(assignment));
  const floor = Date.parse(String(assignment.createdAt || "")) - CLOCK_MARGIN_MS;
  const ids = (await listStreamIds(container, prefix, deps)).reverse();     // newest first
  for (let i = 0; i < ids.length && i < SCAN_LIMIT; i += SCAN_BATCH) {
    const batch = ids.slice(i, Math.min(i + SCAN_BATCH, SCAN_LIMIT));
    const docs = await many(container, batch.map(id => prefix + id + ".json"), getReadConcurrency());
    for (const doc of docs) {
      if (!doc || typeof doc !== "object") continue;
      if (doc.dedupeKey === stamp) return "found";
      if (doc.type === KIND && String(doc.assignmentId || "") === String(assignment.assignmentId)) return "found";
      const at = Date.parse(String(doc.createdAt || ""));
      if (Number.isFinite(at) && at < floor) return "absent";               // older than the assignment: nothing further back is its
    }
  }
  return ids.length > SCAN_LIMIT ? "unknown" : "absent";
}

/**
 * Deliver the notification one record owes. `repair` = this is not the create's own first delivery (a retry, a list): the stream is
 * searched first. `allow(assignment)` (optional) = the repairing teacher may still act for it. `pushWaitMs` (optional) = how long to
 * wait for the device push (default: the push's own budget); the event is stored and the record removed before it. Never throws.
 * → { status: "delivered" | "already_delivered" | "cancelled" | "in_progress" | "waiting" | "not_allowed" | "none" | "invalid" | "failed", reason? }
 */
async function deliverAssignmentPublished(container, { classId, assignmentId }, { repair = false, allow = null, pushWaitMs } = {}, deps = {}, obs = null) {
  const upload = deps.uploadJsonConditional || uploadJsonConditional;
  const read = deps.downloadJsonWithEtagOrNull || downloadJsonWithEtagOrNull;
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const del = deps.deleteBlobConditional || deleteBlobConditional;
  const log = (outcome, reason) => { try { obs?.logWarn?.("assignment.notification.outbox", { outcome, ...(reason ? { reason } : {}) }); } catch { /* logging is best-effort */ } };
  let name, claim = null;
  try {
    name = outboxName(classId, assignmentId);
    const { value: record, etag } = await read(container, name);
    if (!record) return { status: "none" };
    if (record.kind !== KIND || record.classId !== classId || record.assignmentId !== assignmentId) { log("invalid"); return { status: "invalid" }; }
    const now = nowOf(deps);
    const claimedAt = Date.parse(String(record.claimedAt || ""));
    const takeover = record.state === "delivering";
    if (takeover && Number.isFinite(claimedAt) && now - claimedAt < CLAIM_TTL_MS) return { status: "in_progress" };
    // CLAIM: one deliverer at a time (a concurrent claim changed the ETag → it delivers, this one stops).
    const claimed = { ...record, state: "delivering", claimedAt: iso(now), attempts: (Number.isInteger(record.attempts) ? record.attempts : 0) + 1 };
    try { claim = { etag: await upload(container, name, claimed, etag), record: claimed }; }
    catch (e) { if (isConcurrencyConflict(e)) return { status: "in_progress" }; throw e; }
    const complete = async () => { try { await del(container, name, claim.etag); } catch { log("completion_failed"); } };   // a left record is repaired later
    const release = async () => { try { const { claimedAt: _drop, ...pending } = claim.record; await upload(container, name, { ...pending, state: "pending" }, claim.etag); } catch { /* it expires after CLAIM_TTL_MS */ } };

    // CHECK AGAIN at delivery time, from storage.
    const assignment = await dl(container, ASSIGNMENT_PREFIX + assignmentId + ".json");
    if (!assignment) {
      const recordedAt = Date.parse(String(record.recordedAt || ""));
      if (Number.isFinite(recordedAt) && now - recordedAt < ORPHAN_AFTER_MS) { await release(); return { status: "waiting" }; }
      await complete(); log("cancelled", "assignment_missing"); return { status: "cancelled", reason: "assignment_missing" };
    }
    const classroom = await dl(container, CLASS_PREFIX + classId + ".json");
    const reason = refusalOf(record, assignment, classroom, now);
    if (reason) { await complete(); log("cancelled", reason); return { status: "cancelled", reason }; }
    if (typeof allow === "function" && !(await allow(assignment, classroom))) { await release(); return { status: "not_allowed" }; }
    if (repair || takeover) {
      const seen = await findPublication(container, classId, assignment, deps);
      if (seen === "found") { await complete(); return { status: "already_delivered" }; }
      // Too many newer class notifications to prove it was never sent: not sent (a second «واجب جديد» is the worse error here).
      if (seen === "unknown") { await complete(); log("cancelled", "history_too_long"); return { status: "cancelled", reason: "history_too_long" }; }
    }

    const event = { scope: "class", classId, type: KIND, dedupeKey: publishedCreateKey(assignment), data: { assignmentId, assignmentTitle: String(assignment.title || "") } };
    let result;
    try { result = await (deps.recordNotificationEvent || recordEvent)(container, event, deps); }
    catch (e) {
      // The same warning recordEventSafely gives (type and scope only, never ids, titles or the error text).
      try { obs?.logWarn?.("notification.event.failed", { type: KIND, scope: "class", errorClass: e && e.name ? String(e.name) : "Error" }); } catch { /* best-effort */ }
      await release();
      return { status: "failed" };                                          // still owed: a retry or a list tries again
    }
    await complete();
    // The students' devices (generic text, visibility re-checked, bounded in time, never thrown) — only for a newly written event.
    // A push not finished within `pushWaitMs` goes on without being waited for (it may be cut off with the request; the bell has it).
    if (result && result.recorded && PUSH_EVENT_TYPES.includes(KIND)) {
      const push = (deps.pushForEvent || pushForEvent)(container, event, deps, obs);
      if (typeof pushWaitMs === "number") await notifyWithTimeout(push, Math.max(0, pushWaitMs));
      else await notifyWithTimeout(push);
    }
    return { status: result && result.recorded ? "delivered" : "already_delivered" };
  } catch (e) {
    log("failed", e && e.name ? String(e.name) : "Error");
    return { status: "failed" };
  }
}

/**
 * The teacher's list repairs the records it may: `classAllowed(classId)` = the class is in the teacher's space, `allow(assignment)` =
 * the teacher may still act for this assignment. Bounded; never throws:
 *   - at most MAX_EXAMINED_PER_LIST records of the teacher's classes are read, starting at a random place among them (records the
 *     teacher may not repair — another teacher's in a shared class — cannot keep one of theirs from ever being reached);
 *   - at most MAX_REPAIRS_PER_LIST deliveries are attempted;
 *   - the device pushes of all of them are waited for LIST_PUSH_BUDGET_MS in total, not each its own budget: the list answers after
 *     every event is stored and every record removed, and a push service that does not answer cannot hold the teacher's list.
 *     (Work after the response is not guaranteed to run in Azure Functions, so the wait is bounded rather than dropped.)
 */
async function repairOwedAssignmentNotifications(container, { classAllowed, allow }, deps = {}, obs = null) {
  let names;
  try { names = await (deps.listBlobNames || listBlobNames)(container, OUTBOX_PREFIX); }
  catch { try { obs?.logWarn?.("assignment.notification.outbox", { outcome: "list_failed" }); } catch { /* best-effort */ } return { attempted: 0 }; }
  const dl = deps.downloadJsonOrNull || downloadJsonOrNull;
  const clock = typeof deps.clockMs === "function" ? deps.clockMs : Date.now;   // real elapsed time (deps.now may be a test's fixed time)
  const candidates = names.map(parseOutboxName).filter(r => r && classAllowed(r.classId));
  const start = candidates.length ? Math.floor((typeof deps.random === "function" ? deps.random() : Math.random()) * candidates.length) % candidates.length : 0;
  let attempted = 0, pushDeadline = null;
  for (let i = 0; i < Math.min(candidates.length, MAX_EXAMINED_PER_LIST); i++) {
    if (attempted >= MAX_REPAIRS_PER_LIST) break;
    const r = candidates[(start + i) % candidates.length];
    // Another teacher's record in a shared class is left alone without claiming it (the delivery asks `allow` again after its claim).
    let assignment = null;
    try { assignment = await dl(container, ASSIGNMENT_PREFIX + r.assignmentId + ".json"); } catch { continue; }
    try { if (assignment && !(await allow(assignment))) continue; } catch { continue; }
    attempted += 1;
    if (pushDeadline === null) pushDeadline = clock() + LIST_PUSH_BUDGET_MS;
    await deliverAssignmentPublished(container, r, { repair: true, allow, pushWaitMs: pushDeadline - clock() }, deps, obs);
  }
  return { attempted };
}

module.exports = {
  OUTBOX_PREFIX, CLAIM_TTL_MS, ORPHAN_AFTER_MS, MAX_DELIVERY_AGE_MS, SCAN_LIMIT, MAX_REPAIRS_PER_LIST, MAX_EXAMINED_PER_LIST, LIST_PUSH_BUDGET_MS,
  outboxName, parseOutboxName, publishedCreateKey, recordAssignmentNotificationOwed, deliverAssignmentPublished,
  repairOwedAssignmentNotifications, findPublication
};
