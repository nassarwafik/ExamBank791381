// BGR4 — «بجروتي+»: the Excel import end to end (docs/enterprise-bagrut-bgr-plan.md §4.9, §6, §12 acceptance of BGR4):
// the synthetic class workbook is READ from its real .xlsx by the browser's reader, reported by the API, confirmed and applied.
// «A whole class imports from the fixture; the report lists every planted defect; importing the same file twice changes nothing;
// an interrupted application resumes.» Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ALIA, BASIL, CARMEL, DANA, OWNER_ID, platform, req, own, cohortWithCoordinator, stepUp, snapshot, activateSeedRules } from "./fixtures/bagrut-platform.js";
import { readXlsxWorkbook } from "../../src/reports/xlsxRead.ts";

const cjs = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const { handler: imports } = await import("../src/functions/bagrut-import.js");
const { handler: records } = await import("../src/functions/bagrut-records.js");
const { AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { ACCESS_CONTROL_DOC } = await import("../src/lib/access/access-mode.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { studentCodeHash } = await import("../src/lib/student-auth.js");
const { buildRevision } = cjs("../src/lib/access/revisions.js");
const { recordName, BAGRUT_CHANGES } = cjs("../src/lib/bagrut/records.js");
const { batchName, importsPrefix, canonical } = cjs("../src/lib/bagrut/import.js");
const { SENSITIVE_WINDOW_MS } = cjs("../src/lib/identity/teacher-mfa.js");

const expected = JSON.parse(readFileSync(join(HERE, "fixtures", "bagrut", "expected.json"), "utf8"));
const grid = await readXlsxWorkbook(readFileSync(join(HERE, "fixtures", "bagrut", "sample-class-workbook.xlsx")));
const SHEETS = { "יב 01": "cA", "יב 02": "cB", "יב 03": "cC" };
const NOBODY = "000000136", OUTSIDE = "000000135", MOVED = "000000113", TWICE = "000000101";
const userIdOf = identity => "u" + identity.slice(-3);
const call = (handler, p, who, { action = "", body = null, query = null, deps = {} } = {}) => handler(req({ method: body ? "POST" : "GET", action, body: body || {}, query, token: p.token[who] || who }), { ...p.deps, ...deps });
const changes = (p, cohortId) => p.mem.names(BAGRUT_CHANGES(cohortId));

/** The cohort with three homeroom classes, and a student account for every identity number of the workbook — except three, on purpose. */
async function school() {
  const p = platform();
  p.mem.setJson("platform/classes/cC.json", { schemaVersion: 1, classId: "cC", name: "يب 03 تجريبي", ownerId: BASIL, studentIds: [] });
  p.mem.setJson("platform/classes/cOut.json", { schemaVersion: 1, classId: "cOut", name: "صف خارج الطبقة", ownerId: DANA, studentIds: [] });
  const byClass = { cA: [], cB: [], cC: [], cOut: [] };
  const seen = new Set();
  for (const s of expected.students) {
    if (seen.has(s.identity) || s.identity === NOBODY) continue;      // NOBODY has no account at all
    seen.add(s.identity);
    // OUTSIDE has an account, in a class that is not a homeroom of the cohort; MOVED sits in another homeroom than its sheet's.
    const classId = s.identity === OUTSIDE ? "cOut" : s.identity === MOVED ? "cA" : SHEETS[s.sheet];
    const userId = userIdOf(s.identity), ownerId = classId === "cA" ? ALIA : classId === "cOut" ? DANA : BASIL;
    p.mem.setJson("platform/users/" + userId + ".json", { schemaVersion: 3, role: "student", userId, displayName: "حساب " + userId, classId, ownerId, identityNumber: s.identity, code: s.identity });
    p.mem.setJson("platform/auth/" + studentCodeHash(s.identity) + ".json", { userId });
    byClass[classId].push(userId);
  }
  for (const [classId, ids] of Object.entries(byClass)) p.mem.setJson("platform/classes/" + classId + ".json", { ...p.mem.getJson("platform/classes/" + classId + ".json"), studentIds: ids });
  const { cohortId, secret } = await cohortWithCoordinator(p);
  await own(p, "add-homeroom", { cohortId, classId: "cC" });
  await activateSeedRules(p, cohortId);
  return { p, cohortId, secret };
}
const preview = (p, cohortId, extra = {}, who = CARMEL) => call(imports, p, who, { action: "preview", body: { cohortId, grid, sheetClasses: SHEETS, ...extra } });
const apply = (p, cohortId, pre, extra = {}, deps = {}) => call(imports, p, CARMEL, { action: "apply", body: { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest, ...extra }, deps });

let p, cohortId, secret;
beforeEach(async () => { ({ p, cohortId, secret } = await school()); });

describe("BGR4 — the report of a workbook (preview)", () => {
  it("lists every planted defect, and writes nothing of a student", async () => {
    const before = snapshot(p.mem, [importsPrefix(cohortId)]);
    const r = await preview(p, cohortId);
    expect(r.status).toBe(200);
    expect(snapshot(p.mem, [importsPrefix(cohortId)])).toBe(before);
    const { report } = r.jsonBody;
    const kinds = kind => report.findings.filter(f => f.kind === kind);
    expect(kinds("crossSubjectReference").map(f => [f.sheet, f.column, f.subjectId])).toEqual([["יב 02", "R", "hebrew"]]);                       // 1
    expect(kinds("brokenReference").map(f => [f.sheet, f.column, f.subjectId])).toEqual([["יב 02", "X", "arabic3"]]);                            // 2
    expect(kinds("formulaWeightsDiffer").filter(f => f.subjectId === "history").map(f => [f.sheet, f.column])).toEqual([["יב 01", "H"], ["יב 03", "I"]]);   // 3
    expect(kinds("blankTreatedAsZero").reduce((n, f) => n + f.cells.length, 0)).toBe(463);                                                       // 4
    expect(kinds("textStatus").map(f => f.cells[0])).toEqual(["AP8", "U11", "U15"]);                                                             // 5
    expect(kinds("duplicateIdentity").map(f => f.cells)).toEqual([["יב 01!7", "יב 03!19"]]);                                                      // 6
    expect(kinds("titleNamesOtherClass").map(f => [f.sheet, f.cells[0]])).toEqual([["יב 03", "M3"]]);                                             // 7
    // Every final the workbook shows that is not the engine's, with the reason — the list computed independently of the engine.
    expect(report.differences.map(d => d.sheet + "!" + d.cell)).toEqual(expected.students.flatMap(s => s.differences.map(d => s.sheet + "!" + d.cell)));
    expect([report.finals, report.differences.length]).toEqual([488, 465]);
    expect(report.counts).toEqual({ ready: 34, otherClass: 1, noStudentInLayer: 2, identityInvalid: 0, duplicateIdentity: 2, sheetNotMapped: 0 });
  });
  it("an identity number that matches nobody and one that matches a student outside the cohort get the same answer", async () => {
    const rows = (await preview(p, cohortId)).jsonBody.report.rows;
    const at = identity => { const s = expected.students.find(x => x.identity === identity); return rows.find(r => r.sheet === s.sheet && r.row === s.row); };
    const strip = r => ({ state: r.state, changes: r.changes, conflicts: r.conflicts });
    expect(strip(at(NOBODY))).toEqual({ state: "noStudentInLayer", changes: 0, conflicts: [] });
    expect(strip(at(OUTSIDE))).toEqual(strip(at(NOBODY)));
    expect(at(MOVED).state).toBe("otherClass");
    expect(rows.filter(r => r.state === "duplicateIdentity").map(r => r.sheet + "!" + r.row)).toEqual(["יב 01!7", "יב 03!19"]);
  });
  it("the batch and the report carry no identity number and no name: a line is its sheet and row", async () => {
    const r = await preview(p, cohortId);
    const batch = JSON.stringify(p.mem.getJson(batchName(cohortId, r.jsonBody.batchId)));
    for (const text of [batch, JSON.stringify(r.jsonBody)]) expect((text.match(/(?<!\d)000000\d{3}(?!\d)|תלמיד בדיקה|حساب u/) || [null])[0]).toBe(null);
    expect(batch).toContain('"userId":"u102"');
    expect(Object.keys(p.mem.getJson(batchName(cohortId, r.jsonBody.batchId)).rows.find(x => x.state === "noStudentInLayer"))).toEqual(["key", "state"]);
  });
  it("a sheet the coordinator did not map to a homeroom class is not imported; nothing is guessed from its name", async () => {
    const r = await preview(p, cohortId, { sheetClasses: { "יב 01": "cA", "יב 02": "cOut", "יב 03": "ghost" } });
    expect(r.jsonBody.report.sheets.map(s => [s.name, s.classId])).toEqual([["יב 01", "cA"], ["יב 02", null], ["יב 03", null]]);
    expect(r.jsonBody.report.counts.sheetNotMapped).toBe(25);
  });
  it("refuses a grid it cannot read, and a cohort without rules", async () => {
    const bad = await preview(p, cohortId, { grid: { sheets: [{ name: "x", merges: [], cells: { "../x": { v: 1 } } }] } });
    expect([bad.status, bad.jsonBody.code, bad.jsonBody.problems]).toEqual([400, "BAGRUT_IMPORT_WORKBOOK_INVALID", ["GRID_BOUNDS"]]);
    expect((await preview(p, cohortId, { grid: null })).jsonBody.code).toBe("BAGRUT_IMPORT_WORKBOOK_INVALID");
    const fresh = platform();
    const other = await cohortWithCoordinator(fresh);
    expect((await preview(fresh, other.cohortId)).jsonBody.code).toBe("BAGRUT_NO_RULESET");
  });
});

describe("BGR4 — applying the report", () => {
  it("a whole class imports: every ready student's raw grades and statuses, recorded like a manual entry, and the engine agrees", async () => {
    const pre = await preview(p, cohortId);
    const done = await apply(p, cohortId, pre);
    expect([done.status, done.jsonBody.status, done.jsonBody.students]).toEqual([200, "applied", { applied: 34, unchanged: 0, skipped: 0 }]);   // 39 lines: 2 duplicated, 2 without a student of the layer, 1 of another homeroom
    let checked = 0;
    for (const s of expected.students) {
      const row = pre.jsonBody.report.rows.find(r => r.sheet === s.sheet && r.row === s.row);
      if (row.state !== "ready") { continue; }
      const record = p.mem.getJson(recordName(cohortId, userIdOf(s.identity)));
      const numbers = Object.fromEntries(Object.entries(record.grades).filter(([, a]) => a[0].status === "graded").map(([k, a]) => [k, a[0].exam]).sort());
      const statuses = Object.fromEntries(Object.entries(record.grades).filter(([, a]) => a[0].status !== "graded").map(([k, a]) => [k, a[0].status]).sort());
      expect({ at: s.sheet + "!" + s.row, numbers, statuses }).toEqual({ at: s.sheet + "!" + s.row, numbers: s.grades, statuses: s.statuses });
      expect(Object.values(record.grades).every(a => a.length === 1 && a[0].attemptId === "wb" && a[0].source === "import:" + pre.jsonBody.batchId && a[0].enteredBy === CARMEL)).toBe(true);
      checked++;
    }
    expect(checked).toBe(34);
    expect(done.jsonBody.changes).toBe(changes(p, cohortId).length);
    // The engine's results through the API equal the independently computed ones (the complete student of sheet יב 01, row 20).
    const s = expected.students.find(x => x.sheet === "יב 01" && x.row === 20);
    await call(records, p, CARMEL, { action: "save", body: { cohortId, scope: "layer", students: [{ studentId: userIdOf(s.identity), expectedRev: 1, ops: [{ kind: "plan.set", trackId: null, subjects: ["history", "ict", "civics", "math3"], schoolItemsDone: [] }] }] } });
    const card = await call(records, p, CARMEL, { query: { cohortId, scope: "layer", studentId: userIdOf(s.identity) } });
    for (const id of ["history", "ict", "civics", "math3"]) expect([id, card.jsonBody.results.subjects[id].final, card.jsonBody.results.subjects[id].passed]).toEqual([id, s.subjects[id].final, s.subjects[id].passed]);
    expect([card.jsonBody.results.subjects.history.final, card.jsonBody.results.subjects.ict.final]).toEqual([50, 54]);   // the workbook showed 55 for History
    // One platform audit event for the batch, before it; one per student after — none with a value.
    const events = p.mem.names(AUDIT_PREFIX).map(n => p.mem.getJson(n));
    expect(events.filter(e => e.action === "bagrut.import.apply").map(e => e.details)).toEqual([{ batchId: pre.jsonBody.batchId, rows: 39, matched: 35 }]);
    expect(events.filter(e => e.action === "bagrut.record.changed" && e.details.source === "import:" + pre.jsonBody.batchId).length).toBe(34);
  });
  it("only the report the coordinator saw is applied, under the rules it was computed with, with a recent second factor", async () => {
    const pre = await preview(p, cohortId);
    const before = snapshot(p.mem);
    expect((await call(imports, p, CARMEL, { action: "apply", body: { cohortId, batchId: pre.jsonBody.batchId, reportDigest: "0".repeat(64) } })).jsonBody.code).toBe("BAGRUT_IMPORT_REPORT_CHANGED");
    expect((await call(imports, p, CARMEL, { action: "apply", body: { cohortId, batchId: "ib_0000000000000000", reportDigest: pre.jsonBody.reportDigest } })).jsonBody.code).toBe("BAGRUT_IMPORT_NOT_FOUND");
    const noAudit = await apply(p, cohortId, pre, {}, { recordAuditEventStrict: async () => { throw new Error("audit down"); } });
    expect([noAudit.status, noAudit.jsonBody.code, snapshot(p.mem) === before]).toEqual([503, "AUDIT_UNAVAILABLE", true]);
    p.clock.t += SENSITIVE_WINDOW_MS;
    expect((await apply(p, cohortId, pre)).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect(snapshot(p.mem)).toBe(before);
    await stepUp(p, secret);
    await activateSeedRules(p, cohortId, rules => ({ ...rules, passMark: 60 }));     // the cohort's rules change after the preview
    expect((await apply(p, cohortId, pre)).jsonBody.code).toBe("BAGRUT_IMPORT_RULES_CHANGED");
    expect(changes(p, cohortId)).toEqual([]);
  });
  it("importing the same file twice changes nothing", async () => {
    const first = await preview(p, cohortId);
    await apply(p, cohortId, first);
    const after = snapshot(p.mem, [importsPrefix(cohortId), AUDIT_PREFIX, "platform/audit-index/"]);
    const count = changes(p, cohortId).length;
    // Applying the same batch again: the same answer, nothing written.
    const again = await apply(p, cohortId, first);
    expect([again.jsonBody.status, again.jsonBody.students, changes(p, cohortId).length]).toEqual(["applied", { applied: 34, unchanged: 0, skipped: 0 }, count]);
    // The same file again: the report says it was applied, every line would change nothing, and applying it writes no change.
    const second = await preview(p, cohortId);
    const pending = state => second.jsonBody.report.rows.filter(r => r.state === state).reduce((n, r) => n + r.changes, 0);
    expect([second.jsonBody.contentHash === first.jsonBody.contentHash, second.jsonBody.alreadyApplied, pending("ready")]).toEqual([true, [first.jsonBody.batchId], 0]);
    expect(pending("otherClass")).toBeGreaterThan(0);   // the line of another homeroom was not accepted, so it is still to do
    const reapplied = await apply(p, cohortId, second);
    expect([reapplied.jsonBody.students, reapplied.jsonBody.changes, changes(p, cohortId).length]).toEqual([{ applied: 0, unchanged: 34, skipped: 0 }, 0, count]);
    expect(snapshot(p.mem, [importsPrefix(cohortId), AUDIT_PREFIX, "platform/audit-index/"])).toBe(after);
    // The grid's content, not the order its keys arrived in, is what the hash names.
    const shuffled = { sheets: grid.sheets.map(s => ({ cells: Object.fromEntries(Object.entries(s.cells).reverse()), merges: s.merges, name: s.name })) };
    expect([canonical(shuffled) === canonical(grid), (await preview(p, cohortId, { grid: shuffled })).jsonBody.contentHash]).toEqual([true, first.jsonBody.contentHash]);
  });
  it("a value the workbook changed since the last import EDITS the one workbook attempt: it never piles up attempts", async () => {
    await apply(p, cohortId, await preview(p, cohortId));
    const s = expected.students.find(x => x.sheet === "יב 01" && x.row === 20), userId = userIdOf(s.identity);
    expect(grid.sheets[1].cells.AS20).toEqual({ v: s.grades["ict.ext"] });                 // the ICT external exam of that line
    const corrected = { sheets: grid.sheets.map((sheet, i) => (i === 1 ? { ...sheet, cells: { ...sheet.cells, AS20: { v: 45 } } } : sheet)) };
    p.clock.t += 60_000;
    const pre = await preview(p, cohortId, { grid: corrected });
    expect([pre.jsonBody.alreadyApplied, pre.jsonBody.report.rows.filter(r => r.changes > 0 && r.state === "ready").map(r => [r.sheet, r.row, r.changes])]).toEqual([[], [["יב 01", 20, 1]]]);
    const done = await apply(p, cohortId, pre);
    expect([done.jsonBody.students, done.jsonBody.changes]).toEqual([{ applied: 1, unchanged: 33, skipped: 0 }, 1]);
    const attempts = p.mem.getJson(recordName(cohortId, userId)).grades["ict.ext"];
    expect(attempts.map(a => [a.attemptId, a.exam])).toEqual([["wb", 45]]);
    const change = changes(p, cohortId).map(n => p.mem.getJson(n)).find(c => c.studentId === userId && c.source === "import:" + pre.jsonBody.batchId);
    expect([change.kind, change.before.exam, change.after.exam]).toEqual(["grade.import", s.grades["ict.ext"], 45]);   // the old value is kept in the change
  });
  it("an interrupted application resumes where it stopped: no student twice, none missed", async () => {
    const pre = await preview(p, cohortId);
    let n = 0;
    const interrupted = await apply(p, cohortId, pre, {}, { afterStudent: async () => { if (++n === 5) throw new Error("the function host was recycled"); } });
    expect(interrupted.status).toBe(503);
    const mid = p.mem.getJson(batchName(cohortId, pre.jsonBody.batchId));
    expect([mid.status, Object.keys(mid.applied).length]).toEqual(["applying", 5]);
    const partial = changes(p, cohortId).length;
    const resumed = await apply(p, cohortId, pre);
    expect([resumed.jsonBody.status, resumed.jsonBody.students]).toEqual(["applied", { applied: 34, unchanged: 0, skipped: 0 }]);
    expect(changes(p, cohortId).length).toBeGreaterThan(partial);
    // Exactly what one uninterrupted application writes.
    const clean = await school();
    const cleanPre = await preview(clean.p, clean.cohortId);
    await apply(clean.p, clean.cohortId, cleanPre);
    expect(changes(p, cohortId).length).toBe(changes(clean.p, clean.cohortId).length);
    for (const s of expected.students.slice(1, 8)) expect(JSON.stringify(p.mem.getJson(recordName(cohortId, userIdOf(s.identity))).grades).replace(/"enteredAt":"[^"]*"|ib_[a-f0-9]{16}/g, "")).toBe(JSON.stringify(clean.p.mem.getJson(recordName(clean.cohortId, userIdOf(s.identity))).grades).replace(/"enteredAt":"[^"]*"|ib_[a-f0-9]{16}/g, ""));
  });
  it("a student of another homeroom is imported only when accepted; a duplicated identity never; one who left is skipped", async () => {
    const pre = await preview(p, cohortId);
    const moved = pre.jsonBody.report.rows.find(r => r.state === "otherClass");
    const leaving = expected.students.find(s => s.sheet === "יב 02" && s.identity !== MOVED);
    p.mem.setJson("platform/users/" + userIdOf(leaving.identity) + ".json", { ...p.mem.getJson("platform/users/" + userIdOf(leaving.identity) + ".json"), archived: true });   // leaves after the preview
    const done = await apply(p, cohortId, pre, { acceptOtherClass: [moved.key] });
    expect([done.jsonBody.status, done.jsonBody.students]).toEqual(["applied", { applied: 34, unchanged: 0, skipped: 1 }]);   // 34 ready − 1 who left + 1 accepted from another homeroom
    expect(p.mem.has(recordName(cohortId, userIdOf(MOVED)))).toBe(true);
    expect(p.mem.has(recordName(cohortId, userIdOf(leaving.identity)))).toBe(false);
    expect(p.mem.has(recordName(cohortId, userIdOf(TWICE)))).toBe(false);          // both of its lines were blocked
    expect(p.mem.has(recordName(cohortId, userIdOf(OUTSIDE)))).toBe(false);
  });
  it("a manual entry is never overwritten: a disagreeing workbook value is a conflict, imported only when accepted", async () => {
    const s = expected.students.find(x => x.sheet === "יב 01" && x.row === 20), userId = userIdOf(s.identity);
    await call(records, p, ALIA, { action: "save", body: { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId: userId, expectedRev: 0, ops: [{ kind: "grade.set", questionnaire: "ict.ext", status: "graded", exam: 90 }, { kind: "grade.set", questionnaire: "ict.alt", status: "graded", exam: s.grades["ict.alt"] }, { kind: "estimate.set", estimate: "slim" }] }] } });
    const pre = await preview(p, cohortId);
    const row = pre.jsonBody.report.rows.find(r => r.sheet === "יב 01" && r.row === 20);
    expect(row.conflicts.sort()).toEqual(["estimate", "ict.ext"]);                 // ict.alt was entered by hand with the same value: nothing to do
    await apply(p, cohortId, pre);
    let record = p.mem.getJson(recordName(cohortId, userId));
    expect([record.grades["ict.ext"].map(a => [a.attemptId === "wb", a.exam]), record.grades["ict.alt"].length, record.estimate]).toEqual([[[false, 90]], 1, "slim"]);
    // Accepted: the workbook's value is added beside the manual one, which stays as it was.
    p.clock.t += 60_000;
    const next = await preview(p, cohortId);
    await apply(p, cohortId, next, { acceptConflicts: [row.key + ":ict.ext", row.key + ":estimate"] });
    record = p.mem.getJson(recordName(cohortId, userId));
    expect([record.grades["ict.ext"].map(a => [a.attemptId === "wb", a.exam]), record.estimate]).toEqual([[[false, 90], [true, s.grades["ict.ext"]]], "chance"]);
  });
});

describe("BGR4 — a refusal per role, and the module's guards", () => {
  it("the import is the layer coordinator's: a homeroom teacher and a teacher without a scope get nothing", async () => {
    const pre = await preview(p, cohortId);
    const before = snapshot(p.mem);
    for (const who of [ALIA, BASIL, DANA]) {
      expect([who, (await call(imports, p, who, { query: { cohortId } })).status]).toEqual([who, 404]);
      expect([who, (await preview(p, cohortId, {}, who)).status]).toEqual([who, 404]);
      expect([who, (await call(imports, p, who, { action: "apply", body: { cohortId, batchId: pre.jsonBody.batchId, reportDigest: pre.jsonBody.reportDigest, scope: "homeroom", classId: "cA" } })).status]).toEqual([who, 404]);
    }
    p.signIn(CARMEL);
    const signedIn = snapshot(p.mem);
    expect((await preview(p, cohortId)).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect((await call(imports, p, CARMEL, { query: { cohortId } })).jsonBody.code).toBe("BAGRUT_STEP_UP_REQUIRED");
    expect(snapshot(p.mem)).toBe(signedIn);
    expect(before.length).toBeGreaterThan(0);
  });
  it("the coordinator lists the batches and the homeroom classes to map the sheets to", async () => {
    const pre = await preview(p, cohortId);
    const list = await call(imports, p, CARMEL, { query: { cohortId } });
    expect([list.jsonBody.batches.map(b => [b.batchId, b.status, b.rows, b.applied]), list.jsonBody.homerooms.map(h => h.classId)]).toEqual([[[pre.jsonBody.batchId, "previewed", 39, 0]], ["cA", "cB", "cC"]]);
    expect((await call(imports, p, CARMEL, { query: { cohortId, batchId: pre.jsonBody.batchId } })).jsonBody.batch.status).toBe("previewed");
    expect((await call(imports, p, CARMEL, { query: { cohortId, batchId: "ib_00000000000000ff" } })).status).toBe(404);
  });
  it("in the enforce mode the import asks its own capability: the coordinator's first preset does not carry it, the second does", async () => {
    p.mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    const give = version => {
      const { revision } = buildRevision({ accountId: CARMEL, presetId: "bagrut-layer-coordinator", presetVersion: version, createdBy: "owner:" + OWNER_ID });
      p.mem.setJson("platform/access/revisions/" + revision.revisionId + ".json", revision);
      p.mem.setJson(teacherAccountName(CARMEL), { ...p.mem.getJson(teacherAccountName(CARMEL)), accessRevisionId: revision.revisionId, accessPreset: { id: "bagrut-layer-coordinator", version } });
    };
    give(1);
    expect((await preview(p, cohortId)).jsonBody.code).toBe("CAPABILITY_DENIED");
    give(2);
    expect((await preview(p, cohortId)).status).toBe(200);
  });
  it("the import library deletes nothing, and a save from a client cannot carry the import's own operation", async () => {
    const text = readFileSync(join(HERE, "..", "src", "lib", "bagrut", "import.js"), "utf8").replace(/\/\/[^\n]*/g, "");
    expect(/deleteBlob|deleteIfExists|\.delete\s*\(/.test(text)).toBe(false);
    const r = await call(records, p, CARMEL, { action: "save", body: { cohortId, scope: "layer", students: [{ studentId: "u102", expectedRev: 0, ops: [{ kind: "grade.import", questionnaire: "ict.ext", status: "graded", exam: 99 }] }] } });
    expect(r.jsonBody.results).toEqual([{ studentId: "u102", ok: false, code: "BAGRUT_OPERATION_UNKNOWN" }]);
  });
});
