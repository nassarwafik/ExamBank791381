// Synthetic documents only. The real route and save validator, with in-memory storage seams.
import { expect, it, vi } from "vitest";
import { createRequire } from "node:module";
const { handler } = createRequire(import.meta.url)("../src/functions/class-gradebook.js");

function fixture({ owner = "teacher-a", status = "active", edit = true, approvals = null } = {}) {
  const classroom = { classId: "room", name: "Test", ownerId: owner, status };
  const categories = ["dup", "dup", "repair-1", "dup"].map((categoryId, i) => ({
    categoryId, title: "Part " + i, weight: [30, 50, 10, 10][i],
    items: [{ itemId: "i" + i, weight: 100, source: { kind: "manual", title: "Mark", maxScore: 100 } }]
  }));
  let scheme = { classId: "room", revision: 7, categories, updatedBy: "private-metadata" };
  const cells = Object.fromEntries([80, 90, 100, 90].map((score, i) => ["i" + i, { pupil: { score } }]));
  const logWarn = vi.fn(), recordAuditEvent = vi.fn();
  const uploadJsonConditional = vi.fn(async (_c, name, doc, etag) => {
    expect(name).toBe("platform/gradebooks/room/scheme.json");
    expect(etag).toBe("v7");
    scheme = doc;
    return "v8";
  });
  const deps = {
    requireBuilderAuth: () => ({ ok: true, user: { ver: 2, role: "teacher", sub: "teacher-a", am: "multi-user" } }),
    container: {}, sessionGrants: async () => ({ ok: true, has: c => edit || c !== "assignments.grading.grade" }),
    loadDocs: async () => [{ role: "student", userId: "pupil", classId: "room", displayName: "Private" }],
    downloadJsonOrNull: async (_c, name) => {
      if (name === "platform/classes/room.json") return classroom;
      if (name.endsWith("/approvals.json")) return approvals;
      if (name.endsWith("/scheme.json")) return scheme;
      throw new Error("unexpected read");
    },
    downloadJsonWithEtagOrNull: async (_c, name) => name.endsWith("/scheme.json")
      ? { value: scheme, etag: "v" + scheme.revision } : { value: { cells }, etag: "cells" },
    getReadConcurrency: () => 1, mapConcurrent: async (xs, _limit, fn) => Promise.all(xs.map(fn)),
    uploadJsonConditional, recordAuditEvent
  };
  const call = (resource = "", body = null) => handler({
    method: body ? "POST" : "GET", url: "http://test/api/class-gradebook?classId=room&resource=" + resource,
    headers: { get: () => "" }, json: async () => body
  }, deps, { logWarn });
  return { call, categories, logWarn, uploadJsonConditional, recordAuditEvent, deps };
}

it("distinguishes duplicate IDs from a temporary outage without logging or returning student data", async () => {
  const s = fixture();
  const r = await s.call();
  expect(r.status).toBe(409);
  expect(r.jsonBody).toMatchObject({ ok: false, code: "GRADEBOOK_CATEGORY_DUPLICATE" });
  expect(r.jsonBody).not.toHaveProperty("rows");
  expect(s.logWarn).toHaveBeenCalledWith("gradebook.scheme.invalid", { reason: "CATEGORY_ID_DUPLICATE" });
  expect(JSON.stringify([r.jsonBody, s.logWarn.mock.calls])).not.toMatch(/pupil|Private|private-metadata/);
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
  s.deps.downloadJsonWithEtagOrNull = async () => { throw new Error("offline"); };
  expect((await s.call()).status).toBe(503);
});

it("previews distinct IDs, preserves all item IDs, rejects stale saves and gives 88 only after explicit save", async () => {
  const s = fixture();
  const r = await s.call("scheme-repair");
  expect(r.status).toBe(200);
  const { scheme, etag, changes } = r.jsonBody;
  expect(etag).toBe("v7");
  expect(changes.map(x => x.index)).toEqual([1, 3]);
  expect(scheme.categories.map(c => c.items)).toEqual(s.categories.map(c => c.items));
  expect(new Set(scheme.categories.map(c => c.categoryId)).size).toBe(4);
  expect(scheme.categories[2].categoryId).toBe("repair-1");
  expect(JSON.stringify(r.jsonBody)).not.toMatch(/pupil|Private|private-metadata/);
  expect(s.categories[1].categoryId).toBe("dup");
  const save = tag => s.call("", { action: "scheme.save", classId: "room", scheme, etag: tag });
  expect((await save("v6")).jsonBody.code).toBe("STALE_SCHEME");
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
  expect((await save(etag)).status).toBe(200);
  expect(s.uploadJsonConditional).toHaveBeenCalledTimes(1);
  expect(s.recordAuditEvent).toHaveBeenCalledTimes(1);
  expect((await s.call()).jsonBody.rows[0].final.display).toBe(88);
  expect((await s.call("scheme-repair")).status).toBe(409);
});

