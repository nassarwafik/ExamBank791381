const crypto = require("crypto");
const storage = require("../platform-storage");
const { normalizeIdentityNumber, isSafeId } = require("../roster-input");
const { studentCodeHash } = require("../student-auth");
const { recordAuditEventStrict } = require("../audit-log");
const { dataPrefix } = require("./rulesets");
const { readScopeStudent } = require("./scope");
const { RecordError, WORKBOOK_ATTEMPT_ID, readRecord, saveStudent, readChange, changeKeyMs } = require("./records");
const { analyzeWorkbook, gridProblems } = require("../shared-finalization/bagrut/import/workbook.js");

// BGR4 — «بجروتي+»: the Excel import, server side (docs/enterprise-bagrut-bgr-plan.md §4.9, §6.4, §18).
//
//   upload → read (in the browser) → REPORT (here) → the coordinator confirms → APPLY (here), resumable and idempotent.
//
// The file is never uploaded or stored: the browser sends the workbook's grid, and the report is computed here with the same code
// the browser used (shared-finalization/bagrut/import/workbook.js) — this report is the authoritative one.
//
//   platform/bagrut/data/<cohortId>/imports/<ib_16hex>.json      the batch: the plan of a preview, then the ledger of its application
//     { schemaVersion: 1, batchId, cohortId, contentHash, reportDigest, ruleSetId, status: "previewed" | "applying" | "applied",
//       createdBy, createdAt, sheets: [{ name, classId }], rows: [{ key, state, userId?, values?, estimate? }],
//       accepted: { otherClass: [row keys], conflicts: ["<row key>:<questionnaire>"] }, applied: { <userId>: { rev, changed } }, appliedAt }
//     NO identity number and NO name is stored in it: a row is its sheet and line, and — once matched — the student's internal id.
//     BGR41: `approval?: { requestedBy, requestedAt, expiresAt, reportDigest, accepted: { otherClass, conflicts } }` — on a layer where
//     the owner turned on TWO-PERSON import (cohort `twoPersonImport: true`), «apply» on a previewed batch only stores this request;
//     ANOTHER coordinator approves it (with a fresh second factor) before it expires (72 h), and only then does the batch apply, with
//     the acceptances of the request. The one who asked never approves. Once applying, any coordinator may resume it (slices).
//     BGR42: `revert?: { status: "reverting" | "reverted", by, approvedBy?, startedAt, finishedAt?, students: { <userId>: { reverted,
//       already, kept, gone? } } }` — the batch is being (or was) REVERTED: every change it made that is still the student's current
//       value is restored to what it was before («revert:import:<batchId>»); a value changed since (by hand, or by anything else) is
//       KEPT and counted, never overwritten. A reverted batch never applies again. `revertApproval?: { requestedBy, requestedAt,
//       expiresAt }` — on a two-person layer, the request to revert, approved by ANOTHER coordinator like an application.
//     Each applied student's ledger entry also lists the keys of the changes it made (`keys`), so a revert reads only those.
//
// IDENTITY (design §4.9). A row is matched by its identity number, through the platform's own index of student accounts. The import
// NEVER creates a student, never enrols one, never changes a name. A number that matches nobody, and a number that matches a student
// who is not in a homeroom of this cohort, get the SAME answer («no student of this layer»): an account outside the cohort is not
// disclosed. The same number twice in the file blocks both rows. A student of another homeroom than the sheet's is imported only when
// the coordinator accepts that row.
//
// APPLYING. One student at a time, each one recorded before it happens exactly like a manual entry (lib/bagrut/records.js), with the
// source "import:<batchId>". The workbook's value of a questionnaire is ONE attempt with a fixed id, so applying the same batch again
// — or importing the same file again — changes nothing. A manual entry is never overwritten: where the workbook disagrees with one,
// the cell is a CONFLICT and is imported only when the coordinator accepts it. The batch is the ledger: an interrupted application
// continues from where it stopped.

const AUTH_PREFIX = "platform/auth/";
const BATCH_ID_RE = /^ib_[a-f0-9]{16}$/;
const MAX_GRID_BYTES = 4 * 1024 * 1024, MAX_ROWS = 2000, STALE_RETRIES = 3;
// BGR21 — one request applies a SLICE of the batch (docs/enterprise-bagrut-bgr-plan.md §35). The API runs as the Static Web App's managed
// functions, whose requests are cut off after a fixed time; a whole layer (up to 2000 lines) does not fit in one. A slice stops before
// the next student once it has used its time budget or its student count, and the browser asks again until nothing remains. Each
// request is decided again from the start (scope, second factor, report digest, rules) — a slice is never a permission.
const SLICE_BUDGET_MS = 20_000, SLICE_MAX_STUDENTS = 40, LEDGER_FLUSH_EVERY = 10;
const APPROVAL_MS = 72 * 60 * 60 * 1000;   // BGR41: a request to apply expires after 72 hours
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;

