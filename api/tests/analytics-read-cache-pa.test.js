import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { instrumentReadCost } from "./helpers/read-cost.js";
import { computeTeacherAnalytics } from "../src/lib/teacher-analytics-core.js";
import { listJson } from "../src/lib/platform-storage.js";
import { handler as analyticsHandler } from "../src/functions/teacher-analytics.js";

// Phase A — READ COST of the teacher analytics («لوحة المتابعة», the owner's view of a teacher's dashboard and the AI insight all
// call computeTeacherAnalytics). The class, user and assignment documents are read through the shared ETag-verified document cache
// (classes-students-read-cache → etag-doc-cache): every request still LISTS the three prefixes and reuses a document only when the
// listing reports, right now, the ETag of the copy kept. These tests prove that the cached read changes NO answer — against the
// pre-phase read (platform-storage listJson: download everything, passed through the `readDocs` seam) — through changes by any
// writer, tenancy changes, membership changes, a listing without ETags, a change racing the read, storage failures and concurrent
// requests; and that the submission reads are unchanged.
//
// Production builds a new container client for every request: each request here runs through a FRESH container object with the
// storage's URL, over one in-memory store.

const T0 = "2026-03-01T10:00:00.000Z";
const T1 = "teacher-one", T2 = "teacher-two";
let stores = 0;
const URLS = new WeakMap();
const urlOf = ctx => { if (!URLS.has(ctx)) URLS.set(ctx, "https://acct.blob.core.windows.net/bank-pa-" + (++stores) + "-" + Math.random().toString(36).slice(2)); return URLS.get(ctx); };
const perRequest = (ctx, url = urlOf(ctx)) => ({ ...ctx.container, url });
const U = id => "platform/users/" + id + ".json", C = id => "platform/classes/" + id + ".json", A = id => "platform/assignments/" + id + ".json";
const SUB = "platform/submissions/";

// 3 classes (c1, c3 of teacher-one; c2 of teacher-two) × 8 students, 3 published + 1 draft assignment per class, most students
// submitted; one student of c2 is also a member of c1 (shared class).
function seed() {
  const s = {};
  for (const [cid, owner] of [["c1", T1], ["c2", T2], ["c3", T1]]) {
    s[C(cid)] = { classId: cid, ownerId: owner, name: "الصف " + cid, status: "active", active: true, schoolYear: "2026", createdAt: T0 };
    for (let i = 1; i <= 8; i++) {
      const uid = cid + "s" + i;
      s[U(uid)] = { userId: uid, role: "student", classId: cid, ownerId: owner, displayName: "طالب " + uid, code: "4000000" + i, identityNumber: "90000000" + i, active: i !== 3, archived: false, ...(i === 5 ? {} : { lastLoginAt: T0 }), ...(cid === "c2" && i === 1 ? { sharedClasses: [{ classId: "c1" }] } : {}) };
    }
    for (let a = 1; a <= 4; a++) {
      const aid = cid + "a" + a;
      s[A(aid)] = { assignmentId: aid, classId: cid, ownerId: owner, status: a === 4 ? "draft" : "published", title: "اختبار " + aid, dueAt: "2026-0" + (a + 1) + "-10T07:00:00.000Z", totalMarks: 10, examSnapshot: { questions: [{ id: "q1", text: "R1# show ip route", topic: "التوجيه", marks: 10 }] } };
      for (let i = 1; i <= 8; i++) {
        if ((i + a) % 4 === 0) continue;
        const uid = cid + "s" + i, pct = 40 + ((i * 13 + a * 7) % 60), manual = (i + a) % 5 === 0 ? 2 : 0;
        s[SUB + aid + "/" + uid + ".json"] = { assignmentId: aid, studentId: uid, classId: cid, attempts: [{ attemptNumber: 1, submittedAt: "2026-0" + (a + 1) + "-09T07:00:00.000Z", score: pct / 10, totalMarks: 10, percentage: pct, manualReviewMarks: manual, finalized: manual === 0 }] };
      }
    }
  }
  return s;
}
const SCOPES = {
  global: { tenant: T1 },
  class: { tenant: T1, classId: "c1" },
  student: { tenant: T1, classId: "c1", studentId: "c1s2" },
  shared: { tenant: T1, classId: "c1", studentId: "c2s1" },
  otherTeacher: { tenant: T2 },
  single: { tenant: null },
  noAssignments: { tenant: T1, assignments: false }
};
const strip = body => JSON.parse(JSON.stringify(body, (k, v) => (k === "generatedAt" ? undefined : v)));
const answer = (container, opts, deps) => computeTeacherAnalytics(container, opts, deps).then(b => ({ status: 200, body: strip(b) }), e => ({ status: e.httpStatus || 500, error: e.message }));
/** The cached answer (fresh client, the store's URL) and the pre-phase answer (listJson) on the same store, at the same moment. */
async function both(ctx, opts) {
  const cached = await answer(perRequest(ctx), opts);
  const plain = await answer(perRequest(ctx, "https://plain.invalid/none"), opts, { readDocs: listJson });
  return { cached, plain };
}
const edit = (ctx, name, f) => { const v = ctx.getJson(name); f(v); ctx.setJson(name, v); };

