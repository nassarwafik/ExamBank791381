// E7 Review Fix 3 (#960, RF2-960-3) — the release risk «duplicate category IDs in a class that already has approvals», shown end to end
// on SYNTHETIC documents through the real teacher route (class-gradebook) and the real student route (student-gradebook), with one
// shared in-memory store. What these cases prove (docs/enterprise-gradebook-e7-repair.md §Approved marks):
//   • a partial or a final approval made before the duplicate was detected stays EXACTLY as stored — no route writes the approvals
//     document, and the student keeps seeing the frozen marks;
//   • the teacher sees a refusal that says why, never a computed table, never an automatic repair or reopen;
//   • a stale preview and an intervening approval are refused without a write;
//   • the documented limit: the approvals and scheme documents are separate blobs, so an approval written by another writer between the
//     save's approval check and its conditional scheme upload is not seen by that save. The frozen marks are still not changed.
// No production data, no inventory, no migration.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
const require_ = createRequire(import.meta.url);
const teacherRoute = require_("../src/functions/class-gradebook.js");
const studentRoute = require_("../src/functions/student-gradebook.js");

const CLASS = "room";
const clone = x => JSON.parse(JSON.stringify(x));
const manual = (itemId, title) => ({ itemId, weight: 100, source: { kind: "manual", title, maxScore: 100 } });
// The stored scheme: the second category reuses the first one's ID (the legacy defect); weights 30/50/10/10.
const storedScheme = () => ({
  classId: CLASS, revision: 7,
  categories: [["dup", "اختبارات", 30], ["dup", "مشروع", 50], ["c3", "مشاركة", 10], ["c4", "واجبات", 10]]
    .map(([categoryId, title, weight], i) => ({ categoryId, title, weight, items: [manual("i" + i, title)] }))
});
// What an approval made before the guard may have frozen: the part «dup» and a final of 91 (the overwritten value, not 88).
const frozenPart = () => ({
  approvedAt: "2026-11-30T09:00:00.000Z", approvedBy: "teacher-a", schemeRevision: 7,
  snapshot: { title: "اختبارات", weight: 30, items: [{ ...manual("i0", "اختبارات"), title: "اختبارات" }],
    students: { pupil: { value: 80, cells: { i0: { state: "graded", percent: 80 } } } } }
});
const frozenFinal = () => ({
  approvedAt: "2026-11-30T09:05:00.000Z", approvedBy: "teacher-a", schemeRevision: 7,
  snapshot: { weights: { dup: 30 }, students: { pupil: { value: 91 } } }
});

