// Phase H1-4 (docs/enterprise-h1-4-index-reads.md §7) — the owner route's GET shows the teacher reads' status, READ ONLY: the
// MEMBER_INDEX_READS mode, whether the index can be trusted now and why not, the last recorded unmaintained write, this instance's
// counters and the stored shadow / fallback signal. The route has no way to change the mode (a server setting, the owner's action).
// Synthetic data only.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { createRequire } from "node:module";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { recordedManagedToken } from "./fixtures/managed-session.js";

const cjs = createRequire(import.meta.url);
process.env.BANK_SETUP_KEY = "h14-member-index-reads-root-secret";
process.env.BUILDER_PASSWORD = "the shared teacher password";
for (const k of ["BUILDER_SESSION_SECRET", "OWNER_SESSION_SECRET", "BUILDER_USERS", "BUILDER_USER_CODE", "BUILDER_SESSION_VERSION", "LEGACY_DATA_OWNER", "MEMBER_INDEX_MAINTENANCE", "MEMBER_INDEX_READS"]) delete process.env[k];

const MI = cjs("../src/lib/member-index.js");
const R = cjs("../src/lib/member-index-reads.js");
const { handler: ownerMemberIndex } = await import("../src/functions/owner-member-index.js");
const { handler: students } = await import("../src/functions/manage-students.js");
const { createOwnerToken } = await import("../src/lib/identity/owner-session.js");
const { BOOTSTRAP_MARKER, ownerAccountName, ownerSessionName } = await import("../src/lib/identity/owner-store.js");
const { teacherAccountName } = await import("../src/lib/identity/teacher-accounts.js");
const { resetOperatorGateCache } = cjs("../src/lib/identity/operator-gate.js");

const SARA = "t_00112233445566aa", OWNER_ID = "own_0011223344556677";
beforeEach(() => { delete process.env.MEMBER_INDEX_MAINTENANCE; delete process.env.MEMBER_INDEX_READS; });
afterEach(() => { delete process.env.MEMBER_INDEX_MAINTENANCE; delete process.env.MEMBER_INDEX_READS; });

function ownerWorld() {
  resetOperatorGateCache();
  const mem = createMemoryContainer();
  mem.setJson("platform/classes/c1.json", { classId: "c1", name: "صف 1", grade: "10", schoolYear: "2026-2027", active: true, status: "active", studentIds: [], ownerId: SARA });
  for (let i = 1; i <= 6; i++) mem.setJson("platform/users/u" + i + ".json", { schemaVersion: 3, role: "student", userId: "u" + i, classId: "c1", ownerId: SARA, firstName: "طالب", familyName: "رقم " + i, displayName: "طالب رقم " + i, code: "S0000" + i, active: true, archived: false });
  const now = Date.now();
  mem.setJson(BOOTSTRAP_MARKER, { schemaVersion: 1, accountId: OWNER_ID, completedAtMs: now });
  mem.setJson(ownerAccountName(OWNER_ID), { schemaVersion: 1, accountId: OWNER_ID, role: "owner", username: "tadris.owner", displayName: "مالك", status: "active", authVersion: 1, mfa: {}, credential: {} });
  const sid = "c".repeat(32);
  mem.setJson(ownerSessionName(sid), { schemaVersion: 1, sid, accountId: OWNER_ID, authVersion: 1, createdAtMs: now, expiresAtMs: now + 7200e3, stepUpAtMs: now });
  const headers = { "x-owner-token": createOwnerToken({ accountId: OWNER_ID, sid, authVersion: 1 }, { nowMs: now }).token };
  const call = (method, action, body = {}, h = headers) => ownerMemberIndex({ method, url: "https://x/api/owner-member-index/" + action, params: { action }, headers: { get: k => h[String(k).toLowerCase()] ?? null }, json: async () => body }, { getContainer: () => mem.container, container: mem.container, recordOwnerAuditEvent: async () => {} });
  return { mem, call };
}
const snapshot = mem => [...mem.store.entries()].map(([n, e]) => n + "@" + e.etag).sort();
const roster = mem => students({ method: "GET", url: "https://x/api/manage-students?classId=c1", headers: { get: () => "" } }, { requireBuilderAuth: () => ({ ok: true, user: { ver: 2, role: "teacher", sub: SARA, am: "managed" } }), container: mem.container, getContainer: () => mem.container, sessionGrants: async () => ({ ok: true, has: () => true }), recordAuditEvent: async () => {} });