describe("Phase A — the cached read changes no answer", () => {
  it("every scope answers exactly as the pre-phase read, cold, warm and after each kind of change", async () => {
    const ctx = createMemoryContainer(seed());
    const STEPS = [
      ["cold", () => {}],
      ["warm", () => {}],
      ["student renamed", () => edit(ctx, U("c1s2"), v => { v.displayName = "اسم جديد"; })],
      ["student archived", () => edit(ctx, U("c1s4"), v => { v.archived = true; })],
      ["student moved to another class", () => edit(ctx, U("c1s6"), v => { v.classId = "c3"; })],
      ["student deleted", () => ctx.store.delete(U("c1s7"))],
      ["shared membership removed", () => edit(ctx, U("c2s1"), v => { delete v.sharedClasses; })],
      ["class transferred to another teacher", () => edit(ctx, C("c1"), v => { v.ownerId = T2; })],
      ["class transferred back", () => edit(ctx, C("c1"), v => { v.ownerId = T1; })],
      ["class archived", () => edit(ctx, C("c3"), v => { v.status = "archived"; v.active = false; })],
      ["assignment unpublished", () => edit(ctx, A("c1a1"), v => { v.status = "archived"; })],
      ["assignment published", () => edit(ctx, A("c1a4"), v => { v.status = "published"; })],
      ["submission regraded", () => edit(ctx, SUB + "c1a3/c1s2.json", v => { v.attempts[0].percentage = 5; })]
    ];
    const seen = new Set();
    for (const [step, apply] of STEPS) {
      apply();
      for (const [label, opts] of Object.entries(SCOPES)) {
        const { cached, plain } = await both(ctx, opts);
        expect(cached, step + " / " + label).toEqual(plain);
        seen.add(cached.status);
      }
    }
    expect([...seen].sort()).toEqual([200, 400, 404]);   // the rejected scopes (revoked class, removed membership) are covered
  });

  it("a revoked class or membership is refused on the warm request, never served from a kept copy", async () => {
    const ctx = createMemoryContainer(seed());
    expect((await answer(perRequest(ctx), SCOPES.class)).status).toBe(200);
    expect((await answer(perRequest(ctx), SCOPES.shared)).status).toBe(200);
    edit(ctx, C("c1"), v => { v.ownerId = T2; });
    expect(await answer(perRequest(ctx), SCOPES.class)).toEqual({ status: 404, error: "الصف غير موجود." });
    const global = await answer(perRequest(ctx), SCOPES.global);
    expect(global.body.classes.map(c => c.classId)).toEqual(["c3"]);
    expect(global.body.students.some(s => String(s.classId) === "c1")).toBe(false);
    edit(ctx, C("c1"), v => { v.ownerId = T1; });
    edit(ctx, U("c2s1"), v => { delete v.sharedClasses; });
    expect(await answer(perRequest(ctx), SCOPES.shared)).toEqual({ status: 400, error: "الطالب المحدد لا ينتمي إلى الصف المحدد." });
  });
});

