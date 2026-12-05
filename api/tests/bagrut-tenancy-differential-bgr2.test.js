// BGR2 — «بجروتي+» R12: THE PROOF THAT TENANCY IS UNCHANGED (docs/enterprise-bagrut-bgr-plan.md §4.1; the brief's hard rule 5:
// «the coordinator scope is added beside tenancy and does not change it»).
//
// A differential sweep over EVERY teacher route of the platform that existed before the module (every HTTP registration of every
// declared route file, every action key, GET and POST — the inventory of the P9-B1 certification sweep). Teacher CARMEL asks each
// of them for teacher ALIA's class, student and assignment, in two worlds that differ ONLY in the module's documents:
//
//   plain     nothing of the module exists;
//   granted   ALIA's class is a homeroom of a cohort, CARMEL is that cohort's coordinator, and CARMEL's session has passed the
//             second factor — the widest scope the module can give (the test first proves it is live: the module's own route
//             DOES show him ALIA's student).
//
// Every answer must be THE SAME in both worlds (status and body; only run-specific ids are masked), and no answer may carry ALIA's
// class, student or assignment. So the layer scope opens the module's own routes and nothing else: an existing route answers a
// coordinator exactly as it answers any teacher who is not the class's owner. Access mode «legacy»: no capability stands in the
// way, so each route reaches its own tenancy decision. TEST data only; no provider, network or real storage is reached.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

const require = createRequire(import.meta.url);
const FUNCTIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src", "functions");

const SAVED = { ...process.env };
process.env.BANK_SETUP_KEY = "bgr2-differential-root-secret";
process.env.BUILDER_PASSWORD = "shared";
process.env.AZURE_STORAGE_CONNECTION_STRING = "UseDevelopmentStorage=true";   // never dialled: the blob client is replaced below
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER", "OPENAI_API_KEY", "AZURE_OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GEMINI_API_KEY", "ZAI_API_KEY"]) delete process.env[k];

const { ROUTE_CAPABILITIES } = require("../src/lib/access/route-capabilities.js");
const { resetRevisionCache } = require("../src/lib/access/revisions.js");
const { newTeacherSessionId } = require("../src/lib/identity/teacher-token.js");
const { teacherAccountName, teacherSessionHash } = require("../src/lib/identity/teacher-accounts.js");
const { resetOperatorGateCache } = require("../src/lib/identity/operator-gate.js");
const { cohortDocName, homeroomPointerName } = require("../src/lib/bagrut/cohorts.js");
const { mfaDocName } = require("../src/lib/identity/teacher-mfa.js");

const ALIA = "t_00000000000000a1", CARMEL = "t_00000000000000c1";
const COHORT = "bc_00000000000000aa";
const CANARIES = ["CANARY-CLASS-ALIA", "CANARY-STUDENT-ALIA", "CANARY-ASSIGNMENT-ALIA", "CANARY-EXAM-ALIA", "CANARY-BAGRUT-NOTE"];
// The module's storage: nothing outside the module may read a document under these, nor list a prefix that contains them.
const MODULE_STORAGE = ["platform/bagrut/", "platform/accounts/teacher-mfa/"];
const touchesModule = name => MODULE_STORAGE.some(prefix => name.startsWith(prefix) || prefix.startsWith(name));
/** Records every blob name read or written and every prefix listed through the container, from now on. */
function watchStorage(container) {
  const seen = [];
  for (const method of ["getBlobClient", "getBlockBlobClient"]) { const real = container[method].bind(container); container[method] = (name, ...rest) => { seen.push(String(name)); return real(name, ...rest); }; }
  const list = container.listBlobsFlat.bind(container);
  container.listBlobsFlat = (options, ...rest) => { seen.push(String((options && options.prefix) || "")); return list(options, ...rest); };
  return seen;
}
const NOW = Date.UTC(2026, 11, 2, 9, 0, 0);
// The module's own routes are not «existing» routes. TV1 — nor «تطوعي+»'s second-factor route: it shows and uses the SAME teacher
// second factor (docs/enterprise-volunteer-tv-plan.md §5.3), so a coordinator's enrolment is by design the volunteer officer's too.
// Every other «تطوعي+» route stays in the inventory and must answer the same with and without the layer scope.
const MODULE_FILES = { has: file => /^bagrut-/.test(file) || file === "volunteer-mfa.js" };
// The same non-teacher registrations the P9-B1 sweep names (they read no teacher token).
const NOT_A_TEACHER_ENDPOINT = new Set(["codingGradeCallback", "codingGradingSweep", "simulatorRuntime", "meshAssetRuntime"]);

