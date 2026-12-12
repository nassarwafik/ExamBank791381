// BGR38 — «بجروتي+»: the owner's retention period for archived layers (docs/enterprise-bagrut-bgr-plan.md §52), with the conservative answer
// to §46.5 until the owner decides: NO automatic deletion, ever. The owner sets a period (none by default); an ARCHIVED layer whose
// period has passed is labelled «due» on the owner's card; the owner deletes it himself with the existing, unchanged deletion (BGR9).
// Real handlers, an in-memory container, synthetic data only.
import { describe, it, expect, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { CARMEL, platform, own, cohortWithCoordinator, activateSeedRules, snapshot } from "./fixtures/bagrut-platform.js";

const cjs = createRequire(import.meta.url);
const { OWNER_AUDIT_PREFIX } = await import("../src/lib/audit-log.js");
const { cohortDocName } = cjs("../src/lib/bagrut/cohorts.js");
const { RETENTION_NAME, dueAt } = cjs("../src/lib/bagrut/retention.js");

let p, cohortId;
const YEAR = 365 * 24 * 3600e3;
const listed = async () => (await own(p, "", {})).jsonBody;
const mine = async () => (await listed()).cohorts.find(c => c.cohortId === cohortId);
const archivedAt = iso => p.mem.setJson(cohortDocName(cohortId), { ...p.mem.getJson(cohortDocName(cohortId)), archivedAt: iso });
const retentionEvents = () => p.mem.names(OWNER_AUDIT_PREFIX).map(n => p.mem.getJson(n)).filter(e => /retention/.test(e.action)).map(e => [e.action, e.details && e.details.from, e.details && e.details.to]);

beforeEach(async () => {
  p = platform();
  ({ cohortId } = await cohortWithCoordinator(p));
  await activateSeedRules(p, cohortId);
});

describe("BGR38 the owner's period", () => {
  it("none by default: no layer is ever due, archived or not", async () => {
    await own(p, "archive", { cohortId });
    archivedAt(new Date(p.clock.t - 30 * YEAR).toISOString());
    const body = await listed();
    expect(body.retention).toEqual({ rev: 0, keepYears: null });
    expect([body.cohorts[0].retentionDueAt, body.cohorts[0].retentionDue]).toEqual([null, false]);
  });

  it("set, recorded before it happens; refused when not 1–15 years or null; a stale revision refused; repeated, nothing recorded", async () => {
    for (const keepYears of [0, 16, 1.5, "2", undefined, true]) expect((await own(p, "retention", { keepYears, expectedRev: 0 })).jsonBody.code).toBe("BAGRUT_RETENTION_INVALID");
    const set = await own(p, "retention", { keepYears: 7, expectedRev: 0 });
    expect([set.status, set.jsonBody.retention, set.jsonBody.changed]).toEqual([200, { rev: 1, keepYears: 7 }, true]);
    expect((await own(p, "retention", { keepYears: 3, expectedRev: 0 })).jsonBody.code).toBe("BAGRUT_STALE");
    expect((await own(p, "retention", { keepYears: 7, expectedRev: 1 })).jsonBody.changed).toBe(false);
    expect((await own(p, "retention", { keepYears: null, expectedRev: 1 })).jsonBody.retention).toEqual({ rev: 2, keepYears: null });
    expect(retentionEvents().map(e => JSON.stringify(e)).sort()).toEqual([["owner.bagrut.retention-set", null, 7], ["owner.bagrut.retention-set", 7, null]].map(e => JSON.stringify(e)).sort());
    expect(p.mem.getJson(RETENTION_NAME)).toMatchObject({ schemaVersion: 1, rev: 2, keepYears: null, updatedBy: expect.stringMatching(/^owner:/) });
  });

  it("a stored period this code cannot read: reported, and no layer is due; it is not overwritten", async () => {
    await own(p, "archive", { cohortId });
    archivedAt(new Date(p.clock.t - 30 * YEAR).toISOString());
    for (const doc of [{ schemaVersion: 1, rev: 1, keepYears: 0 }, { schemaVersion: 2, rev: 1, keepYears: 1 }, "x"]) {
      p.mem.setJson(RETENTION_NAME, doc);
      const body = await listed();
      expect([body.retention, body.cohorts[0].retentionDue, body.cohorts[0].retentionDueAt]).toEqual([null, false, null]);
      expect((await own(p, "retention", { keepYears: 1, expectedRev: 1 })).status).toBe(503);
      expect(p.mem.getJson(RETENTION_NAME)).toEqual(doc);
    }
  });
});

describe("BGR38 which layer is due", () => {
  beforeEach(async () => { expect((await own(p, "retention", { keepYears: 1, expectedRev: 0 })).status).toBe(200); });

  it("an archived layer is due from its archive day plus the period — not a moment before", async () => {
    await own(p, "archive", { cohortId });
    const at = new Date(p.clock.t - YEAR).toISOString();   // 2025-12-02T09:00Z: one calendar year before is 2026-12-02T09:00Z = now
    archivedAt(at);
    expect(dueAt({ status: "archived", archivedAt: at }, 1)).toBe(new Date(p.clock.t).toISOString());
    expect(await mine()).toMatchObject({ retentionDueAt: new Date(p.clock.t).toISOString(), retentionDue: true });
    archivedAt(new Date(p.clock.t - YEAR + 1).toISOString());
    expect((await mine()).retentionDue).toBe(false);
    expect(dueAt({ status: "archived", archivedAt: "2024-02-29T00:00:00.000Z" }, 1)).toBe("2025-03-01T00:00:00.000Z");
  });

  it("an active layer, a restored one, or an archive date that is not understood is never due", async () => {
    expect(await mine()).toMatchObject({ retentionDueAt: null, retentionDue: false });
    await own(p, "archive", { cohortId });
    archivedAt("not a date");
    expect((await mine()).retentionDue).toBe(false);
    archivedAt(new Date(p.clock.t - 3 * YEAR).toISOString());
    expect((await mine()).retentionDue).toBe(true);
    await own(p, "unarchive", { cohortId });
    expect(await mine()).toMatchObject({ retentionDueAt: null, retentionDue: false });
    // an ACTIVE layer that still carries an old archive date (written by an older version, or by hand) is never due either
    archivedAt(new Date(p.clock.t - 3 * YEAR).toISOString());
    expect(p.mem.getJson(cohortDocName(cohortId)).status).toBe("active");
    expect(await mine()).toMatchObject({ retentionDueAt: null, retentionDue: false });
  });

  it("nothing is deleted: reading the due layer writes nothing; deleting it is the owner's unchanged path (empty, name typed)", async () => {
    await own(p, "archive", { cohortId });
    archivedAt(new Date(p.clock.t - 3 * YEAR).toISOString());
    const before = snapshot(p.mem, ["platform/owner-audit"]);
    for (let i = 0; i < 3; i++) expect((await mine()).retentionDue).toBe(true);
    expect(snapshot(p.mem, ["platform/owner-audit"])).toBe(before);
    const refused = await own(p, "delete-cohort", { cohortId, confirmLabel: "طبقة خريجي 2027 (تجريبية)" });
    expect([refused.status, refused.jsonBody.code]).toEqual([409, "BAGRUT_COHORT_NOT_EMPTY"]);
    for (const classId of ["cA", "cB"]) await own(p, "remove-homeroom", { cohortId, classId });
    await own(p, "remove-coordinator", { cohortId, accountId: CARMEL });
    expect((await own(p, "delete-cohort", { cohortId, confirmLabel: "اسم آخر" })).jsonBody.code).toBe("BAGRUT_CONFIRM_MISMATCH");
    expect((await own(p, "delete-cohort", { cohortId, confirmLabel: "طبقة خريجي 2027 (تجريبية)" })).status).toBe(200);
  });

  it("the retention module can delete nothing (no delete call in it)", () => {
    const source = readFileSync(new URL("../src/lib/bagrut/retention.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
    expect(source).not.toMatch(/delete|remove|erase/i);
  });
});
