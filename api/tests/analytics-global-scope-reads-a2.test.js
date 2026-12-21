import { describe, it, expect } from "vitest";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { instrumentReadCost } from "./helpers/read-cost.js";
import { computeTeacherAnalytics } from "../src/lib/teacher-analytics-core.js";
import { handler as analyticsHandler } from "../src/functions/teacher-analytics.js";
import { assignmentIdFor, createRequestDigest } from "../src/lib/assignment-create-key.js";

// Phase A2 — the «all classes» (GLOBAL) scope of the teacher analytics downloads only the submissions it needs: those of the
// published, in-range assignments of the teacher's OWN canonical-active classes (the same `inScope` the answer is built from).
// Before A2 it downloaded the submissions of every published assignment on the platform — other teachers' classes and the
// teacher's own archived classes included — and filtered them out afterwards.
//
// What is proven here, over a multi-teacher store (two teachers, a legacy unowned class visible to both, archived classes in both
// archived forms, a numeric legacy class id, a shared student, a flat legacy blob, drafts, archived assignments and history):
//   • read cost: the downloaded submission names equal an INDEPENDENT oracle computed from the stored documents (never another
//     teacher's folder, never an archived class's folder, never a draft or archived assignment's folder);
//   • tenancy bound: a teacher's request downloads no submission outside its own scope except UNPARSEABLE names (a blob with no
//     assignment folder, which no writer of the platform produces), exactly as before (R28 over-inclusion rule);
//   • parity: every scope answers deep-equal to the pre-A2 pipeline (`scopedGlobalReads: false`) and to the full scan (every listed
//     submission downloaded) through changes of class lifecycle, ownership, assignment status and class, membership and marks;
//   • nothing is kept between requests: the scope is decided from the class documents of each request;
//   • reads: still ONE listing of each prefix per request (classes are read once, earlier), downloads bounded by the read concurrency.

const T1 = "teacher-one", T2 = "teacher-two";
const SUB = "platform/submissions/", CLS = "platform/classes/", USR = "platform/users/", ASG = "platform/assignments/";
const C = id => CLS + id + ".json", U = id => USR + id + ".json", A = id => ASG + id + ".json";
const FROM = Date.parse("2026-02-01T00:00:00.000Z"), TO = Date.parse("2026-04-30T00:00:00.000Z");
const PRE_A2 = { scopedGlobalReads: false };
const FULL_SCAN = { scopedGlobalReads: false, selectSubmissionNames: names => names };