let mem;
const registrations = [];
let restoreBlob;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });   // the two worlds answer at the same instant
  for (const m of ["log", "info", "warn", "error"]) vi.spyOn(console, m).mockImplementation(() => {});
  const blob = require("@azure/storage-blob");
  const real = blob.BlobServiceClient.fromConnectionString;
  blob.BlobServiceClient.fromConnectionString = () => ({ getContainerClient: () => mem.container });
  restoreBlob = () => { blob.BlobServiceClient.fromConnectionString = real; };
  const fnPkg = require("@azure/functions");
  const realHttp = fnPkg.app.http;
  const registeringFile = () => { const frame = (new Error().stack || "").split("\n").find(l => l.includes(FUNCTIONS_DIR)); const m = frame && frame.match(/functions[\\/]([^\\/:]+\.js)/); return m ? m[1] : "?"; };
  fnPkg.app.http = (name, options) => { registrations.push({ name, file: registeringFile(), ...options }); };
  try { for (const file of Object.keys(ROUTE_CAPABILITIES)) require(join(FUNCTIONS_DIR, file)); } finally { fnPkg.app.http = realHttp; }
});
afterAll(() => {
  if (restoreBlob) restoreBlob();
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const k of Object.keys(process.env)) if (!(k in SAVED)) delete process.env[k];
  Object.assign(process.env, SAVED);
});

/** A fresh platform: ALIA's space, CARMEL's (empty) space, and — in the «granted» world — the module's documents. → CARMEL's token. */
function world(kind) {
  resetOperatorGateCache(); resetRevisionCache();
  mem = createMemoryContainer({});
  for (const id of [ALIA, CARMEL]) mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u" + id.slice(-2), displayName: "معلم تجريبي", status: "active", credential: { algo: "scrypt" }, authVersion: 1 });
  mem.setJson("platform/classes/cA.json", { schemaVersion: 1, classId: "cA", name: "CANARY-CLASS-ALIA", grade: "12", schoolYear: "2026", ownerId: ALIA, active: true, studentIds: ["sA1"], programCodes: [], createdAt: "2026-09-01T00:00:00.000Z", updatedAt: "2026-09-01T00:00:00.000Z" });
  mem.setJson("platform/users/sA1.json", { schemaVersion: 3, role: "student", userId: "sA1", displayName: "CANARY-STUDENT-ALIA", firstName: "CANARY-STUDENT-ALIA", familyName: "x", classId: "cA", ownerId: ALIA, code: "000000901", identityNumber: "000000901", active: true });
  mem.setJson("platform/assignments/aA1.json", { schemaVersion: 1, assignmentId: "aA1", classId: "cA", ownerId: ALIA, title: "CANARY-ASSIGNMENT-ALIA", status: "published", examId: "eA1", totalMarks: 10, createdAt: "2026-09-02T00:00:00.000Z" });
  mem.setJson("platform/submissions/aA1/sA1.json", { schemaVersion: 1, assignmentId: "aA1", studentId: "sA1", classId: "cA", status: "submitted", answers: {}, score: 7, totalMarks: 10 });
  mem.setJson("platform/saved-exams/eA1.json", { schemaVersion: 1, examId: "eA1", ownerId: ALIA, title: "CANARY-EXAM-ALIA" });
  const sid = newTeacherSessionId();
  const token = recordedManagedToken(mem, { accountId: CARMEL, sid, authVersion: 1 }, { nowMs: NOW }).token;
  if (kind === "granted") {
    mem.setJson(cohortDocName(COHORT), { schemaVersion: 1, cohortId: COHORT, label: "طبقة تجريبية", graduationYear: 2027, schoolId: null, ruleSetId: null, homerooms: [{ classId: "cA", addedAt: "x", addedBy: "owner" }], coordinators: [{ accountId: CARMEL, addedAt: "x", addedBy: "owner" }], status: "active", createdAt: "x", createdBy: "owner", updatedAt: "x" });
    mem.setJson(homeroomPointerName("cA"), { schemaVersion: 1, classId: "cA", cohortId: COHORT });
    // BGR3 — the cohort's data too: settings, a rule set and a student record with a staff note (docs/enterprise-bagrut-bgr-plan.md §4.8).
    mem.setJson("platform/bagrut/data/" + COHORT + "/settings.json", { schemaVersion: 1, cohortId: COHORT, rev: 1, ruleSetId: null, sessions: [] });
    mem.setJson("platform/bagrut/data/" + COHORT + "/students/sA1.json", { schemaVersion: 1, cohortId: COHORT, studentId: "sA1", rev: 1, plan: { trackId: null, subjects: [], schoolItemsDone: [] }, grades: { "ict.ext": [{ attemptId: "at_1", status: "graded", exam: 91 }] }, estimate: "chance", staffNote: "CANARY-BAGRUT-NOTE", changeKeys: [] });
    mem.setJson(mfaDocName(CARMEL), { schemaVersion: 1, accountId: CARMEL, enrolment: null, pending: null, totp: { sealed: { v: 1, iv: "x", tag: "x", ct: "x" }, lastUsedStep: 1, enrolledAt: "x" }, recoveryCodes: [], stepUps: [{ sidHash: teacherSessionHash(sid), atMs: NOW }], failures: { count: 0, lockedUntilMs: 0 } });
  }
  return token;
}