class ImportError extends Error {
  constructor(status, code, extra = {}) { super(code); this.name = "ImportError"; this.status = status; this.code = code; this.extra = extra; }
}

const isBatchId = id => typeof id === "string" && BATCH_ID_RE.test(id);
const importsPrefix = cohortId => dataPrefix(cohortId) + "imports/";
const batchName = (cohortId, id) => { if (!isBatchId(id)) throw new Error("Invalid batch id."); return importsPrefix(cohortId) + id + ".json"; };
const sha256 = text => crypto.createHash("sha256").update(text, "utf8").digest("hex");
/** A value as JSON with every object's keys in order: the same content always gives the same text, whatever order it arrived in. */
function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + canonical(value[k])).join(",") + "}";
  return JSON.stringify(value === undefined ? null : value);
}
const rowKey = row => row.sheetIndex + ":" + row.row;
const strArray = v => Array.isArray(v) && v.every(x => typeof x === "string");
/** BGR41: a stored request this code cannot read makes the batch unreadable (404, nothing applies) — never «no request», never «approved». */
const validApproval = a => Boolean(a && typeof a === "object" && typeof a.requestedBy === "string" && a.requestedBy.length > 0 && typeof a.reportDigest === "string"
  && ISO_RE.test(String(a.requestedAt)) && ISO_RE.test(String(a.expiresAt)) && Date.parse(a.expiresAt) > Date.parse(a.requestedAt)
  && a.accepted && typeof a.accepted === "object" && strArray(a.accepted.otherClass) && strArray(a.accepted.conflicts));
const validBatch = (doc, cohortId, id) => Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.batchId === id && doc.cohortId === cohortId && Array.isArray(doc.rows) && ["previewed", "applying", "applied"].includes(doc.status)
  && (doc.approval === undefined || validApproval(doc.approval))
  && (doc.revert === undefined || validRevert(doc.revert)) && (doc.revertApproval === undefined || validRevertApproval(doc.revertApproval)));
/** BGR41: whether the stored request is still open at `nowMs` (an expired one approves nothing; asking again replaces it). */
const approvalOpen = (a, nowMs) => Boolean(a) && nowMs < Date.parse(a.expiresAt);
/** Why an open request may NOT be approved by this coordinator now (null: it may) — asked before the record and again in the compare-and-set. */
const approvalRefusal = (a, ctx) => (!approvalOpen(a, ctx.nowMs) ? ["BAGRUT_PENDING_EXPIRED", 409] : a.requestedBy === ctx.actor ? ["BAGRUT_SELF_APPROVAL", 403] : null);
/** BGR41: a batch applied directly (two-person turned off meanwhile) keeps no request of its own. */
/** BGR42: the revert ledger and its request, read strictly like the rest of the batch. */
const validRevert = r => Boolean(r && typeof r === "object" && (r.status === "reverting" || r.status === "reverted") && typeof r.by === "string" && r.by.length > 0
  && ISO_RE.test(String(r.startedAt)) && r.students && typeof r.students === "object" && !Array.isArray(r.students));
const validRevertApproval = a => Boolean(a && typeof a === "object" && typeof a.requestedBy === "string" && a.requestedBy.length > 0
  && ISO_RE.test(String(a.requestedAt)) && ISO_RE.test(String(a.expiresAt)) && Date.parse(a.expiresAt) > Date.parse(a.requestedAt));
const withoutApproval = b => Object.fromEntries(Object.entries(b).filter(([key]) => key !== "approval"));
/** BGR41: how many students a request would import (the lines ready, and those of another class it accepted). */
const requestStudents = (batch, accepted) => batch.rows.filter(r => r.userId && (r.state === "ready" || (r.state === "otherClass" && accepted.otherClass.includes(r.key)))).length;

/** The internal id of the student account an identity number signs in with, or null. */
async function studentIdByIdentity(container, identity, deps = {}) {
  const pointer = await (deps.downloadJsonOrNull || storage.downloadJsonOrNull)(container, AUTH_PREFIX + studentCodeHash(identity) + ".json");
  return pointer && typeof pointer.userId === "string" && isSafeId(pointer.userId) ? pointer.userId : null;
}

/** What importing a row's values would do to a record as it stands NOW → { ops, conflicts: [questionnaire | "estimate"] }. */
function planRow(record, values, estimate, accepted) {
  const ops = [], conflicts = [];
  for (const [questionnaire, value] of Object.entries(values)) {
    const wanted = { status: value.status, exam: value.status === "graded" ? value.exam : null };
    const attempts = (record.grades[questionnaire] || []);
    const workbook = attempts.find(a => a.attemptId === WORKBOOK_ATTEMPT_ID) || null;
    const manual = attempts.filter(a => a.attemptId !== WORKBOOK_ATTEMPT_ID && a.deleted !== true);
    const same = a => a.status === wanted.status && (a.exam ?? null) === wanted.exam;
    if (workbook && workbook.deleted !== true && same(workbook)) continue;                       // already imported
    if (manual.some(same) && !workbook) continue;                                                // already entered by hand, the same value
    // A manual entry that says otherwise, or a workbook value the coordinator deleted: a conflict, imported only when accepted.
    if ((manual.length && !manual.some(same)) || (workbook && workbook.deleted === true)) { conflicts.push(questionnaire); if (!accepted.has(questionnaire)) continue; }
    ops.push({ kind: "grade.import", questionnaire, ...wanted });
  }
  if (estimate && (record.estimate ?? null) !== estimate) {
    if (record.estimate) { conflicts.push("estimate"); if (accepted.has("estimate")) ops.push({ kind: "estimate.set", estimate }); }
    else ops.push({ kind: "estimate.set", estimate });
  }
  return { ops, conflicts };
}

