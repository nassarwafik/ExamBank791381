import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

// PS1 — the paid services under the owner's switch (docs/enterprise-paid-services-ps1.md; owner decision 2026-12-11: «كل الخدمات التي
// تتطلب خدمة API مدفوعة … لكي يكون للمالك الإمكانية من منعها من المعلمين أو السماح بها»).
//   1. The registry names the capabilities whose routes call a provider the platform pays per use, and the Owner Console reads them.
//   2. STATIC guard, from the source: every route module that REACHES a paid provider (through any chain of require) is a teacher
//      route whose declared capability is a paid one, or one of the named owner-only tools. A new paid route fails here by name
//      until it is under a paid capability — it can never ship outside the owner's switch.
//   3. BEHAVIOUR, real handlers in the enforce mode: a teacher who holds everything BUT one paid capability is refused by every
//      route of that service (403, before any provider call) and by no route of another service; with it, never refused.
//   4. The owner opens an account with a paid service switched off: the stored revision denies exactly that.
// TEST data only; no provider, network or real storage is reached (no provider key is set).

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, "..", "src");
const FUNCTIONS_DIR = join(SRC, "functions");

const SAVED = { ...process.env };
process.env.BANK_SETUP_KEY = "ps1-paid-services-root-secret";
process.env.BUILDER_PASSWORD = "shared";
process.env.AZURE_STORAGE_CONNECTION_STRING = "UseDevelopmentStorage=true";   // never dialled: the blob client is replaced below
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER", "OPENAI_API_KEY", "ZAI_API_KEY", "QWEN_API_KEY"]) delete process.env[k];

