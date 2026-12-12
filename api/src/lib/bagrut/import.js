const crypto = require("crypto");
const storage = require("../platform-storage");
const { normalizeIdentityNumber, isSafeId } = require("../roster-input");
const { studentCodeHash } = require("../student-auth");
const { recordAuditEventStrict } = require("../audit-log");
const { dataPrefix } = require("./rulesets");
const { readScopeStudent } = require("./scope");
const { WORKBOOK_ATTEMPT_ID, readRecord, saveStudent } = require("./records");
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
const validBatch = (doc, cohortId, id) => Boolean(doc && typeof doc === "object" && doc.schemaVersion === 1 && doc.batchId === id && doc.cohortId === cohortId && Array.isArray(doc.rows) && ["previewed", "applying", "applied"].includes(doc.status));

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
  const earlier = (await storage.listJson(container, importsPrefix(cohortId))).filter(b => b && b.status === "applied" && b.contentHash === contentHash).map(b => b.batchId).sort();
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
const batchSummary = b => ({ batchId: b.batchId, status: b.status, createdAt: b.createdAt, createdBy: b.createdBy, appliedAt: b.appliedAt || "", contentHash: b.contentHash, rows: b.rows.length, applied: Object.keys(b.applied || {}).length });
async function listBatches(container, cohortId) {
  return (await storage.listJson(container, importsPrefix(cohortId))).filter(b => b && validBatch(b, cohortId, b.batchId)).map(batchSummary).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) || a.batchId.localeCompare(b.batchId));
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
  if (batch.reportDigest !== input.reportDigest) throw new ImportError(409, "BAGRUT_IMPORT_REPORT_CHANGED");
  if (batch.ruleSetId !== ctx.ruleSetId) throw new ImportError(409, "BAGRUT_IMPORT_RULES_CHANGED");
  const strings = v => (Array.isArray(v) ? v.filter(x => typeof x === "string" && x.length <= 200).slice(0, 20000) : []);
  if (batch.status === "previewed") {
    // Recorded BEFORE anything is applied; the acceptance is fixed with the first application, so a resumed one applies the same.
    const eligible = batch.rows.filter(r => r.userId).length;
    try { await (deps.recordAuditEventStrict || recordAuditEventStrict)(container, { actor: ctx.actor, action: "bagrut.import.apply", targetType: "bagrut-cohort", targetId: cohortId, targetLabel: scope.cohort.label, details: { batchId: batch.batchId, rows: batch.rows.length, matched: eligible } }); }
    catch { throw new ImportError(503, "AUDIT_UNAVAILABLE"); }
    batch = await storage.mutateJsonWithRetry(container, name, current => (validBatch(current, cohortId, batch.batchId) && current.status === "previewed"
      ? { ...current, status: "applying", accepted: { otherClass: strings(input.acceptOtherClass), conflicts: strings(input.acceptConflicts) }, appliedBy: ctx.actor } : current));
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
      ledger[row.userId] = { rev: result.rev, changed: result.changed };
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

module.exports = { ImportError, isBatchId, batchName, importsPrefix, canonical, planRow, previewImport, applyImport, readBatch, listBatches, batchSummary, studentIdByIdentity, MAX_GRID_BYTES };