/**
 * The REPORT of a workbook for a cohort, and the batch that remembers it. Nothing of a student is written.
 *   input: { grid, sheetClasses: { <sheet name>: <classId of the scope> } }   ctx: { scope, compiled, ruleSetId, actor, nowMs, deps }
 */
async function previewImport(container, input, ctx) {
  const { scope, compiled, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const grid = input && input.grid;
  const problems = gridProblems(grid);
  if (problems.length) throw new ImportError(400, "BAGRUT_IMPORT_WORKBOOK_INVALID", { problems });
  const text = canonical(grid);
  if (Buffer.byteLength(text) > MAX_GRID_BYTES) throw new ImportError(413, "BAGRUT_IMPORT_TOO_LARGE");
  const contentHash = sha256(text);
  const analysis = analyzeWorkbook(grid, compiled);
  if (analysis.rows.length > MAX_ROWS) throw new ImportError(413, "BAGRUT_IMPORT_TOO_LARGE");

  // Which homeroom class each sheet is: the coordinator says (a class name is free text; nothing is guessed from it).
  const sheetClasses = input.sheetClasses && typeof input.sheetClasses === "object" && !Array.isArray(input.sheetClasses) ? input.sheetClasses : {};
  const classOfSheet = new Map();
  for (const sheet of analysis.sheets) {
    const classId = sheetClasses[sheet.name];
    if (typeof classId === "string" && scope.classIds.includes(classId)) classOfSheet.set(sheet.name, classId);
  }

  const identities = analysis.rows.map(row => normalizeIdentityNumber(row.identityText));
  const count = new Map();
  for (const id of identities) if (/^\d{9}$/.test(id)) count.set(id, (count.get(id) || 0) + 1);
  const rows = [], findings = [...analysis.findings];
  for (const [i, row] of analysis.rows.entries()) {
    const key = rowKey(row), identity = identities[i];
    const out = { key, sheet: row.sheet, row: row.row, state: "", userId: null, changes: 0, conflicts: [] };
    const classId = classOfSheet.get(row.sheet) || null;
    if (!classId) out.state = "sheetNotMapped";
    else if (!/^\d{9}$/.test(identity)) out.state = "identityInvalid";
    else if (count.get(identity) > 1) out.state = "duplicateIdentity";
    else {
      const userId = await studentIdByIdentity(container, identity, deps);
      const found = userId ? await readScopeStudent(container, scope, userId, deps) : null;
      if (!found) out.state = "noStudentInLayer";                 // nobody, or somebody outside this cohort: the same answer
      else {
        out.userId = userId;
        out.state = found.classId === classId ? "ready" : "otherClass";
        const { record } = await readRecord(container, cohortId, userId);
        const plan = planRow(record, row.values, row.estimate, new Set());
        out.changes = plan.ops.length; out.conflicts = plan.conflicts;
      }
    }
    rows.push({ ...out, values: row.values, estimate: row.estimate });
  }
  const duplicates = new Map();
  for (const [i, row] of analysis.rows.entries()) if (rows[i].state === "duplicateIdentity") duplicates.set(identities[i], [...(duplicates.get(identities[i]) || []), row.sheet + "!" + row.row]);
  for (const places of duplicates.values()) findings.push({ kind: "duplicateIdentity", sheet: places[0].split("!")[0], cells: places, blocksCell: true });

  const report = {
    sheets: analysis.sheets.map(s => ({ name: s.name, classId: classOfSheet.get(s.name) || null, headerRow: s.headerRow, titleText: s.titleText, rows: s.lastDataRow >= s.firstDataRow ? s.lastDataRow - s.firstDataRow + 1 : 0 })),
    findings, differences: analysis.differences, finals: analysis.finals,
    rows: rows.map(r => ({ key: r.key, sheet: r.sheet, row: r.row, state: r.state, changes: r.changes, conflicts: r.conflicts })),
    counts: Object.fromEntries(["ready", "otherClass", "noStudentInLayer", "identityInvalid", "duplicateIdentity", "sheetNotMapped"].map(state => [state, rows.filter(r => r.state === state).length]))
  };
  const reportDigest = sha256(canonical(report));
  const earlier = (await storage.listJson(container, importsPrefix(cohortId))).filter(b => b && b.status === "applied" && !b.revert && b.contentHash === contentHash).map(b => b.batchId).sort();
  const batchId = "ib_" + crypto.randomBytes(8).toString("hex");
  const iso = new Date(ctx.nowMs).toISOString();
  const batch = {
    schemaVersion: 1, batchId, cohortId, contentHash, reportDigest, ruleSetId: ctx.ruleSetId, status: "previewed", createdBy: ctx.actor, createdAt: iso,
    sheets: report.sheets.map(s => ({ name: s.name, classId: s.classId })),
    // What applying needs, and nothing that names a person: the line, its state, the student's internal id, the raw values.
    rows: rows.map(r => ({ key: r.key, state: r.state, ...(r.userId ? { userId: r.userId, values: r.values, estimate: r.estimate } : {}) })),
    accepted: { otherClass: [], conflicts: [] }, applied: {}, appliedAt: ""
  };
  await storage.uploadJsonConditional(container, batchName(cohortId, batchId), batch, null);
  return { batchId, contentHash, reportDigest, alreadyApplied: earlier, report };
}

async function readBatch(container, cohortId, batchId) {
  if (!isBatchId(batchId)) return null;
  const doc = await storage.downloadJsonOrNull(container, batchName(cohortId, batchId));
  return validBatch(doc, cohortId, batchId) ? doc : null;
}
/** BGR42: a revert's counts (students and values): reverted, already as before, kept because changed since, students who left. */
function revertCounts(r) {
  const out = { students: 0, reverted: 0, already: 0, kept: 0, gone: 0 };
  for (const e of Object.values(r.students || {})) { out.students++; out.reverted += Number(e.reverted) || 0; out.already += Number(e.already) || 0; out.kept += Number(e.kept) || 0; if (e.gone) out.gone++; }
  return out;
}
/** BGR41: what a coordinator sees of an open (or expired) request: no row, no name — the counts, who asked (himself or not), until when. */
const approvalView = (b, account, nowMs) => (b.status === "previewed" && b.approval ? {
  requestedAt: b.approval.requestedAt, expiresAt: b.approval.expiresAt, mine: b.approval.requestedBy === account, expired: !approvalOpen(b.approval, nowMs),
  reportDigest: b.approval.reportDigest, students: requestStudents(b, b.approval.accepted), otherClass: b.approval.accepted.otherClass.length, conflicts: b.approval.accepted.conflicts.length
} : null);
const batchSummary = (b, account = "", nowMs = Date.now()) => ({ batchId: b.batchId, status: b.status, createdAt: b.createdAt, createdBy: b.createdBy, appliedAt: b.appliedAt || "", contentHash: b.contentHash, rows: b.rows.length, applied: Object.keys(b.applied || {}).length,
  approval: approvalView(b, account, nowMs), ...(b.approvedBy ? { approvedBy: b.approvedBy } : {}),
  revert: b.revert ? { status: b.revert.status, ...revertCounts(b.revert), finishedAt: b.revert.finishedAt || "" } : null,
  revertApproval: b.revertApproval ? { requestedAt: b.revertApproval.requestedAt, expiresAt: b.revertApproval.expiresAt, mine: b.revertApproval.requestedBy === account, expired: !approvalOpen(b.revertApproval, nowMs) } : null });
async function listBatches(container, cohortId, account = "", nowMs = Date.now()) {
  return (await storage.listJson(container, importsPrefix(cohortId))).filter(b => b && validBatch(b, cohortId, b.batchId)).map(b => batchSummary(b, account, nowMs)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || a.batchId.localeCompare(b.batchId));
}

/**
 * Applies a previewed batch — the report the coordinator SAW (its digest), under the rules it was computed with. Resumable.
 *   input: { batchId, reportDigest, acceptOtherClass: [row keys], acceptConflicts: ["<row key>:<questionnaire>"] }
 * → { status, students: { applied, unchanged, skipped }, changes }
 */
async function applyImport(container, input, ctx) {
  const { scope, compiled, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const name = batchName(cohortId, String(input.batchId || ""));
  let batch = await readBatch(container, cohortId, input.batchId);
  if (!batch) throw new ImportError(404, "BAGRUT_IMPORT_NOT_FOUND");
  if (batch.revert) throw new ImportError(409, "BAGRUT_IMPORT_REVERTED");   // BGR42: a reverted batch never applies again
  if (batch.reportDigest !== input.reportDigest) throw new ImportError(409, "BAGRUT_IMPORT_REPORT_CHANGED");
  if (batch.ruleSetId !== ctx.ruleSetId) throw new ImportError(409, "BAGRUT_IMPORT_RULES_CHANGED");
  const strings = v => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x.length <= 200).slice(0, 20000) : []);
  if (batch.status === "previewed" && ctx.twoPerson) {
    // BGR41 — two-person import: the request is stored (recorded BEFORE it is); nothing of a student is written. One open request.
    if (approvalOpen(batch.approval, ctx.nowMs)) throw new ImportError(409, "BAGRUT_IMPORT_AWAITING_APPROVAL");
    const accepted = { otherClass: strings(input.acceptOtherClass), conflicts: strings(input.acceptConflicts) };
    try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.request", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, students: requestStudents(batch, accepted) } }); }
    catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
    const iso = new Date(ctx.nowMs).toISOString();
    let raced = false;
    batch = await storage.mutateJsonWithRetry(container, name, current => {
      if (!validBatch(current, cohortId, batch.batchId) || current.status !== "previewed" || approvalOpen(current.approval, ctx.nowMs)) { raced = true; return current; }
      return { ...current, approval: { requestedBy: ctx.actor, requestedAt: iso, expiresAt: new Date(ctx.nowMs + APPROVAL_MS).toISOString(), reportDigest: batch.reportDigest, accepted } };
    });
    if (raced) throw new ImportError(409, "BAGRUT_IMPORT_AWAITING_APPROVAL");   // another request (or an application) came first
    return { batchId: batch.batchId, status: batch.status, requested: true, approval: approvalView(batch, ctx.actor, ctx.nowMs), students: { applied: 0, unchanged: 0, skipped: 0 }, changes: 0, remaining: 0, progressed: 0 };
  }
  if (batch.status === "previewed") {
    // Recorded BEFORE anything is applied; the acceptance is fixed with the first application, so a resumed one applies the same.
    const eligible = batch.rows.filter(r => r.userId).length;
    try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.apply", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, rows: batch.rows.length, matched: eligible } }); }
    catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
    batch = await storage.mutateJsonWithRetry(container, name, current => (validBatch(current, cohortId, batch.batchId) && current.status === "previewed"
      ? { ...withoutApproval(current), status: "applying", accepted: { otherClass: strings(input.acceptOtherClass), conflicts: strings(input.acceptConflicts) }, appliedBy: ctx.actor } : current));
  }
  const acceptedRows = new Set(batch.accepted.otherClass), acceptedCells = new Set(batch.accepted.conflicts);
  const summary = { applied: 0, unchanged: 0, skipped: 0 };
  // BGR21 — this request's slice: it stops BEFORE a student once the budget or the count is used (never in the middle of one).
  // (deps.importSlice / deps.sliceClock: test seams for a smaller slice and a wall clock the test moves.)
  const clock = deps.sliceClock || Date.now;
  const { budgetMs = SLICE_BUDGET_MS, maxStudents = SLICE_MAX_STUDENTS } = deps.importSlice || {};
  const startedAt = clock();
  // The ledger entries of this slice, written every few students and also when the slice fails: an interruption loses none of what
  // was written to a record — and a lost entry would only make a student count as «unchanged» the next time, never apply twice.
  let ledger = {};
  const flush = async () => {
    const entries = ledger;
    if (!Object.keys(entries).length) return;
    ledger = {};
    batch = await storage.mutateJsonWithRetry(container, name, current => ({ ...current, applied: { ...current.applied, ...entries } }));
  };
  let changes = 0, pending = 0, worked = 0, progressed = 0, remaining = 0;
  try {
    for (const row of batch.rows) {
      if (!row.userId || !(row.state === "ready" || (row.state === "otherClass" && acceptedRows.has(row.key)))) continue;
      const done = batch.applied[row.userId];
      if (done) { summary[done.gone ? "skipped" : done.changed ? "applied" : "unchanged"]++; changes += done.changed; continue; }
      if (batch.status === "applied") continue;
      if (worked >= maxStudents || clock() - startedAt >= budgetMs) { remaining++; continue; }   // left for the next slice
      worked++;
      // The student must STILL be in the scope: a preview is not a permission. One who left is written in the ledger as gone, not retried.
      if (!(await readScopeStudent(container, scope, row.userId, deps))) {
        summary.skipped++; progressed++;
        ledger[row.userId] = { rev: null, changed: 0, gone: true };
        continue;
      }
      const accepted = new Set([...acceptedCells].filter(c => c.startsWith(row.key + ":")).map(c => c.slice(row.key.length + 1)));
      let result = null;
      for (let attempt = 0; attempt < STALE_RETRIES && !(result && result.ok); attempt++) {
        const { record } = await readRecord(container, cohortId, row.userId);
        const { ops } = planRow(record, row.values || {}, row.estimate || null, accepted);
        if (!ops.length) { result = { ok: true, rev: record.rev, changed: 0 }; break; }
        result = await saveStudent(container, ops, { cohortId, studentId: row.userId, expectedRev: record.rev, actor: ctx.actor, actorName: ctx.actorName, source: "import:" + batch.batchId, nowMs: ctx.nowMs, compiled, deps });
      }
      if (!result || !result.ok) { summary.skipped++; pending++; remaining++; continue; }   // still changing under us: left for the next application
      summary[result.changed ? "applied" : "unchanged"]++; changes += result.changed; progressed++;
      ledger[row.userId] = { rev: result.rev, changed: result.changed, ...(result.changed ? { keys: result.changeKeys || [] } : {}) };
      if (Object.keys(ledger).length >= LEDGER_FLUSH_EVERY) await flush();
      if (deps.afterStudent) await deps.afterStudent(row.userId);   // (a test seam: an interruption between two students)
    }
  } catch (e) {
    try { await flush(); } catch { /* the first failure is the one reported */ }
    throw e;
  }
  await flush();
  if (batch.status !== "applied" && pending === 0 && remaining === 0) batch = await storage.mutateJsonWithRetry(container, name, current => ({ ...current, status: "applied", appliedAt: new Date(ctx.nowMs).toISOString() }));
  // `remaining` — lines still to apply (the browser asks again while it is above 0 and the last slice made progress).
  return { batchId: batch.batchId, status: batch.status, students: summary, changes, remaining, progressed };
}