function world({ approvals = null } = {}) {
  const docs = new Map([
    ["platform/classes/" + CLASS + ".json", { value: { classId: CLASS, name: "صف تجريبي", ownerId: "teacher-a", status: "active" }, etag: "k1" }],
    ["platform/gradebooks/" + CLASS + "/scheme.json", { value: storedScheme(), etag: "v7" }],
    ["platform/gradebooks/" + CLASS + "/entries.json", { value: { cells: { i0: { pupil: { score: 80 } }, i1: { pupil: { score: 90 } }, i2: { pupil: { score: 100 } }, i3: { pupil: { score: 90 } } } }, etag: "e1" }],
    ...(approvals ? [["platform/gradebooks/" + CLASS + "/approvals.json", { value: approvals, etag: "a1" }]] : [])
  ]);
  const writes = [];
  const hooks = { beforeSchemeRead: null };
  const read = name => (docs.has(name) ? clone(docs.get(name).value) : null);
  const deps = {
    requireBuilderAuth: () => ({ ok: true, user: { ver: 2, role: "teacher", sub: "teacher-a", am: "multi-user" } }),
    container: {}, sessionGrants: async () => ({ ok: true, has: () => true }),
    loadDocs: async () => [{ role: "student", userId: "pupil", classId: CLASS, displayName: "طالب" }],
    downloadJsonOrNull: async (_c, name) => read(name),
    downloadJsonWithEtagOrNull: async (_c, name) => {
      if (name.endsWith("/scheme.json") && hooks.beforeSchemeRead) { const h = hooks.beforeSchemeRead; hooks.beforeSchemeRead = null; h(); }
      return docs.has(name) ? { value: read(name), etag: docs.get(name).etag } : { value: null, etag: null };
    },
    uploadJsonConditional: vi.fn(async (_c, name, doc, etag) => {
      const cur = docs.get(name);
      if ((cur ? cur.etag : null) !== etag) throw Object.assign(new Error("precondition"), { statusCode: 412, code: "ConditionNotMet" });
      const next = "v" + doc.revision;
      docs.set(name, { value: clone(doc), etag: next });
      writes.push(name);
      return next;
    }),
    mutateJsonWithRetry: vi.fn(async () => { throw new Error("no approvals write is expected in these cases"); }),
    recordAuditEvent: vi.fn(async () => {}),
    getReadConcurrency: () => 1, mapConcurrent: async (xs, _l, fn) => Promise.all(xs.map(fn)),
    now: () => Date.parse("2026-12-21T08:00:00.000Z")
  };
  const obs = { logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() };
  const teacher = (resource = "", body = null) => teacherRoute.handler({
    method: body ? "POST" : "GET", url: "http://test/api/class-gradebook?classId=" + CLASS + (resource ? "&resource=" + resource : ""),
    headers: { get: () => "" }, json: async () => body
  }, deps, obs);
  const student = () => studentRoute.handler({ method: "GET", url: "http://test/api/student-gradebook", headers: { get: () => "" } }, {
    requireActiveStudentSession: async () => ({ ok: true, container: {}, student: { userId: "pupil", classId: CLASS } }),
    downloadJsonOrNull: async (_c, name) => read(name), now: deps.now
  }, obs);
  const approvalsNow = () => read("platform/gradebooks/" + CLASS + "/approvals.json");
  const otherWriter = { saveScheme: change => { const d = docs.get("platform/gradebooks/" + CLASS + "/scheme.json"); const v = change(clone(d.value)); docs.set("platform/gradebooks/" + CLASS + "/scheme.json", { value: v, etag: "v" + v.revision }); },
    approve: doc => docs.set("platform/gradebooks/" + CLASS + "/approvals.json", { value: clone(doc), etag: "a9" }) };
  return { deps, teacher, student, approvalsNow, writes, hooks, otherWriter, schemeNow: () => read("platform/gradebooks/" + CLASS + "/scheme.json") };
}
// A distinct-ID version of the stored scheme, as the teacher could send it by hand (the second occurrence renamed).
const handRepaired = () => ({ categories: storedScheme().categories.map((c, i) => (i === 1 ? { ...c, categoryId: "c2" } : c)) });
const MUTATIONS = [
  ["entries.save", { items: [{ itemId: "i1", studentId: "pupil", score: 70 }], schemeRevision: 7 }],
  ["part.approve", { categoryId: "dup", schemeRevision: 7 }],
  ["final.approve", { schemeRevision: 7 }]
];

describe.each([
  ["a partial approval", () => ({ parts: { dup: frozenPart() }, final: null, history: [{ action: "part.approve", categoryId: "dup", at: "2026-11-30T09:00:00.000Z", by: "teacher-a" }] }), "SCHEME_REPAIR_LOCKED"],
  ["a final approval", () => ({ parts: { dup: frozenPart() }, final: frozenFinal(), history: [] }), "FINAL_APPROVED"]
])("RF2-960-3 — duplicate category IDs in a class with %s", (_name, approvals, directSaveCode) => {
  it("the teacher gets a refusal that says why; nothing is computed, repaired, approved or reopened", async () => {
    const w = world({ approvals: approvals() });
    const before = w.approvalsNow();

    const read = await w.teacher();
    expect(read.status).toBe(409);
    expect(read.jsonBody).toEqual({ ok: false, code: "GRADEBOOK_CATEGORY_DUPLICATE", error: "تكرّر معرّف قسم في مخطط العلامات. أوقفنا الحساب حتى يراجع المعلّم المخطط." });

    const preview = await w.teacher("scheme-repair");
    expect(preview.status).toBe(409);
    expect(preview.jsonBody.code).toBe("SCHEME_REPAIR_LOCKED");
    expect(preview.jsonBody.error).toBe("توجد علامات معتمدة. يلزم فحصها يدويًا قبل أي إصلاح. لم تتغير العلامات.");
    expect(preview.jsonBody).not.toHaveProperty("scheme");

    const direct = await w.teacher("", { action: "scheme.save", classId: CLASS, scheme: handRepaired(), etag: "v7" });
    expect(direct.status).toBe(409);
    expect(direct.jsonBody.code).toBe(directSaveCode);

    for (const [action, extra] of MUTATIONS) {
      const r = await w.teacher("", { action, classId: CLASS, ...extra });
      expect(r.status, action).toBe(409);
      expect(r.jsonBody.code, action).toBe("GRADEBOOK_CATEGORY_DUPLICATE");
    }

    expect(w.writes).toEqual([]);
    expect(w.deps.mutateJsonWithRetry).not.toHaveBeenCalled();
    expect(w.deps.recordAuditEvent).not.toHaveBeenCalled();
    expect(w.approvalsNow()).toEqual(before);             // frozen marks preserved byte for byte (as JSON)
    expect(w.schemeNow()).toEqual(storedScheme());
  });

  it("the student keeps seeing exactly the frozen approved marks", async () => {
    const w = world({ approvals: approvals() });
    const r = await w.student();
    expect(r.status).toBe(200);
    const [cls] = r.jsonBody.classes;
    expect(cls.parts).toEqual([expect.objectContaining({ categoryId: "dup", title: "اختبارات", value: 80 })]);
    expect(cls.final).toEqual(approvals().final ? expect.objectContaining({ value: 91 }) : null);
  });
});