const TARGET = { classId: "cA", userId: "sA1", studentId: "sA1", assignmentId: "aA1", examId: "eA1", id: "aA1", targetClassId: "cA", fromClassId: "cA", toClassId: "cA" };
function request(method, route, action, token) {
  const url = new URL("https://x.invalid/api/" + route.replace(/\{[^}]+\}/g, "x"));
  for (const [k, v] of Object.entries({ ...(action ? { action } : {}), ...TARGET })) url.searchParams.set(k, v);
  const h = { "x-builder-token": token, authorization: "Bearer " + token, "content-type": "application/json" };
  const body = { ...(action ? { action } : {}), ...TARGET, userIds: ["sA1"], studentIds: ["sA1"], classIds: ["cA"], assignmentIds: ["aA1"] };
  return {
    method, url: url.href, query: url.searchParams, params: { action: action || "", classId: "cA", assignmentId: "aA1", studentId: "sA1", id: "aA1" },
    headers: { get: k => h[String(k).toLowerCase()] ?? null },
    json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0),
    formData: async () => { throw new Error("no form data in the sweep"); }
  };
}
const actionOf = key => (["GET", "POST", "*"].includes(key) ? "" : key);
/** An answer as text, with what differs between two fresh platforms by construction masked: random ids only. */
function shape(r) {
  if (!r || typeof r !== "object") return String(r);
  const body = r.jsonBody !== undefined ? JSON.stringify(r.jsonBody) : typeof r.body === "string" ? r.body : r.body ? "[binary " + (r.body.length || 0) + "]" : "";
  return JSON.stringify({ status: r.status, body })
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<uuid>")
    .replace(/\b[0-9a-f]{16,64}\b/gi, "<hex>");
}
const swept = () => registrations.filter(r => !NOT_A_TEACHER_ENDPOINT.has(r.name) && !MODULE_FILES.has(r.file));