/**
 * BGR41 — ANOTHER coordinator approves the open request of a batch, for the report its author saw (its digest), under the same rules;
 * the batch then applies with the request's acceptances (its first slice here; the browser resumes the rest with «apply»). Recorded
 * BEFORE; checked again inside the compare-and-set, so a request cancelled, replaced or expired meanwhile approves nothing.
 */
async function approveImport(container, input, ctx) {
  const { scope, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const batch = await readBatch(container, cohortId, input.batchId);
  if (!batch) throw new ImportError(404, "BAGRUT_IMPORT_NOT_FOUND");
  const a = batch.status === "previewed" ? batch.approval : null;
  if (!a) throw new ImportError(409, "BAGRUT_NO_PENDING");
  const why = approvalRefusal(a, ctx);
  if (why) throw new ImportError(why[1], why[0]);
  if (a.reportDigest !== input.reportDigest || batch.reportDigest !== input.reportDigest) throw new ImportError(409, "BAGRUT_IMPORT_REPORT_CHANGED");
  if (batch.ruleSetId !== ctx.ruleSetId) throw new ImportError(409, "BAGRUT_IMPORT_RULES_CHANGED");
  try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.approve", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, requestedBy: a.requestedBy, students: requestStudents(batch, a.accepted) } }); }
  catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
  let refused = null;
  const iso = new Date(ctx.nowMs).toISOString();
  await storage.mutateJsonWithRetry(container, batchName(cohortId, batch.batchId), current => {
    const c = validBatch(current, cohortId, batch.batchId) && current.status === "previewed" ? current.approval : null;
    if (!c || c.requestedAt !== a.requestedAt) { refused = ["BAGRUT_NO_PENDING", 409]; return current; }
    refused = approvalRefusal(c, ctx);
    if (refused) return current;
    const { approval, ...rest } = current;
    return { ...rest, status: "applying", accepted: { otherClass: [...approval.accepted.otherClass], conflicts: [...approval.accepted.conflicts] }, appliedBy: approval.requestedBy, approvedBy: ctx.actor, approvedAt: iso };
  });
  if (refused) throw new ImportError(refused[1], refused[0]);
  return applyImport(container, { batchId: batch.batchId, reportDigest: input.reportDigest }, ctx);
}

/** BGR41 — the request is withdrawn (by its author) or declined (by another coordinator), open or expired. Recorded BEFORE. */
async function cancelImportRequest(container, input, ctx) {
  const { scope, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const batch = await readBatch(container, cohortId, input.batchId);
  if (!batch) throw new ImportError(404, "BAGRUT_IMPORT_NOT_FOUND");
  if (batch.status !== "previewed" || !batch.approval) throw new ImportError(409, "BAGRUT_NO_PENDING");
  try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.cancel", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, requestedBy: batch.approval.requestedBy, mine: batch.approval.requestedBy === ctx.actor } }); }
  catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
  let none = false;
  const next = await storage.mutateJsonWithRetry(container, batchName(cohortId, batch.batchId), current => {
    if (!validBatch(current, cohortId, batch.batchId) || current.status !== "previewed" || !current.approval) { none = true; return current; }
    return withoutApproval(current);
  });
  if (none) throw new ImportError(409, "BAGRUT_NO_PENDING");
  return { batch: batchSummary(next, ctx.actor, ctx.nowMs) };
}

// ── BGR42 — reverting a whole batch ──────────────────────────────────────────────────────────────────────────────────────────────
const REVERT_SOURCE = batchId => "revert:import:" + batchId;
const KEY_SKEW_MS = 10 * 60 * 1000;   // a batch applied before BGR42 has no keys in its ledger: its changes are found after its preview
const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const withoutRevertApproval = b => Object.fromEntries(Object.entries(b).filter(([key]) => key !== "revertApproval"));

/** The batch's changes that the student's record still lists (applied ones), read from the change log. */
async function batchChanges(container, cohortId, batch, record, entry) {
  let keys = Array.isArray(entry && entry.keys) ? entry.keys : null;
  if (!keys) { const since = Date.parse(batch.createdAt) - KEY_SKEW_MS; keys = record.changeKeys.filter(k => changeKeyMs(k) >= since); }
  const listed = new Set(record.changeKeys);
  const docs = await storage.mapConcurrent(keys.filter(k => listed.has(k)), storage.getReadConcurrency(), k => readChange(container, cohortId, k));
  return docs.filter(d => d && d.source === "import:" + batch.batchId && d.studentId === record.studentId);
}

/** What reverting these changes does to the record as it stands NOW. A value changed since is KEPT: never overwritten. */
function revertPlan(record, changes) {
  const ops = [];
  let already = 0, kept = 0;
  for (const c of changes) {
    let current, op;
    if (c.kind === "grade.import") {
      current = (record.grades[c.questionnaire] || []).find(a => a.attemptId === c.attemptId) || null;
      op = { kind: "restore", target: "grade", questionnaire: c.questionnaire, attemptId: c.attemptId, value: c.before };
    } else if (c.kind === "estimate.set") {
      current = record.estimate ?? null;
      op = { kind: "restore", target: "estimate", value: c.before };
    } else { kept++; continue; }                                    // not what an import writes: never touched
    if (sameValue(current, c.after)) ops.push(op);
    else if (sameValue(current, c.before)) already++;
    else kept++;
  }
  return { ops, already, kept };
}

/**
 * Reverts an APPLIED batch, one bounded slice per request like its application (BGR21), resumable and idempotent: a student done is
 * in the ledger, and a value already restored counts as «already». Recorded BEFORE it starts. On a two-person layer the first request
 * only stores a request to revert, approved by ANOTHER coordinator (approveRevert); once reverting, any coordinator resumes it.
 * → { batchId, status: "reverting" | "reverted", counts, remaining, progressed } | { requested: true, revertApproval }
 */
async function revertImport(container, input, ctx) {
  const { scope, compiled, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const name = batchName(cohortId, String(input.batchId || ""));
  let batch = await readBatch(container, cohortId, input.batchId);
  if (!batch) throw new ImportError(404, "BAGRUT_IMPORT_NOT_FOUND");
  if (!batch.revert && batch.status !== "applied") throw new ImportError(409, "BAGRUT_IMPORT_NOT_APPLIED");
  const iso = new Date(ctx.nowMs).toISOString();
  const recordStrict = async event => {
    try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, ...event }); }
    catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
  };
  const students = Object.keys(batch.applied || {}).filter(id => batch.applied[id] && batch.applied[id].changed > 0).sort();
  if (!batch.revert && ctx.twoPerson) {
    if (approvalOpen(batch.revertApproval, ctx.nowMs)) throw new ImportError(409, "BAGRUT_REVERT_AWAITING_APPROVAL");
    await recordStrict({ action: "bagrut.import.revert-request", details: { batchId: batch.batchId, students: students.length } });
    let raced = false;
    batch = await storage.mutateJsonWithRetry(container, name, current => {
      if (!validBatch(current, cohortId, batch.batchId) || current.revert || approvalOpen(current.revertApproval, ctx.nowMs)) { raced = true; return current; }
      return { ...current, revertApproval: { requestedBy: ctx.actor, requestedAt: iso, expiresAt: new Date(ctx.nowMs + APPROVAL_MS).toISOString() } };
    });
    if (raced) throw new ImportError(409, "BAGRUT_REVERT_AWAITING_APPROVAL");
    return { batchId: batch.batchId, requested: true, batch: batchSummary(batch, ctx.actor, ctx.nowMs) };
  }
  if (!batch.revert) {
    await recordStrict({ action: "bagrut.import.revert", details: { batchId: batch.batchId, students: students.length } });
    batch = await storage.mutateJsonWithRetry(container, name, current => (validBatch(current, cohortId, batch.batchId) && !current.revert
      ? { ...withoutRevertApproval(current), revert: { status: "reverting", by: ctx.actor, startedAt: iso, students: {} } } : current));
  }
  const clock = deps.sliceClock || Date.now;
  const { budgetMs = SLICE_BUDGET_MS, maxStudents = SLICE_MAX_STUDENTS } = deps.importSlice || {};
  const sliceStart = clock();
  let done = {};
  const flushRevert = async () => {
    const entries = done;
    if (!Object.keys(entries).length) return;
    done = {};
    batch = await storage.mutateJsonWithRetry(container, name, current => ({ ...current, revert: { ...current.revert, students: { ...current.revert.students, ...entries } } }));
  };
  let pending = 0, visited = 0, progressed = 0, remaining = 0;
  try {
    for (const userId of students) {
      if (batch.revert.students[userId] || batch.revert.status === "reverted") continue;
      if (visited >= maxStudents || clock() - sliceStart >= budgetMs) { remaining++; continue; }   // left for the next slice
      visited++;
      if (!(await readScopeStudent(container, scope, userId, deps))) { done[userId] = { reverted: 0, already: 0, kept: 0, gone: true }; progressed++; continue; }
      let result = null, plan = null;
      for (let attempt = 0; attempt < STALE_RETRIES && !(result && result.ok); attempt++) {
        const { record } = await readRecord(container, cohortId, userId);
        plan = revertPlan(record, await batchChanges(container, cohortId, batch, record, batch.applied[userId]));
        if (!plan.ops.length) { result = { ok: true, changed: 0 }; break; }
        try {
          result = await saveStudent(container, plan.ops, { cohortId, studentId: userId, expectedRev: record.rev, actor: ctx.actor, actorName: ctx.actorName, source: REVERT_SOURCE(batch.batchId), nowMs: ctx.nowMs, compiled, deps });
        } catch (e) {
          // The active rules no longer read a value it would put back (a questionnaire removed since): nothing of the student is
          // written, and every value is counted as KEPT with the reason — for the coordinator to decide, never a silent loss.
          if (!(e instanceof RecordError)) throw e;
          result = { ok: true, changed: 0, refused: e.code };
        }
      }
      if (!result || !result.ok) { pending++; remaining++; continue; }   // still changing under us: left for the next request
      done[userId] = result.refused ? { reverted: 0, already: plan.already, kept: plan.kept + plan.ops.length, refused: result.refused } : { reverted: result.changed, already: plan.already, kept: plan.kept };
      progressed++;
      if (Object.keys(done).length >= LEDGER_FLUSH_EVERY) await flushRevert();
    }
  } catch (e) {
    try { await flushRevert(); } catch { /* the first failure is the one reported */ }
    throw e;
  }
  await flushRevert();
  if (batch.revert.status !== "reverted" && pending === 0 && remaining === 0) {
    batch = await storage.mutateJsonWithRetry(container, name, current => ({ ...current, revert: { ...current.revert, status: "reverted", finishedAt: iso } }));
  }
  return { batchId: batch.batchId, status: batch.revert.status, counts: revertCounts(batch.revert), remaining, progressed };
}