describe("Phase A — what is read", () => {
  it("a warm request downloads no unchanged class, user or assignment document; it still lists them; submissions are read as before", async () => {
    const ctx = createMemoryContainer(seed()), rc = instrumentReadCost(ctx.container);
    for (const [label, opts] of Object.entries({ global: SCOPES.global, class: SCOPES.class, student: SCOPES.student })) {
      rc.reset();
      const first = await answer(perRequest(ctx), opts);
      const firstSubs = rc.downloadsOf(SUB), firstSubLists = rc.listsUnder(SUB);
      rc.reset();
      const again = await answer(perRequest(ctx), opts);
      expect(again, label).toEqual(first);
      for (const p of ["platform/classes/", "platform/users/", "platform/assignments/"]) {
        expect(rc.listsOf(p), label + " lists " + p).toBe(1);
        expect(rc.downloadsOf(p), label + " downloads " + p).toBe(0);
      }
      expect(rc.downloadsOf(SUB), label).toBe(firstSubs);             // the submission path is unchanged: read again every time
      expect(rc.listsUnder(SUB), label).toBe(firstSubLists);
      expect(firstSubs, label).toBeGreaterThan(0);
    }
  });

  it("a changed document is downloaded again (only it), and the answer follows it", async () => {
    const ctx = createMemoryContainer(seed()), rc = instrumentReadCost(ctx.container);
    await answer(perRequest(ctx), SCOPES.class);
    edit(ctx, U("c1s2"), v => { v.displayName = "اسم بعد التعديل"; });
    rc.reset();
    const r = await answer(perRequest(ctx), SCOPES.class);
    expect(rc.downloadsOf("platform/users/")).toBe(1);
    expect(rc.downloadsExact(U("c1s2"))).toBe(1);
    expect(rc.downloadsOf("platform/classes/") + rc.downloadsOf("platform/assignments/")).toBe(0);
    expect(r.body.students.find(s => s.userId === "c1s2").displayName).toBe("اسم بعد التعديل");
  });

  it("a listing without ETags downloads every document every time (and the answers stay exact)", async () => {
    const ctx = createMemoryContainer(seed()), rc = instrumentReadCost(ctx.container);
    const orig = ctx.container.listBlobsFlat;
    ctx.container.listBlobsFlat = o => ({ async *[Symbol.asyncIterator]() { for await (const b of orig(o)) yield { name: b.name }; } });
    await answer(perRequest(ctx), SCOPES.class);
    edit(ctx, U("c1s3"), v => { v.displayName = "بلا وسم"; });
    rc.reset();
    const { cached, plain } = await both(ctx, SCOPES.class);
    expect(cached).toEqual(plain);
    expect(cached.body.students.find(s => s.userId === "c1s3").displayName).toBe("بلا وسم");
    const users = ctx.names("platform/users/").length;
    expect(rc.downloadsOf("platform/users/")).toBe(2 * users);       // both reads downloaded every user: nothing reused
  });
});