describe("RF2-960-3 — a repair is never saved from a stale or overtaken preview", () => {
  it("stale preview: another save after the preview refuses the repair; a new preview carries the new version", async () => {
    const w = world();
    const first = await w.teacher("scheme-repair");
    expect(first.status).toBe(200);
    expect(first.jsonBody.etag).toBe("v7");
    w.otherWriter.saveScheme(s => ({ ...s, revision: 8, categories: s.categories.map((c, i) => (i === 3 ? { ...c, title: "واجبات منزلية" } : c)) }));
    const save = await w.teacher("", { action: "scheme.save", classId: CLASS, scheme: first.jsonBody.scheme, etag: first.jsonBody.etag });
    expect(save.status).toBe(409);
    expect(save.jsonBody.code).toBe("STALE_SCHEME");
    expect(w.writes).toEqual([]);
    const again = await w.teacher("scheme-repair");
    expect(again.jsonBody.etag).toBe("v8");
    expect(again.jsonBody.scheme.categories[3].title).toBe("واجبات منزلية");
  });

  it("intervening approval (e.g. written by an instance still on the old code): refused before the write, the approval untouched", async () => {
    const w = world();
    const preview = (await w.teacher("scheme-repair")).jsonBody;
    const approval = { parts: { dup: frozenPart() }, final: null, history: [] };
    w.otherWriter.approve(approval);
    const save = await w.teacher("", { action: "scheme.save", classId: CLASS, scheme: preview.scheme, etag: preview.etag });
    expect(save.status).toBe(409);
    expect(save.jsonBody.code).toBe("SCHEME_REPAIR_LOCKED");
    expect(w.writes).toEqual([]);
    expect(w.approvalsNow()).toEqual(approval);
    expect((await w.teacher("scheme-repair")).jsonBody.code).toBe("SCHEME_REPAIR_LOCKED");
  });

  it("documented limit: an approval written between the save's approval check and its scheme upload is not seen (separate blobs); the frozen marks still do not change", async () => {
    const w = world();
    const preview = (await w.teacher("scheme-repair")).jsonBody;
    const approval = { parts: { dup: frozenPart() }, final: null, history: [] };
    // saveScheme reads the approvals (lock check) BEFORE it re-reads the scheme with its ETag; the race lands in between.
    w.hooks.beforeSchemeRead = () => w.otherWriter.approve(approval);
    const save = await w.teacher("", { action: "scheme.save", classId: CLASS, scheme: preview.scheme, etag: preview.etag });
    expect(save.status).toBe(200);                                  // not detected: no transaction spans the two documents
    expect(w.writes).toEqual(["platform/gradebooks/" + CLASS + "/scheme.json"]);
    expect(w.approvalsNow()).toEqual(approval);                     // …but the approval is never rewritten or dropped
    expect(w.deps.mutateJsonWithRetry).not.toHaveBeenCalled();
    const student = await w.student();
    expect(student.jsonBody.classes[0].parts).toEqual([expect.objectContaining({ categoryId: "dup", value: 80 })]);
  });
});

describe("RF2-960-3 — what the merge changes for a class with the defect and no approval yet", () => {
  it("no value is computed and nothing can be approved, so no NEW wrong mark can be frozen (main computes 91 instead of 88 and freezes it)", async () => {
    const w = world();
    const read = await w.teacher();
    expect(read.status).toBe(409);
    expect(read.jsonBody).not.toHaveProperty("rows");
    for (const [action, extra] of MUTATIONS) {
      const r = await w.teacher("", { action, classId: CLASS, ...extra });
      expect(r.jsonBody.code, action).toBe("GRADEBOOK_CATEGORY_DUPLICATE");
    }
    expect(w.approvalsNow()).toBeNull();
    expect((await w.student()).jsonBody.classes).toEqual([]);
  });
});