/** BGR42 — ANOTHER coordinator approves the open request to revert; the revert then starts (its first slice here). Recorded BEFORE. */
async function approveRevert(container, input, ctx) {
  const { scope, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const batch = await readBatch(container, cohortId, input.batchId);
  if (!batch) throw new ImportError(404, "BAGRUT_IMPORT_NOT_FOUND");
  const a = !batch.revert ? batch.revertApproval : null;
  if (!a) throw new ImportError(409, "BAGRUT_NO_PENDING");
  const why = approvalRefusal(a, ctx);
  if (why) throw new ImportError(why[1], why[0]);
  try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.revert-approve", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, requestedBy: a.requestedBy } }); }
  catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
  const iso = new Date(ctx.nowMs).toISOString();
  let refused = null;
  await storage.mutateJsonWithRetry(container, batchName(cohortId, batch.batchId), current => {
    const c = validBatch(current, cohortId, batch.batchId) && !current.revert ? current.revertApproval : null;
    if (!c || c.requestedAt !== a.requestedAt) { refused = ["BAGRUT_NO_PENDING", 409]; return current; }
    refused = approvalRefusal(c, ctx);
    if (refused) return current;
    return { ...withoutRevertApproval(current), revert: { status: "reverting", by: c.requestedBy, approvedBy: ctx.actor, startedAt: iso, students: {} } };
  });
  if (refused) throw new ImportError(refused[1], refused[0]);
  return revertImport(container, { batchId: batch.batchId }, ctx);
}

/** BGR42 — the request to revert is withdrawn (its author) or declined (another coordinator). Recorded BEFORE. */
async function cancelRevertRequest(container, input, ctx) {
  const { scope, deps = {} } = ctx;
  const cohortId = scope.cohort.cohortId;
  const batch = await readBatch(container, cohortId, input.batchId);
  if (!batch) throw new ImportError(404, "BAGRUT_IMPORT_NOT_FOUND");
  if (batch.revert || !batch.revertApproval) throw new ImportError(409, "BAGRUT_NO_PENDING");
  try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.revert-cancel", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, requestedBy: batch.revertApproval.requestedBy, mine: batch.revertApproval.requestedBy === ctx.actor } }); }
  catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
  let none = false;
  const next = await storage.mutateJsonWithRetry(container, batchName(cohortId, batch.batchId), current => {
    if (!validBatch(current, cohortId, batch.batchId) || current.revert || !current.revertApproval) { none = true; return current; }
    return withoutRevertApproval(current);
  });
  if (none) throw new ImportError(409, "BAGRUT_NO_PENDING");
  return { batch: batchSummary(next, ctx.actor, ctx.nowMs) };
}

module.exports = { ImportError, isBatchId, batchName, importsPrefix, canonical, planRow, previewImport, applyImport, approveImport, cancelImportRequest, revertImport, approveRevert, cancelRevertRequest, readBatch, listBatches, batchSummary, studentIdByIdentity, MAX_GRID_BYTES, APPROVAL_MS };