describe("BGR2 R12 — the layer scope changes the answer of no existing route", () => {
  it("the «granted» world is real: the module's own route shows the coordinator ALIA's class and student", async () => {
    const token = world("granted");
    const reg = registrations.find(r => r.name === "bagrutScope");
    const url = new URL("https://x.invalid/api/bagrut-scope?cohortId=" + COHORT + "&scope=layer");
    const r = await reg.handler({ method: "GET", url: url.href, query: url.searchParams, params: {}, headers: { get: k => ({ "x-builder-token": token })[String(k).toLowerCase()] ?? null }, json: async () => ({}) }, { invocationId: "bgr2" });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.jsonBody)).toContain("CANARY-STUDENT-ALIA");
    expect(JSON.stringify(r.jsonBody)).toContain("CANARY-CLASS-ALIA");
    // …and in the plain world the same request finds nothing.
    const plain = world("plain");
    const none = await reg.handler({ method: "GET", url: url.href, query: url.searchParams, params: {}, headers: { get: k => ({ "x-builder-token": plain })[String(k).toLowerCase()] ?? null }, json: async () => ({}) }, { invocationId: "bgr2" });
    expect(none.status).toBe(404);
  });

  it("every existing teacher route, every action, GET and POST: the same answer with and without the scope, and never ALIA's data", async () => {
    const files = new Set(swept().map(r => r.file));
    expect(Object.keys(ROUTE_CAPABILITIES).filter(f => !MODULE_FILES.has(f) && !files.has(f))).toEqual([]);   // the whole inventory
    const different = [], leaking = [], reading = [];
    let calls = 0;
    for (const reg of swept()) {
      for (const key of Object.keys(ROUTE_CAPABILITIES[reg.file])) {
        for (const method of reg.methods || ["GET"]) {
          const answers = {};
          for (const kind of ["plain", "granted"]) {
            const token = world(kind);
            const seen = kind === "granted" ? watchStorage(mem.container) : [];
            let r;
            try { r = await reg.handler(request(method, reg.route, actionOf(key), token), { invocationId: "bgr2-differential" }); } catch (e) { r = { status: "threw: " + e.message }; }
            answers[kind] = shape(r);
            const touched = seen.filter(touchesModule);
            if (touched.length) reading.push(reg.file + " [" + reg.name + "] " + method + " " + key + " → " + [...new Set(touched)].join(", "));
          }
          const label = reg.file + " [" + reg.name + "] " + method + " " + key;
          if (answers.plain !== answers.granted) different.push(label + "\n    plain:   " + answers.plain.slice(0, 300) + "\n    granted: " + answers.granted.slice(0, 300));
          if (CANARIES.some(c => answers.granted.includes(c) || answers.plain.includes(c))) leaking.push(label);
          calls++;
        }
      }
    }
    expect(different).toEqual([]);
    expect(leaking).toEqual([]);
    // BGR3 (§4.8) — no existing route, the AI routes among them, reads or lists ANY document of the module: what is never read
    // cannot reach a provider, a report or another teacher's page.
    expect(reading).toEqual([]);
    expect(calls).toBeGreaterThan(250);
  }, 120000);

  it("the storage watch can see a read: the module's own route does read the module's documents", async () => {
    const token = world("granted");
    const seen = watchStorage(mem.container);
    const reg = registrations.find(r => r.name === "bagrutRecords");
    const url = new URL("https://x.invalid/api/bagrut-records?cohortId=" + COHORT + "&scope=layer&studentId=sA1");
    const r = await reg.handler({ method: "GET", url: url.href, query: url.searchParams, params: {}, headers: { get: k => ({ "x-builder-token": token })[String(k).toLowerCase()] ?? null }, json: async () => ({}) }, { invocationId: "bgr3" });
    expect([r.status, JSON.stringify(r.jsonBody).includes("CANARY-BAGRUT-NOTE")]).toEqual([200, true]);
    expect(seen.filter(touchesModule).length).toBeGreaterThan(2);
    expect([touchesModule("platform/"), touchesModule("platform/users/sA1.json"), touchesModule("platform/bagrut/data/x/students/s.json"), touchesModule("platform/accounts/teachers/t.json")]).toEqual([true, false, true, false]);
  });

  it("the sweep can see a difference: the SAME requests by the class's owner do carry her data", async () => {
    // A control for the comparison itself — if the requests reached nothing, «the same answer» would prove nothing.
    let seen = 0;
    for (const [file, name] of [["manage-classrooms.js", "GET"], ["manage-students.js", "GET"], ["manage-assignments.js", "GET"]]) {
      const reg = swept().find(r => r.file === file && (r.methods || ["GET"]).includes("GET"));
      world("granted");
      const sid = newTeacherSessionId();
      const token = recordedManagedToken(mem, { accountId: ALIA, sid, authVersion: 1 }, { nowMs: NOW }).token;
      const r = await reg.handler(request("GET", reg.route, actionOf(name), token), { invocationId: "bgr2-control" });
      if (CANARIES.some(c => shape(r).includes(c))) seen++;
    }
    expect(seen).toBe(3);
  });
});