const { CAPABILITIES, PAID, PAID_CAPABILITIES, TEACHER_CAPABILITIES, isPaid } = require("../src/lib/access/capabilities.js");
const { ROUTE_CAPABILITIES } = require("../src/lib/access/route-capabilities.js");
const { PRESETS, preset } = require("../src/lib/access/presets.js");
const { buildRevision, revisionName, resetRevisionCache } = require("../src/lib/access/revisions.js");
const { ACCESS_CONTROL_DOC } = require("../src/lib/access/access-mode.js");
const { newTeacherSessionId } = require("../src/lib/identity/teacher-token.js");
const { teacherAccountName } = require("../src/lib/identity/teacher-accounts.js");
const { resetOperatorGateCache } = require("../src/lib/identity/operator-gate.js");
const { createOwnerToken } = require("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = require("../src/lib/identity/owner-store.js");
const { OWNER_AUDIT_PREFIX } = require("../src/lib/audit-log.js");

// The paid services whose TEACHER route calls the provider itself.
const PROVIDER_PAID = ["examBank.import.use", "examBuilder.ai.use", "learning.automatonImage.use", "reports.ai.use"];
// H7-3a — a CLASS SWITCH: a paid service the teacher switches on for a class through the named route and key; the provider is reached
// by the class's students (the student assistant route, H7-3b), never by this teacher route. Exact — a new one is named here.
const CLASS_SWITCH_PAID = Object.freeze({ "learning.assistant.use": { file: "manage-classrooms.js", key: "setassistant" } });
const THE_PAID = [...PROVIDER_PAID, ...Object.keys(CLASS_SWITCH_PAID)].sort();
// AUTO-I1 — a paid service added after the teaching presets were published: in none of them, the owner grants it to a teacher by name.
// H7-3a — the student assistant's class switch likewise.
const GRANTED_BY_NAME = ["learning.automatonImage.use", "learning.assistant.use"];

// ── The source: which route modules reach a paid provider ────────────────────────────────────────────────────────────────────────
// A PROVIDER module is one that holds a provider's key or loads its SDK. A route module reaches it through its own require chain.
const PROVIDER = /\b(OPENAI|ZAI|QWEN)_API_KEY\b|import\(\s*["']openai["']\s*\)|require\(\s*["']openai["']\s*\)/;
const REQUIRE = /require\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g;
const sourceOf = new Map();
const read = file => { if (!sourceOf.has(file)) sourceOf.set(file, readFileSync(file, "utf8")); return sourceOf.get(file); };
function localRequires(file) {
  const out = [];
  for (const m of read(file).matchAll(REQUIRE)) {
    const base = resolve(dirname(file), m[1]);
    const hit = [base, base + ".js", join(base, "index.js")].find(p => existsSync(p) && p.endsWith(".js"));
    if (hit) out.push(hit);
  }
  return out;
}
/** The provider modules `file` reaches (itself included), by any chain of local require. */
function providersReached(file) {
  const seen = new Set([file]);
  const queue = [file];
  const hits = [];
  while (queue.length) {
    const f = queue.pop();
    if (PROVIDER.test(read(f))) hits.push(f);
    for (const next of localRequires(f)) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  }
  return hits;
}
const routeFiles = readdirSync(FUNCTIONS_DIR).filter(f => f.endsWith(".js")).sort();
const paidRouteFiles = routeFiles.filter(f => providersReached(join(FUNCTIONS_DIR, f)).length > 0);

// The owner's own tools that call a provider: never a teacher's once an owner exists (identity/operator-gate.js), so no teacher
// capability applies. Exact — a new one is named here with its gate, or it is a teacher route under a paid capability.
const OWNER_TOOLS = Object.freeze({
  "classify-bank-batch.js": "the platform bank's batch classification (requireOperator: the owner once one exists)",
  "classify-question-preview.js": "the platform bank's classification preview (requireOperator: the owner once one exists)"
});
// H7-3b — the ONE student route that reaches a paid provider: the student assistant. A student holds no capability; the paid
// capability is its class TEACHER's, asked on every request by the class gate (lib/assistant/class-access.js, enforce mode), with the
// teacher's switch and the school's consent in every mode, then the exam lock and the limits — all before the provider (checked below).
const STUDENT_PAID = Object.freeze({ "student-assistant.js": "learning.assistant.use" });
const teacherPaidRoutes = () => paidRouteFiles.filter(f => !OWNER_TOOLS[f] && !STUDENT_PAID[f]);
/** The keys of a route's declaration that ask a paid capability, with the capability. */
const paidKeys = file => Object.entries(ROUTE_CAPABILITIES[file] || {}).flatMap(([key, v]) => (Array.isArray(v) ? v : [v]).filter(isPaid).map(capability => ({ key, capability })));

describe("PS1 the registry names the paid services", () => {
  it("exactly five capabilities are paid today (four provider routes, one class switch), each a teacher capability a route enforces, each with what is paid for", () => {
    expect([...PAID_CAPABILITIES].sort()).toEqual(THE_PAID);
    expect(Object.keys(PAID).sort()).toEqual(THE_PAID);
    for (const id of THE_PAID) {
      const c = CAPABILITIES.find(x => x.id === id);
      expect(c, id).toBeTruthy();
      expect({ paid: c.paid, ownerOnly: c.ownerOnly, reserved: c.reserved }, id).toEqual({ paid: true, ownerOnly: false, reserved: false });
      expect(TEACHER_CAPABILITIES.includes(id), id).toBe(true);
      expect(c.paidNote.length > 15 && /ذكاء/.test(c.paidNote), id).toBe(true);
    }
  });
  it("no other capability is marked, and the mark carries no note where there is none", () => {
    for (const c of CAPABILITIES) if (!THE_PAID.includes(c.id)) expect({ id: c.id, paid: c.paid, paidNote: c.paidNote }).toEqual({ id: c.id, paid: false, paidNote: "" });
    expect(isPaid("classes.class.view")).toBe(false);
    expect(isPaid("no.such.capability")).toBe(false);
  });
  it("the mark changes no access: every preset holds exactly what it held (a paid capability is in a preset only as published)", () => {
    const held = id => PRESETS.filter(p => p.capabilities.includes(id)).map(p => p.id + "@" + p.version).sort();
    expect(held("examBuilder.ai.use")).toEqual(["full-teaching@1", "full-teaching@2", "legacy-full@1"]);
    expect(held("reports.ai.use")).toEqual(["full-teaching@1", "full-teaching@2", "legacy-full@1"]);
    expect(held("examBank.import.use")).toEqual(["full-teaching@1", "full-teaching@2", "legacy-full@1"]);
    // AUTO-I1 — the later paid service entered NO published teaching preset (legacy-full is «every teacher capability» by definition)
    for (const id of GRANTED_BY_NAME) expect(held(id), id).toEqual(["legacy-full@1"]);
  });
});

describe("PS1 static guard — no paid provider outside the owner's switch", () => {
  it("the route modules that reach a paid provider are exactly the known ones (a new one must be classified)", () => {
    expect(paidRouteFiles).toEqual([
      "ai-exam-composer.js", "ai-question-author.js", "ai-scenario-author.js", "analyze-global-exam-instruction.js", "automaton-image.js", "classify-bank-batch.js",
      "classify-question-preview.js", "exam-quality-fix.js", "generate-question-image.js", "gradebook-scheme-ai.js", "import-analyze.js",
      "interpret-exam-request.js", "question-ai-action.js", "structured-exam-ai-fix.js", "student-assistant.js", "teacher-analytics-ai.js"
    ]);
  });
  it("the discovery is not blind: the two AI client modules are provider modules, and a route is found through them", () => {
    for (const lib of ["import-ai-client.js", "quality-fix-ai-client.js"]) expect(PROVIDER.test(read(join(SRC, "lib", lib))), lib).toBe(true);
    expect(providersReached(join(FUNCTIONS_DIR, "import-analyze.js")).map(f => f.slice(SRC.length + 1))).toEqual(["lib/import-ai-client.js"]);
    expect(providersReached(join(FUNCTIONS_DIR, "manage-students.js"))).toEqual([]);
  });
  it("every teacher route that reaches a paid provider declares a PAID capability and asks it at its dispatch point", () => {
    for (const file of teacherPaidRoutes()) {
      const keys = paidKeys(file);
      expect(keys.length > 0, file + " reaches a paid provider but declares no paid capability").toBe(true);
      const src = read(join(FUNCTIONS_DIR, file));
      for (const { key } of keys) expect(src, file + " must ask its paid key " + key).toMatch(new RegExp("requireCapability\\(\\s*\\w+\\s*,\\s*\"" + file.replace(/\./g, "\\.") + "\"\\s*,\\s*\"" + key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\""));
    }
  });
  it("the owner's own tools are exactly the named ones: behind the operator gate, never a teacher route", () => {
    expect(paidRouteFiles.filter(f => OWNER_TOOLS[f])).toEqual(Object.keys(OWNER_TOOLS));
    for (const file of Object.keys(OWNER_TOOLS)) {
      expect(read(join(FUNCTIONS_DIR, file)), file).toMatch(/await requireOperator\(request\)/);
      expect(Object.prototype.hasOwnProperty.call(ROUTE_CAPABILITIES, file), file).toBe(false);
    }
  });
  it("H7-3b — exactly ONE student route reaches a paid provider: the student assistant, and through the existing client only", () => {
    const studentish = paidRouteFiles.filter(f => f.startsWith("student-") || /requireStudent\w*\(|requireActiveStudentSession\(/.test(read(join(FUNCTIONS_DIR, f))));
    expect(studentish).toEqual(Object.keys(STUDENT_PAID));
    for (const file of Object.keys(STUDENT_PAID)) {
      expect(providersReached(join(FUNCTIONS_DIR, file)).map(f => f.slice(SRC.length + 1)), file).toEqual(["lib/quality-fix-ai-client.js"]);
      expect(read(join(FUNCTIONS_DIR, file)), file).not.toMatch(/requireTeacherSession|requireBuilderAuth|requireOperator/);
      expect(Object.prototype.hasOwnProperty.call(ROUTE_CAPABILITIES, file), file).toBe(false);
    }
  });
  it("H7-3b — the student assistant reaches the provider only AFTER its own token (L2), the class gate (with the paid capability), the exam lock, the similarity check, the class limit and the monthly cap, each once, in that order", () => {
    const strip = t => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const [file, capability] of Object.entries(STUDENT_PAID)) {
      const src = strip(read(join(FUNCTIONS_DIR, file)));
      // H7-3b-2: the student's token right after the session (L2), the similarity check right after the lock, the class token later
      const steps = ["requireActiveStudentSession)(request, ", "await spendAskToken(container, \"student\", ", "await decideClassAssistantAccess(", "await decideAssistantExamLock(", "await decideAssignmentSimilarity(", "await spendAskToken(container, \"class\", ", "await reserveMonthlyCost(", "callAssistantProvider)("];
      const at = steps.map(step => { expect(src.split(step).length - 1, file + " " + step).toBe(1); return src.indexOf(step); });
      expect(at, file).toEqual([...at].sort((a, b) => a - b));
      expect(isPaid(capability)).toBe(true);
      const gate = strip(read(join(SRC, "lib", "assistant", "class-access.js")));
      expect(gate).toMatch(new RegExp("const ASSISTANT_CAPABILITY = \"" + capability.replace(/\./g, "\\.") + "\";"));
      expect(gate).toMatch(/access\.capabilities\.includes\(ASSISTANT_CAPABILITY\)/);
    }
  });
  it("the converse: every paid capability is asked by a route that reaches a paid provider, or is a named class switch", () => {
    const asked = new Set(teacherPaidRoutes().flatMap(f => paidKeys(f).map(k => k.capability)));
    expect([...asked].sort()).toEqual(PROVIDER_PAID);
  });
  it("H7-3a — a class switch is declared by exactly its named route and key, asked at that route's dispatch point; that route reaches no provider", () => {
    for (const [capability, { file, key }] of Object.entries(CLASS_SWITCH_PAID)) {
      const declaring = Object.entries(ROUTE_CAPABILITIES).flatMap(([f, map]) => Object.entries(map).filter(([, v]) => (Array.isArray(v) ? v : [v]).includes(capability)).map(([k]) => f + " " + k));
      expect(declaring, capability).toEqual([file + " " + key]);
      expect(providersReached(join(FUNCTIONS_DIR, file)), file).toEqual([]);
      expect(read(join(FUNCTIONS_DIR, file)), file).toMatch(/requireCapability\(auth, "manage-classrooms\.js", action, deps, obs\)/);
      expect(read(join(FUNCTIONS_DIR, file)), file).toMatch(new RegExp("action === \"" + key + "\""));
    }
  });
});

// ── Behaviour: the owner's switch decides, service by service ────────────────────────────────────────────────────────────────────
const WITH_ALL = "t_00000000000000a0";
const WITHOUT = { "examBank.import.use": "t_00000000000000a1", "examBuilder.ai.use": "t_00000000000000a2", "reports.ai.use": "t_00000000000000a3", "learning.automatonImage.use": "t_00000000000000a4" };
const OWNER_ID = "own_0011223344556677";
let mem;
const registrations = [];
let restoreBlob;
const revisions = {};

beforeAll(() => {
  for (const m of ["log", "info", "warn", "error"]) vi.spyOn(console, m).mockImplementation(() => {});   // the routes' request logs
  const blob = require("@azure/storage-blob");
  const real = blob.BlobServiceClient.fromConnectionString;
  blob.BlobServiceClient.fromConnectionString = () => ({ getContainerClient: () => mem.container });
  restoreBlob = () => { blob.BlobServiceClient.fromConnectionString = real; };
  const fnPkg = require("@azure/functions");
  const realHttp = fnPkg.app.http;
  const registeringFile = () => { const frame = (new Error().stack || "").split("\n").find(l => l.includes(FUNCTIONS_DIR)); const m = frame && frame.match(/functions[\\/]([^\\/:]+\.js)/); return m ? m[1] : "?"; };
  fnPkg.app.http = (name, options) => { registrations.push({ name, file: registeringFile(), ...options }); };
  try { for (const file of teacherPaidRoutes()) { delete require.cache[require.resolve(join(FUNCTIONS_DIR, file))]; require(join(FUNCTIONS_DIR, file)); } } finally { fnPkg.app.http = realHttp; }
  revisions[WITH_ALL] = buildRevision({ accountId: WITH_ALL, presetId: "full-teaching", presetVersion: 2, grants: GRANTED_BY_NAME, createdBy: "owner:" + OWNER_ID });
  // «without» a service of the preset = the preset with that one denied; «without» a service granted by name = the preset alone
  for (const [capability, id] of Object.entries(WITHOUT)) revisions[id] = GRANTED_BY_NAME.includes(capability)
    ? buildRevision({ accountId: id, presetId: "full-teaching", presetVersion: 2, createdBy: "owner:" + OWNER_ID })
    : buildRevision({ accountId: id, presetId: "full-teaching", presetVersion: 2, grants: GRANTED_BY_NAME, denies: [capability], createdBy: "owner:" + OWNER_ID });
});
afterAll(() => {
  if (restoreBlob) restoreBlob();
  vi.restoreAllMocks();
  for (const k of Object.keys(process.env)) if (!(k in SAVED)) delete process.env[k];
  Object.assign(process.env, SAVED);
});

/** A fresh platform in `mode`: the teachers on their revisions. Returns a token per teacher. */
function freshPlatform(mode) {
  resetOperatorGateCache(); resetRevisionCache();
  mem = createMemoryContainer({});
  const tokens = {};
  for (const [id, built] of Object.entries(revisions)) {
    mem.setJson(revisionName(built.revision.revisionId), built.revision);
    mem.setJson(teacherAccountName(id), { schemaVersion: 1, accountId: id, role: "teacher", username: "u" + id.slice(-2), displayName: "معلم تجريبي", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [], accessRevisionId: built.revision.revisionId, accessPreset: { id: "full-teaching", version: 2 } });
    tokens[id] = recordedManagedToken(mem, { accountId: id, sid: newTeacherSessionId(), authVersion: 1 }).token;
  }
  mem.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode });
  return tokens;
}
function request(method, route, action, token) {
  const url = new URL("https://x.invalid/api/" + route.replace(/\{[^}]+\}/g, "x") + (action ? "?action=" + encodeURIComponent(action) : ""));
  const h = { "x-builder-token": token, authorization: "Bearer " + token, "content-type": "application/json" };
  const body = action ? { action } : {};
  return {
    method, url: url.href, query: url.searchParams, params: { action: action || "" },
    headers: { get: k => h[String(k).toLowerCase()] ?? null },
    json: async () => body, text: async () => JSON.stringify(body), arrayBuffer: async () => new ArrayBuffer(0),
    formData: async () => { throw new Error("no form data here"); }
  };
}
const AI_BUCKETS = "platform/throttle/ai-";   // the rate limiter's own counter (D3): taken before the handler, never content
const snapshot = () => JSON.stringify([...mem.store.entries()].filter(([n]) => !n.startsWith(AI_BUCKETS)).map(([n, e]) => [n, e.content.toString("base64")]).sort());
const denied = r => r.status === 403 && r.jsonBody && r.jsonBody.code === "CAPABILITY_DENIED";
/** Every (teacher route that reaches a provider × its paid key × method), called by `teacher` in `mode`. */
async function callAll(mode, teacher) {
  const out = [];
  for (const reg of registrations) {
    for (const { key, capability } of paidKeys(reg.file)) {
      for (const method of reg.methods || ["GET"]) {
        const tokens = freshPlatform(mode);
        const before = snapshot();
        let r;
        try { r = await reg.handler(request(method, reg.route, ["GET", "POST", "*"].includes(key) || key === "ai.use" ? "" : key, tokens[teacher]), { invocationId: "ps1" }); } catch (e) { r = { status: "threw: " + e.message }; }
        out.push({ file: reg.file, capability, method, status: r.status, code: (r.jsonBody && r.jsonBody.code) || "", denied: denied(r), unchanged: snapshot() === before });
      }
    }
  }
  return out;
}

describe("PS1 behaviour — enforce: the owner's switch decides, service by service", () => {
  it("every teacher route that reaches a provider is registered and called here", () => {
    expect([...new Set(registrations.map(r => r.file))].sort()).toEqual(teacherPaidRoutes());
  });
  for (const capability of PROVIDER_PAID) {
    it("without «" + capability + "»: each of its routes answers 403 CAPABILITY_DENIED with storage untouched, and no route of another paid service is refused", async () => {
      const calls = await callAll("enforce", WITHOUT[capability]);
      const own = calls.filter(c => c.capability === capability);
      const others = calls.filter(c => c.capability !== capability);
      expect(own.length > 0 && others.length > 0).toBe(true);
      expect(own.filter(c => !c.denied || !c.unchanged).map(c => c.file + " " + c.method + " → " + c.status + " " + c.code)).toEqual([]);
      expect(others.filter(c => c.denied).map(c => c.file + " " + c.method)).toEqual([]);
    });
  }
  it("with every paid service allowed: no route is refused for a capability", async () => {
    const calls = await callAll("enforce", WITH_ALL);
    expect(calls.length).toBeGreaterThanOrEqual(12);
    expect(calls.filter(c => c.denied).map(c => c.file + " " + c.method)).toEqual([]);
  });
  it("the control — observe: the same teacher without the capability is never refused (the 403s are the enforcement)", async () => {
    const calls = await callAll("observe", WITHOUT["examBuilder.ai.use"]);
    expect(calls.filter(c => c.denied).map(c => c.file + " " + c.method)).toEqual([]);
  });
});

// ── The owner opens an account with a paid service off ───────────────────────────────────────────────────────────────────────────
describe("PS1 the owner's console", () => {
  function owner() {
    resetOperatorGateCache(); resetRevisionCache();
    const m = createMemoryContainer();
    const now = Date.now();
    m.setJson(ACCESS_CONTROL_DOC, { schemaVersion: 1, mode: "enforce" });
    m.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
    m.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
    const sid = "c".repeat(32);
    m.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now });
    const headers = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
    const req = ({ method = "POST", action = "", body = {} } = {}) => ({ method, params: { action }, headers: { get: k => headers[String(k).toLowerCase()] ?? null }, json: async () => body });
    return { m, req, deps: { getContainer: () => m.container } };
  }
  it("the registry the console reads marks the paid capabilities, each with its note", async () => {
    const { handler: ownerAccess } = require("../src/functions/owner-access.js");
    const ctx = owner();
    const r = await ownerAccess(ctx.req({ method: "GET" }), ctx.deps);
    expect(r.status).toBe(200);
    const marked = r.jsonBody.capabilities.filter(c => c.paid === true);
    expect(marked.map(c => c.id).sort()).toEqual(THE_PAID);
    for (const c of marked) expect(c.paidNote, c.id).toBe(PAID[c.id]);
    expect(r.jsonBody.capabilities.find(c => c.id === "classes.class.view")).toMatchObject({ paid: false, paidNote: "" });
  });
  it("a teacher created with a paid service switched off holds the preset without it, and the audit names the deny", async () => {
    const { handler: ownerTeachers } = require("../src/functions/owner-teachers.js");
    const ctx = owner();
    const r = await ownerTeachers(ctx.req({ action: "create", body: { username: "t.huda", displayName: "هدى", presetId: "full-teaching", presetVersion: 2, denies: ["examBuilder.ai.use"], accessReason: "الخدمات المدفوعة عند الإنشاء" } }), ctx.deps);
    expect(r.status).toBe(201);
    const account = ctx.m.getJson(teacherAccountName(r.jsonBody.teacher.accountId));
    const stored = ctx.m.getJson(revisionName(account.accessRevisionId));
    expect({ preset: stored.preset, grants: stored.grants, denies: stored.denies }).toEqual({ preset: { id: "full-teaching", version: 2 }, grants: [], denies: ["examBuilder.ai.use"] });
    const { readRevision } = require("../src/lib/access/revisions.js");
    const effective = (await readRevision(ctx.m.container, account.accessRevisionId, account.accountId, {})).capabilities;
    const full = preset("full-teaching", 2).capabilities;
    expect(effective.includes("examBuilder.ai.use")).toBe(false);
    expect([...effective].sort()).toEqual(full.filter(c => c !== "examBuilder.ai.use").sort());
    const audit = ctx.m.names(OWNER_AUDIT_PREFIX).map(n => ctx.m.getJson(n)).find(e => e.action === "owner.teacher.created");
    expect(audit.details).toMatchObject({ preset: { id: "full-teaching", version: 2 }, denies: ["examBuilder.ai.use"] });
  });
});