it.each([
  [{ owner: "teacher-b" }, 404], [{ edit: false }, 403], [{ status: "archived" }, 409],
  [{ approvals: { parts: { dup: { snapshot: { items: [], students: {} } } } } }, 409],
  [{ approvals: { parts: {}, final: { snapshot: {} } } }, 409], [{ approvals: {} }, 503]
])("refuses unsafe repair previews %#", async (options, status) => {
  const s = fixture(options);
  const r = await s.call("scheme-repair");
  expect(r.status).toBe(status);
  expect(r.jsonBody).not.toHaveProperty("scheme");
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
});

it("does not silently fix a second defect or allow approval or cell edits under ambiguous IDs", async () => {
  const s = fixture();
  s.categories[1].items[0].itemId = "i0";
  expect((await s.call("scheme-repair")).jsonBody.code).toBe("SCHEME_INVALID");
  for (const action of ["entries.save", "final.approve"]) {
    const r = await s.call("", { action, classId: "room", schemeRevision: 7, items: [{ itemId: "i0", studentId: "pupil", score: 50 }] });
    expect(r.jsonBody.code).toBe("GRADEBOOK_CATEGORY_DUPLICATE");
  }
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
});

it.each(["constructor", "__proto__", "toString"])("refuses reserved category ID %s at save and read", async id => {
  const s = fixture();
  s.categories.forEach((c, i) => { c.categoryId = i ? "cat" + i : id; });
  const r = await s.call("", { action: "scheme.save", classId: "room", scheme: { categories: s.categories }, etag: "v7" });
  expect(r.status).toBe(400);
  expect(r.jsonBody.errors[0].code).toBe("CATEGORY_ID");
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
  expect((await s.call()).jsonBody).not.toHaveProperty("rows");
});

it("never persists a repair if an approval appears after preview", async () => {
  const s = fixture();
  const { scheme, etag } = (await s.call("scheme-repair")).jsonBody;
  const dl = s.deps.downloadJsonOrNull;
  s.deps.downloadJsonOrNull = (c, name) => name.endsWith("/approvals.json")
    ? { parts: { dup: { snapshot: { items: scheme.categories[0].items, students: {} } } } }
    : dl(c, name);
  const r = await s.call("", { action: "scheme.save", classId: "room", scheme, etag });
  expect(r.status).toBe(409);
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
});

it("does not reveal a project proposal when project access is withheld", async () => {
  const s = fixture();
  s.deps.sessionGrants = async () => ({ ok: true, has: c => c !== "projects.tracker.view" });
  s.categories[0].items[0].source = { kind: "project", projectCode: "example" };
  const r = await s.call("scheme-repair");
  expect(r.status).toBe(403);
  expect(r.jsonBody).not.toHaveProperty("scheme");
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
});

// E7 Review Fix 2 — a stored scheme that names another class is a corrupt document: no repair is proposed from it (503), nothing is
// written, and the reply carries no category of it.
it("refuses to propose a repair from a stored scheme that names another class", async () => {
  const s = fixture();
  const foreign = { classId: "other-room", revision: 7, categories: s.categories };
  s.deps.downloadJsonWithEtagOrNull = async (_c, name) => name.endsWith("/scheme.json")
    ? { value: foreign, etag: "v7" } : { value: { cells: {} }, etag: "cells" };
  const r = await s.call("scheme-repair");
  expect(r.status).toBe(503);
  expect(r.jsonBody).not.toHaveProperty("scheme");
  expect(JSON.stringify(r.jsonBody)).not.toMatch(/Part \d/);
  expect(s.uploadJsonConditional).not.toHaveBeenCalled();
  expect(s.recordAuditEvent).not.toHaveBeenCalled();
});