// [classId, owner, lifecycle]: owner null = a pre-tenancy class (shared: visible to both teachers, LEGACY_DATA_OWNER unset).
const CLASSES = [
  ["c1", T1, "active"], ["c3", T1, "active"], ["cA", T1, "archived"], ["cX", T1, "inactive"], [42, T1, "active"],
  ["cL", null, "active"], ["c2", T2, "active"], ["cB", T2, "active"], ["cZ", T2, "archived"]
];
function seed() {
  const s = {};
  for (const [cid, owner, life] of CLASSES) {
    s[C(cid)] = { classId: cid, ...(owner ? { ownerId: owner } : {}), name: "الصف " + cid, grade: "10", schoolYear: "2025-2026", status: life === "archived" ? "archived" : "active", active: life === "active" };
    for (let i = 1; i <= 6; i++) {
      const uid = cid + "s" + i;
      s[U(uid)] = { userId: uid, role: "student", classId: cid, ...(owner ? { ownerId: owner } : {}), displayName: "طالب " + uid, code: "5000000" + i, active: i !== 3, archived: i === 6, ...(i === 5 ? {} : { lastLoginAt: "2026-03-01T08:00:00.000Z" }), ...(cid === "c2" && i === 1 ? { sharedClasses: [{ classId: "c1" }] } : {}) };
    }
    const dates = ["2026-02-10T07:00:00.000Z", "2026-03-10T07:00:00.000Z", "2025-03-10T07:00:00.000Z", "2026-03-20T07:00:00.000Z", "2026-03-25T07:00:00.000Z"];
    const statuses = ["published", "published", "published", "draft", "archived"];
    for (let a = 1; a <= 5; a++) {
      const aid = cid + "a" + a;
      s[A(aid)] = { assignmentId: aid, classId: cid, ...(owner ? { ownerId: owner } : {}), status: statuses[a - 1], ...(a === 5 ? { archivedFromStatus: "published" } : {}), title: "اختبار " + aid, dueAt: dates[a - 1], totalMarks: 10,
        examSnapshot: { questions: [{ id: "q1", text: "R1(config)# ip route 0.0.0.0 0.0.0.0 10.0.0.1", topic: "التوجيه", marks: 6 }, { id: "q2", text: "Console.WriteLine(\"مرحبا\");", topic: "البرمجة", marks: 4 }] } };
      for (let i = 1; i <= 6; i++) {
        if ((i + a) % 4 === 0) continue;
        const uid = cid + "s" + i, pct = 35 + ((i * 17 + a * 11 + String(cid).length * 5) % 65), manual = (i + a) % 5 === 0 ? 2 : 0;
        s[SUB + aid + "/" + uid + ".json"] = { assignmentId: aid, studentId: uid, classId: cid, attempts: [{ attemptNumber: 1, submittedAt: dates[a - 1].replace("T07", "T06"), score: pct / 10, totalMarks: 10, percentage: pct, manualReviewMarks: manual, finalized: manual === 0, questionGrades: [{ questionId: "q1", score: pct >= 60 ? 6 : 2, maxMarks: 6, correct: pct >= 60 }, { questionId: "q2", score: manual ? 0 : 4, maxMarks: 4, correct: !manual, manualReview: !!manual }] }] };
      }
    }
  }
  // the shared student (home c2, teacher-two) submitted c1's work at its canonical path
  s[SUB + "c1a1/c2s1.json"] = { assignmentId: "c1a1", studentId: "c2s1", classId: "c1", attempts: [{ attemptNumber: 1, submittedAt: "2026-02-10T06:00:00.000Z", score: 7, totalMarks: 10, percentage: 70, manualReviewMarks: 0, finalized: true }] };
  // a flat legacy blob (no assignment folder): unparseable, so it is downloaded by every global read, before and after A2
  s[SUB + "legacy-flat.json"] = { assignmentId: "c1a2", studentId: "c1s3", classId: "c1", attempts: [{ attemptNumber: 1, submittedAt: "2026-03-10T06:00:00.000Z", score: 9, totalMarks: 10, percentage: 90, manualReviewMarks: 0, finalized: true }] };
  return s;
}

// INDEPENDENT oracle of the submission names a GLOBAL request must download, from the stored documents (not from the core):
// own (stamped owner = tenant, or no owner while the tenant is not an owner-created account; every class without a tenant) and
// canonical-active (status not archived and active not false) classes → their published, in-range assignments → the blobs under
// those folders, plus every unparseable name (no folder segment).
function oracle(ctx, tenant, fromMs = 0, toMs = 0) {
  const docs = prefix => ctx.names(prefix).map(n => ctx.getJson(n)).filter(Boolean);
  const own = c => !tenant || !c.ownerId || c.ownerId === tenant;
  const scope = new Set(docs(CLS).filter(c => c.classId && own(c) && c.status !== "archived" && c.active !== false).map(c => String(c.classId)));
  const inRange = a => { if (!fromMs && !toMs) return true; const t = Date.parse(a.dueAt); return t >= fromMs && t <= toMs; };
  const ids = new Set(docs(ASG).filter(a => a.status === "published" && scope.has(String(a.classId)) && inRange(a)).map(a => String(a.assignmentId)));
  return ctx.names(SUB).filter(n => { const rest = n.slice(SUB.length), i = rest.indexOf("/"); return i <= 0 || ids.has(rest.slice(0, i)); }).sort();
}
const folderOf = n => { const rest = n.slice(SUB.length), i = rest.indexOf("/"); return i > 0 ? rest.slice(0, i) : null; };
const classOfFolder = f => (f === null ? null : f.replace(/a\d+$/, ""));