describe("H1-4 — the owner route's GET: the reads' status, read only", () => {
  it("defaults: mode off, not trusted (maintenance off), no unmaintained write, no signal — and the GET writes nothing", async () => {
    const { mem, call } = ownerWorld();
    const before = snapshot(mem);
    const r = await call("GET", "");
    expect(r.status).toBe(200);
    expect(r.jsonBody.reads).toMatchObject({ setting: "MEMBER_INDEX_READS", mode: "off", trusted: false, reason: "maintenanceOff", unmaintainedLastAt: null, trustedRepairNotBefore: null, signal: null });
    expect(r.jsonBody.reads.instance).toMatchObject({ reads: expect.any(Object) });
    expect(snapshot(mem)).toEqual(before);
  });

  it("maintenance on, a settled repair, reads shadow: trusted; after shadow reads the counters and the stored signal show them (counts only)", async () => {
    process.env.MEMBER_INDEX_MAINTENANCE = "on";
    const { mem, call } = ownerWorld();
    await MI.repairMemberIndex(mem.container, { apply: true, deps: { memberIndex: { enabled: true, now: () => Date.now() - 2 * MI.QUARANTINE_MS } } });
    await MI.repairMemberIndex(mem.container, { apply: true });
    expect((await call("GET", "")).jsonBody).toMatchObject({ settled: true, reads: { mode: "off", trusted: true, reason: null } });
    process.env.MEMBER_INDEX_READS = "shadow";
    expect((await roster(mem)).status).toBe(200);
    const before = snapshot(mem);
    const r = (await call("GET", "")).jsonBody.reads;
    expect(r).toMatchObject({ mode: "shadow", trusted: true, reason: null });
    expect(r.instance.reads["manage-students.roster.members"].shadow.trusted.equal).toBe(1);
    // the signal is flushed at most once a minute per process (at once after a violation): the first read of this process is in it
    expect(r.signal.reads["manage-students.roster.classes"].shadow.trusted.equal).toBe(1);
    expect(r.signal.recent).toEqual([]);
    expect(JSON.stringify(r)).not.toMatch(/u[1-6]"|طالب|S0000/);
    expect(snapshot(mem)).toEqual(before);
  });

  it("an unmaintained write while the reads are on is shown, with the time from which a new settled repair is trusted", async () => {
    process.env.MEMBER_INDEX_READS = "on";
    const { mem, call } = ownerWorld();
    await MI.mutateUser(mem.container, "u1", u => ({ ...u, familyName: "معدّل" }));      // maintenance off, reads on: recorded first
    const r = (await call("GET", "")).jsonBody.reads;
    expect(r.mode).toBe("on");
    expect(Date.parse(r.trustedRepairNotBefore) - Date.parse(r.unmaintainedLastAt)).toBe(MI.UNMAINTAINED_MARGIN_MS);
    expect(r.reason).toBe("maintenanceOff");
  });

  it("the route cannot change the mode: any other action or body is refused and the setting is untouched", async () => {
    const { mem, call } = ownerWorld();
    const before = snapshot(mem);
    for (const action of ["reads", "mode", "shadow", "on"]) {
      expect((await call("POST", action, { mode: "on" })).status).toBe(404);
      expect((await call("GET", action)).status).toBe(404);
    }
    expect(process.env.MEMBER_INDEX_READS).toBeUndefined();
    expect(snapshot(mem)).toEqual(before);
    // a teacher token never reaches the GET
    mem.setJson(teacherAccountName(SARA), { schemaVersion: 1, accountId: SARA, role: "teacher", username: "t.sara", displayName: "t.sara", status: "active", credential: { algo: "scrypt" }, authVersion: 1, revokedSessions: [] });
    const teacher = recordedManagedToken(mem, { accountId: SARA, sid: "a".repeat(32), authVersion: 1 }).token;
    for (const h of [{}, { "x-owner-token": teacher }, { "x-builder-token": teacher }]) expect((await call("GET", "", {}, h)).status).toBe(401);
    expect(R.READ_NAMES.length).toBe(9);
  });
});