describe("Phase A — freshness, failures and isolation", () => {
  for (const [kind, change] of [
    ["changed", ctx => edit(ctx, U("c1s2"), v => { v.archived = true; })],
    ["deleted", ctx => ctx.store.delete(U("c1s2"))]
  ]) {
    it("a document " + kind + " between the listing and its read: the answer is the state before or after the change, never another; the next request is exact", async () => {
      const ctx = createMemoryContainer(seed());
      const before = await answer(perRequest(ctx), SCOPES.class);    // warm (and the answer before the change)
      const orig = ctx.container.listBlobsFlat;
      let fired = false;
      ctx.container.listBlobsFlat = o => ({ async *[Symbol.asyncIterator]() { for await (const b of orig(o)) yield b; if (!fired && o.prefix === "platform/users/") { fired = true; change(ctx); } } });
      const during = await answer(perRequest(ctx), SCOPES.class);
      expect(fired).toBe(true);
      ctx.container.listBlobsFlat = orig;
      const { cached: next, plain: after } = await both(ctx, SCOPES.class);
      expect(next).toEqual(after);
      expect(after.body.students.some(s => s.userId === "c1s2")).toBe(false);
      expect([before, after]).toContainEqual(during);
    });
  }

  it("a storage error on a changed document fails the request (no kept copy is served); a listing error fails it too", async () => {
    const ctx = createMemoryContainer(seed());
    await answer(perRequest(ctx), SCOPES.class);                     // warm: c1s2 kept
    edit(ctx, U("c1s2"), v => { v.archived = true; });
    const og = ctx.container.getBlobClient;
    ctx.container.getBlobClient = name => { const c = og(name); if (name === U("c1s2")) c.download = async () => { const e = new Error("Server busy"); e.statusCode = 503; throw e; }; return c; };
    expect(await answer(perRequest(ctx), SCOPES.class)).toEqual({ status: 500, error: "Server busy" });
    ctx.container.getBlobClient = og;
    const ol = ctx.container.listBlobsFlat;
    ctx.container.listBlobsFlat = o => { if (o.prefix === "platform/classes/") throw Object.assign(new Error("list failure"), { statusCode: 503 }); return ol(o); };
    expect(await answer(perRequest(ctx), SCOPES.class)).toEqual({ status: 500, error: "list failure" });
    ctx.container.listBlobsFlat = ol;
    const after = await answer(perRequest(ctx), SCOPES.class);
    expect(after.body.students.some(s => s.userId === "c1s2")).toBe(false);
  });

  it("another storage (same blob names, same ETag values, different content) never answers from this storage's copies", async () => {
    const a = createMemoryContainer(seed()), b = createMemoryContainer(seed());
    // the two stores were written in the same order, so every blob has the SAME ETag in both — only the URL tells them apart
    expect(a.store.get(U("c1s2")).etag).toBe(b.store.get(U("c1s2")).etag);
    await answer(perRequest(a), SCOPES.class);
    const swapped = seed();
    for (const [name, value] of Object.entries(swapped)) if (name.startsWith("platform/users/c1")) b.store.get(name).content = Buffer.from(JSON.stringify({ ...value, displayName: "حساب آخر " + value.userId }));
    const rb = await answer(perRequest(b), SCOPES.class);
    const own = rb.body.students.filter(s => s.userId.startsWith("c1"));
    expect(own.length).toBeGreaterThan(0);
    expect(own.every(s => s.displayName.startsWith("حساب آخر "))).toBe(true);
  });

  it("one teacher's warm cache never widens another teacher's answer", async () => {
    const ctx = createMemoryContainer(seed());
    await answer(perRequest(ctx), SCOPES.global);
    await answer(perRequest(ctx), SCOPES.class);
    const { cached, plain } = await both(ctx, SCOPES.otherTeacher);
    expect(cached).toEqual(plain);
    expect(cached.body.classes.map(c => c.classId)).toEqual(["c2"]);
    expect(await answer(perRequest(ctx), { tenant: T2, classId: "c1" })).toEqual({ status: 404, error: "الصف غير موجود." });
  });

  it("concurrent requests of several teachers and scopes answer exactly as the same requests one by one with the pre-phase read", async () => {
    const ctx = createMemoryContainer(seed());
    const batch = [SCOPES.global, SCOPES.class, SCOPES.student, SCOPES.shared, SCOPES.otherTeacher, { tenant: T2, classId: "c2" }, SCOPES.single, SCOPES.global, SCOPES.class, { tenant: T2, classId: "c1" }];
    const expected = [];
    for (const opts of batch) expected.push(await answer(perRequest(ctx, "https://plain.invalid/none"), opts, { readDocs: listJson }));
    const cold = await Promise.all(batch.map(opts => answer(perRequest(ctx), opts)));
    expect(cold).toEqual(expected);
    edit(ctx, U("c1s2"), v => { v.displayName = "تغيير متزامن"; });
    const expected2 = [];
    for (const opts of batch) expected2.push(await answer(perRequest(ctx, "https://plain.invalid/none"), opts, { readDocs: listJson }));
    const warm = await Promise.all(batch.map(opts => answer(perRequest(ctx), opts)));
    expect(warm).toEqual(expected2);
  });

  it("the HTTP route answers the identical body on a warm request", async () => {
    const ctx = createMemoryContainer(seed()), rc = instrumentReadCost(ctx.container);
    const get = () => { const container = perRequest(ctx); return analyticsHandler({ method: "GET", url: "https://x/api/teacher-analytics?classId=c1" }, { requireBuilderAuth: () => ({ ok: true }), container }); };
    const first = await get();
    rc.reset();
    const again = await get();
    expect(again.status).toBe(200);
    expect(strip(again.jsonBody)).toEqual(strip(first.jsonBody));
    expect(rc.downloadsOf("platform/users/") + rc.downloadsOf("platform/classes/") + rc.downloadsOf("platform/assignments/")).toBe(0);
  });
});