const strip = body => JSON.parse(JSON.stringify(body, (k, v) => (k === "generatedAt" ? undefined : v)));
const answer = (container, opts, deps) => computeTeacherAnalytics(container, opts, deps).then(b => ({ status: 200, body: strip(b) }), e => ({ status: e.httpStatus || 500, error: e.message }));
/** One request on a fresh, instrumented client over the same store (production builds a client per request). */
async function measured(ctx, opts, deps) {
  const container = { ...ctx.container };
  const rc = instrumentReadCost(container);
  const out = await answer(container, opts, deps);
  return { out, rc, subs: rc.ops.downloads.filter(n => n.startsWith(SUB)).sort() };
}
const edit = (ctx, name, f) => { const v = ctx.getJson(name); f(v); ctx.setJson(name, v); };

describe("Phase A2 — the global scope downloads only its own scope's submissions", () => {
  it("teacher-one's «all classes» request downloads exactly the oracle set: no other teacher's, archived, draft or archived-assignment folder", async () => {
    const ctx = createMemoryContainer(seed());
    const { out, subs, rc } = await measured(ctx, { tenant: T1 });
    expect(out.status).toBe(200);
    expect(subs).toEqual(oracle(ctx, T1));
    const classes = new Set(subs.map(n => classOfFolder(folderOf(n))));
    expect([...classes].sort()).toEqual([null, "42", "c1", "c3", "cL"].sort((a, b) => String(a).localeCompare(String(b))));
    expect(subs.filter(n => /\/(c2|cB|cZ|cA|cX)a\d\//.test(n))).toEqual([]);
    expect(subs.filter(n => /a[45]\//.test(n.slice(SUB.length)))).toEqual([]);                   // draft, archived assignment
    // 4 classes in scope (c1, c3, 42, cL) × (5 + 4 + 4 submitters of their 3 published assignments) + the shared student + the flat blob
    expect(subs.length).toBe(4 * (5 + 4 + 4) + 1 + 1);
    expect(rc.downloadsOf(SUB)).toBe(subs.length);                                   // no name downloaded twice
    // the pre-A2 pipeline downloaded the submissions of every published assignment on the platform
    const before = await measured(ctx, { tenant: T1 }, PRE_A2);
    expect(before.subs.length).toBeGreaterThan(subs.length * 1.5);
    expect(before.out).toEqual(out);
  });

  it("tenancy bound: neither teacher downloads a submission of the other's classes; outside its scope only unparseable names are read", async () => {
    const ctx = createMemoryContainer(seed());
    const t1Folders = new Set(["c1", "c3", "cA", "cX", "42"]), t2Folders = new Set(["c2", "cB", "cZ"]);
    for (const [tenant, others] of [[T1, t2Folders], [T2, t1Folders]]) {
      const { out, subs } = await measured(ctx, { tenant });
      expect(out.status).toBe(200);
      expect(subs.filter(n => others.has(classOfFolder(folderOf(n))))).toEqual([]);
      const expected = new Set(oracle(ctx, tenant));
      const outside = subs.filter(n => !expected.has(n));
      expect(outside).toEqual([]);
      expect(subs.filter(n => folderOf(n) === null)).toEqual([SUB + "legacy-flat.json"]);   // the bound: unparseable names only
    }
    // the legacy unowned class is visible to both teachers (owner rule D7), so both read its submissions
    const t2 = await measured(ctx, { tenant: T2 });
    expect(t2.subs.some(n => n.startsWith(SUB + "cLa1/"))).toBe(true);
    expect(t2.subs.length).toBe(oracle(ctx, T2).length);
  });

  it("single-tenant mode (no tenant) reads every canonical-active class's work and still no archived class's", async () => {
    const ctx = createMemoryContainer(seed());
    const { out, subs } = await measured(ctx, { tenant: null });
    expect(out.status).toBe(200);
    expect(subs).toEqual(oracle(ctx, null));
    expect(subs.filter(n => /\/(cA|cX|cZ)a\d\//.test(n))).toEqual([]);
    expect(subs.some(n => n.startsWith(SUB + "c2a1/"))).toBe(true);
  });
});

describe("Phase A2 — answers unchanged", () => {
  const SCOPES = {
    global: { tenant: T1 },
    range: { tenant: T1, fromMs: FROM, toMs: TO },
    otherTeacher: { tenant: T2 },
    single: { tenant: null },
    noAssignments: { tenant: T1, assignments: false },
    hiddenComparison: { tenant: T1, shows: id => id !== "classes.comparison" },
    class: { tenant: T1, classId: "c1" },
    archivedClass: { tenant: T1, classId: "cA" },
    student: { tenant: T1, classId: "c1", studentId: "c2s1" },
    foreignClass: { tenant: T1, classId: "c2" }
  };
  it("every scope answers deep-equal to the pre-A2 pipeline and to the full scan, through every kind of change; global reads follow the oracle at each step", async () => {
    const ctx = createMemoryContainer(seed());
    const STEPS = [
      ["cold", () => {}],
      ["class archived", () => edit(ctx, C("c3"), v => { v.status = "archived"; v.active = false; })],
      ["class restored", () => edit(ctx, C("c3"), v => { v.status = "active"; v.active = true; })],
      ["class archived by active:false only", () => edit(ctx, C("c1"), v => { v.active = false; })],
      ["class active again", () => edit(ctx, C("c1"), v => { v.active = true; })],
      ["archived class restored", () => edit(ctx, C("cA"), v => { v.status = "active"; v.active = true; })],
      ["class transferred to the other teacher", () => edit(ctx, C("c1"), v => { v.ownerId = T2; })],
      ["class transferred back", () => edit(ctx, C("c1"), v => { v.ownerId = T1; })],
      ["legacy class assigned to teacher-two", () => edit(ctx, C("cL"), v => { v.ownerId = T2; })],
      ["assignment unpublished", () => edit(ctx, A("c1a1"), v => { v.status = "archived"; })],
      ["draft published", () => edit(ctx, A("c1a4"), v => { v.status = "published"; })],
      ["assignment moved to another teacher's class", () => edit(ctx, A("c3a2"), v => { v.classId = "c2"; })],
      ["other teacher's assignment moved into teacher-one's class", () => edit(ctx, A("cBa1"), v => { v.classId = "c3"; })],
      ["new submission in another teacher's class", () => ctx.setJson(SUB + "c2a2/c2s4.json", { assignmentId: "c2a2", studentId: "c2s4", classId: "c2", attempts: [{ attemptNumber: 1, submittedAt: "2026-03-10T06:00:00.000Z", score: 1, totalMarks: 10, percentage: 10, manualReviewMarks: 0, finalized: true }] })],
      ["own submission regraded", () => edit(ctx, SUB + "c1a2/c1s1.json", v => { v.attempts[0].percentage = 3; })],
      ["shared membership removed", () => edit(ctx, U("c2s1"), v => { delete v.sharedClasses; })],
      ["student moved into teacher-one's class", () => edit(ctx, U("cBs2"), v => { v.classId = "c3"; })],
      ["class deleted", () => ctx.store.delete(C("c3"))]
    ];
    const statuses = new Set();
    for (const [step, apply] of STEPS) {
      apply();
      for (const [label, opts] of Object.entries(SCOPES)) {
        const head = await measured(ctx, opts);
        const pre = await answer({ ...ctx.container }, opts, PRE_A2);
        const full = await answer({ ...ctx.container }, opts, FULL_SCAN);
        expect(head.out, step + " / " + label + " (pre-A2)").toEqual(pre);
        expect(head.out, step + " / " + label + " (full scan)").toEqual(full);
        statuses.add(head.out.status);
        if (!opts.classId && opts.assignments !== false) expect(head.subs, step + " / " + label + " reads").toEqual(oracle(ctx, opts.tenant, opts.fromMs, opts.toMs));
      }
    }
    expect([...statuses].sort()).toEqual([200, 400, 404]);   // refused scopes are covered (foreign class, removed membership)
  });

  it("the shared student and the flat legacy blob still count exactly as before", async () => {
    const ctx = createMemoryContainer(seed());
    const { out } = await measured(ctx, { tenant: T1 });
    const c1a1 = out.body.assignmentTrend.find(a => a.assignmentId === "c1a1");
    const c1a2 = out.body.assignmentTrend.find(a => a.assignmentId === "c1a2");
    const full = await answer({ ...ctx.container }, { tenant: T1 }, FULL_SCAN);
    expect(c1a1).toEqual(full.body.assignmentTrend.find(a => a.assignmentId === "c1a1"));
    expect(c1a2).toEqual(full.body.assignmentTrend.find(a => a.assignmentId === "c1a2"));
    expect(c1a1.students).toBe(5 + 1);                                    // c1's 5 members + the shared c2s1
    expect(out.body.classComparison.map(c => c.classId).sort()).toEqual(["42", "c1", "c3", "cL"]);
  });
});

describe("Phase A2 — assignments created with a request key (#970)", () => {
  it("a keyed assignment (derived id, createRequestDigest) is read and counted exactly like any other, and only by its class's teacher", async () => {
    const s = seed();
    const keyed = (tenant, cid) => {
      const id = assignmentIdFor("wizard-key-0001", tenant, cid);
      expect(id.keyed).toBe(true);
      const aid = id.value;
      s[A(aid)] = { assignmentId: aid, classId: cid, ownerId: tenant, status: "published", title: "واجب بمفتاح " + cid, dueAt: "2026-03-15T07:00:00.000Z", totalMarks: 10, createRequestDigest: createRequestDigest({ classId: cid, title: "واجب بمفتاح " + cid }), examSnapshot: { questions: [{ id: "q1", text: "R1# show ip interface brief", topic: "التوجيه", marks: 10 }] } };
      for (const i of [1, 2, 4]) s[SUB + aid + "/" + cid + "s" + i + ".json"] = { assignmentId: aid, studentId: cid + "s" + i, classId: cid, attempts: [{ attemptNumber: 1, submittedAt: "2026-03-15T06:00:00.000Z", score: 6 + i / 2, totalMarks: 10, percentage: 60 + i * 5, manualReviewMarks: 0, finalized: true }] };
      return aid;
    };
    const mine = keyed(T1, "c1"), theirs = keyed(T2, "c2");
    expect(mine).not.toBe(theirs);
    const ctx = createMemoryContainer(s);
    const { out, subs } = await measured(ctx, { tenant: T1 });
    expect(subs).toEqual(oracle(ctx, T1));
    expect(subs.filter(n => n.startsWith(SUB + mine + "/"))).toHaveLength(3);
    expect(subs.filter(n => n.startsWith(SUB + theirs + "/"))).toEqual([]);
    expect(out.body.assignmentTrend.find(a => a.assignmentId === mine)).toMatchObject({ submitted: 3, classId: "c1" });
    expect(out).toEqual(await answer({ ...ctx.container }, { tenant: T1 }, FULL_SCAN));
    expect(out).toEqual(await answer({ ...ctx.container }, { tenant: T1 }, PRE_A2));
  });
});

describe("Phase A2 — documented boundary (hand-edited data only)", () => {
  it("a blob under ANOTHER teacher's (or an archived class's) folder whose document claims one of this teacher's assignments is no longer read: the answer equals the full scan of the store without that blob", async () => {
    // No writer of the platform produces this: every submission is stored at platform/submissions/{its assignmentId}/{studentId}.json.
    // The R28 rule already stated the blob NAME is a prefilter (test H2 there); A2 applies it to the narrower candidate set.
    for (const misplaced of [SUB + "c2a1/hand-edited.json", SUB + "cAa1/hand-edited.json"]) {
      const s = seed();
      s[misplaced] = { assignmentId: "c1a2", studentId: "c1s2", classId: "c1", attempts: [{ attemptNumber: 1, submittedAt: "2026-03-10T06:00:00.000Z", score: 0, totalMarks: 10, percentage: 0, manualReviewMarks: 0, finalized: true }] };
      const ctx = createMemoryContainer(s);
      const { out, subs } = await measured(ctx, { tenant: T1 });
      expect(subs).not.toContain(misplaced);
      const without = { ...s }; delete without[misplaced];
      expect(out).toEqual(await answer(createMemoryContainer(without).container, { tenant: T1 }, FULL_SCAN));
      // what the boundary changes: the pre-A2 pipeline read that misplaced blob and counted it as c1s2's submission of c1a2
      const pre = await answer({ ...ctx.container }, { tenant: T1 }, PRE_A2);
      expect(pre.body.assignmentTrend.find(a => a.assignmentId === "c1a2")).not.toEqual(out.body.assignmentTrend.find(a => a.assignmentId === "c1a2"));
    }
  });
});

describe("Phase A2 — failures and isolation of other scopes", () => {
  it("a storage failure on another teacher's or an archived class's submission no longer fails the request (it is never read); an in-scope failure still rejects", async () => {
    const failing = (ctx, name) => { const container = { ...ctx.container }; const og = container.getBlobClient; container.getBlobClient = n => { const c = og(n); if (n === name) c.download = async () => { throw Object.assign(new Error("storage failure " + n), { statusCode: 500 }); }; return c; }; return container; };
    const ctx = createMemoryContainer(seed());
    const clean = await answer({ ...ctx.container }, { tenant: T1 });
    for (const name of [SUB + "c2a1/c2s1.json", SUB + "cAa1/cAs1.json"]) {
      expect(await answer(failing(ctx, name), { tenant: T1 }), name).toEqual(clean);
      expect((await answer(failing(ctx, name), { tenant: T1 }, PRE_A2)).status, name + " pre-A2").toBe(500);   // before: the request failed
    }
    expect((await answer(failing(ctx, SUB + "c1a1/c1s1.json"), { tenant: T1 })).status).toBe(500);
    expect((await answer(failing(ctx, SUB + "legacy-flat.json"), { tenant: T1 })).status).toBe(500);
  });
  it("a class listing failure rejects the global request before any submission is downloaded", async () => {
    const ctx = createMemoryContainer(seed());
    const container = { ...ctx.container }; const rc = instrumentReadCost(container);
    const ol = container.listBlobsFlat;
    container.listBlobsFlat = o => { if (o.prefix === CLS) throw Object.assign(new Error("list failure"), { statusCode: 503 }); return ol(o); };
    expect((await answer(container, { tenant: T1 })).status).toBe(500);
    expect(rc.downloadsOf(SUB)).toBe(0);
  });
});

describe("Phase A2 — reads per request and no state between requests", () => {
  it("one listing of each prefix (classes read once), no write, downloads within the read concurrency", async () => {
    const ctx = createMemoryContainer(seed());
    const { rc } = await measured(ctx, { tenant: T1 });
    expect(rc.ops.lists.slice().sort()).toEqual([ASG, CLS, SUB, USR]);
    expect(rc.ops.uploads).toEqual([]);
    expect(rc.ops.deletes).toEqual([]);
  });
  it("each request decides its own scope: alternating teachers and a class transfer between requests never reuse a previous scope", async () => {
    const ctx = createMemoryContainer(seed());
    for (let round = 0; round < 3; round++) {
      for (const tenant of [T1, T2, null]) {
        const { subs } = await measured(ctx, { tenant });
        expect(subs, round + " " + tenant).toEqual(oracle(ctx, tenant));
      }
      edit(ctx, C("c3"), v => { v.ownerId = v.ownerId === T1 ? T2 : T1; });
    }
  });
  it("ten concurrent mixed requests answer exactly as the same requests one by one", async () => {
    const ctx = createMemoryContainer(seed());
    const reqs = [{ tenant: T1 }, { tenant: T2 }, { tenant: null }, { tenant: T1, fromMs: FROM, toMs: TO }, { tenant: T1, classId: "c1" }, { tenant: T2 }, { tenant: T1 }, { tenant: T1, assignments: false }, { tenant: T2, classId: "c2" }, { tenant: T1 }];
    const sequential = [];
    for (const r of reqs) sequential.push(await answer({ ...ctx.container }, r));
    const concurrent = await Promise.all(reqs.map(r => answer({ ...ctx.container }, r)));
    expect(concurrent).toEqual(sequential);
  });
  it("the HTTP route (teacher session) downloads only the teacher's own scope", async () => {
    const ctx = createMemoryContainer(seed());
    const container = { ...ctx.container }; const rc = instrumentReadCost(container);
    const res = await analyticsHandler({ method: "GET", url: "https://x/api/teacher-analytics" }, { requireBuilderAuth: () => ({ ok: true, user: { am: "multi-user", sub: T1 } }), container });
    expect(res.status).toBe(200);
    expect(rc.ops.downloads.filter(n => n.startsWith(SUB)).sort()).toEqual(oracle(ctx, T1));
    const ref = strip(await computeTeacherAnalytics({ ...ctx.container }, { tenant: T1 }, FULL_SCAN));
    const { ok, widgets, ...body } = strip(res.jsonBody);
    expect(ok).toBe(true); expect(Array.isArray(widgets)).toBe(true);
    expect(body).toEqual(ref);
  });
});
