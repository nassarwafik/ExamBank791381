// Phase H4-3 (docs/enterprise-h4-3-save-single-read.md, scorecard PF-08) — a student's draft save downloads the assignment document
// ONCE. Before H4-3 the save downloaded it twice: the request's own read (membership, window, attempt) and the Roadmap #7 race guard
// inside the compare-and-set write ("still published"). The guard now asks storage for the assignment's CURRENT ETag (a properties
// read, no body) at the same instant, and downloads the document again only when that ETag is not the one of the request's read.
//
// REAL handler (student-submission.js) over the REAL in-memory container, counted by tests/helpers/read-cost.js. Stubbed only: the
// student token. Synthetic data only.
//
//   1. the count guard: one assignment download per save (lock-free and locked paths), its bytes exactly the document once;
//   2. the race guard still refuses: unpublished, archived or deleted between the request's read and the write, also on a retry and
//      on the locked path (no orphan submission after a purge); an edit that keeps it published still saves;
//   3. every refusal of the save is unchanged (not published, archived class, not a member, outside the window, stale revision, stale
//      attempt, closed or expired attempt) and writes nothing;
//   4. byte-identical responses: the same script answered by the ETag path and by the former path (no ETag known: the document is
//      downloaded again, exactly as before H4-3) gives the same bytes and the same stored documents.
import { describe, it, expect, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { handler } = require("../src/functions/student-submission.js");
const { downloadJsonOrNull } = require("../src/lib/platform-storage.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");
const { instrumentReadCost } = require("./helpers/read-cost.js");

const UP = "platform/users/", CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/", LP = "platform/locks/";
const NOW = "2026-12-01T08:00:00.000Z", DUE = "2099-06-30T20:00:00.000Z";
const AID = "exam-h43", OTHER = "exam-h43-other", SID = "ca-s0";
const ANAME = AP + AID + ".json", SNAME = SP + AID + "/" + SID + ".json";

const QUESTIONS = [0, 1, 2, 3].map(i => ({ examQuestionId: "mc" + i, presentationType: "multipleChoice", text: "اختر " + i, marks: 2, options: [{ text: "أ" }, { text: "ب" }, { text: "ج" }, { text: "د" }], answer: { correctOptionIndex: i, text: "x" } }));
const SNAPSHOT = { examId: "exam-h43", title: "امتحان", sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: QUESTIONS }] };
const answers = k => Object.fromEntries(QUESTIONS.slice(0, k).map((q, i) => [q.examQuestionId, { kind: "choice", index: (i + k) % 4 }]));

const assignmentDoc = (over = {}) => ({ schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: AID, classId: "ca", ownerId: "teacher-a", status: "published", title: "امتحان", createdAt: NOW, publishedAt: NOW, openAt: "", dueAt: DUE, durationMinutes: 60, maxAttempts: 1, totalMarks: 8, questionCount: 4, examSnapshot: SNAPSHOT, ...over });

function world({ assignment = {}, classStatus = "active", submission = null } = {}) {
  const seed = {
    [CP + "ca.json"]: { classId: "ca", name: "صف", status: classStatus, active: classStatus !== "archived", ownerId: "teacher-a" },
    [CP + "cb.json"]: { classId: "cb", name: "صف آخر", status: "active", active: true, ownerId: "teacher-b" },
    [UP + SID + ".json"]: { userId: SID, role: "student", active: true, archived: false, classId: "ca", ownerId: "teacher-a", authVersion: 1, displayName: "طالب", code: "S0" },
    [ANAME]: assignmentDoc(assignment),
    [AP + OTHER + ".json"]: assignmentDoc({ assignmentId: OTHER, classId: "cb", ownerId: "teacher-b" })
  };
  if (submission) seed[SNAME] = submission;
  const ctx = createMemoryContainer(seed);
  return { ctx, rc: instrumentReadCost(ctx.container) };
}

// legacy: the former path, forced by injecting the storage reader without an ETag (as every test seam that injects it does).
const deps = (w, legacy = false) => ({ requireStudentAuth: () => ({ ok: true, user: { sub: SID, sv: 1 } }), container: w.ctx.container, ...(legacy ? { downloadJsonOrNull: (c, n) => downloadJsonOrNull(c, n) } : {}) });
const post = (w, body, { id = AID, legacy = false } = {}) => handler({ method: "POST", params: { assignmentId: id }, json: async () => body }, deps(w, legacy));
async function start(w, opts) {
  const r = await post(w, { action: "startAttempt" }, opts);
  expect(r.status).toBe(200);
  const a = r.jsonBody.state.activeAttempt;
  return { id: { expectedAttemptNumber: a.attemptNumber, expectedStartedAt: a.startedAt }, rev: r.jsonBody.state.draftRevision };
}
const save = (w, st, k, opts, extra = {}) => post(w, { action: "saveDraft", answers: answers(k), expectedDraftRevision: st.rev, ...st.id, ...extra }, opts);

// Bytes of every downloaded body, by blob name (the counter only counts round trips).
function countBytes(container) {
  const bytes = new Map(), get = container.getBlobClient.bind(container);
  container.getBlobClient = name => {
    const client = get(name), download = client.download.bind(client);
    client.download = async (...args) => { const r = await download(...args); bytes.set(name, (bytes.get(name) || 0) + r.readableStreamBody.reduce((n, b) => n + b.length, 0)); return r; };
    return client;
  };
  return { of: name => bytes.get(name) || 0, reset: () => bytes.clear() };
}

// Runs `fn` once, right after the request's read of the submission (`s`): that read follows the request's read of the assignment and
// precedes the compare-and-set mutation (and the lock), so `fn` lands exactly between the request's read and the race guard.
function afterFirstSubmissionRead(container, fn) {
  let fired = false; const get = container.getBlobClient.bind(container);
  container.getBlobClient = name => {
    const client = get(name), download = client.download.bind(client);
    if (name === SNAME) client.download = async (...args) => { try { return await download(...args); } catch (e) { throw e; } finally { if (!fired) { fired = true; fn(); } } };
    return client;
  };
}

const etagOf = (w, name) => (w.ctx.store.get(name) || {}).etag || null;

afterEach(() => { vi.useRealTimers(); });

describe("H4-3 — the count guard: a draft save downloads the assignment once", () => {
  it("a save on a live attempt (lock-free): one assignment download, one properties read, the rest unchanged", async () => {
    const w = world(); const st = await start(w);
    const bytes = countBytes(w.ctx.container);
    w.rc.reset(); bytes.reset();
    const r = await save(w, st, 2);
    expect(r.status).toBe(200);
    expect(w.rc.downloadsExact(ANAME), "one assignment download per save").toBe(1);
    expect(w.rc.downloadsOf(AP)).toBe(1);
    expect(w.rc.propertiesOf(AP), "the race guard reads the ETag, not the document").toBe(1);
    expect(w.rc.snapshot().properties, "no other properties read").toBe(1);
    expect(w.rc.downloadsOf(SP)).toBe(2);
    expect(w.rc.downloadsOf(CP)).toBe(1);
    expect(w.rc.downloadsOf(UP)).toBe(1);
    expect(w.rc.snapshot().downloads).toBe(5);
    expect(w.rc.uploadsOf(SP)).toBe(1);
    expect(w.rc.snapshot().uploads).toBe(1);
    expect(w.rc.snapshot().lists).toBe(0);
    // bytes: the assignment document exactly once
    expect(bytes.of(ANAME)).toBe(w.ctx.store.get(ANAME).content.length);
  });

  it("three saves in a row: one assignment download each", async () => {
    const w = world(); let st = await start(w);
    for (const k of [1, 2, 3]) {
      w.rc.reset();
      const r = await save(w, st, k);
      expect(r.status, "save " + k).toBe(200);
      st = { ...st, rev: r.jsonBody.draftRevision };
      expect(w.rc.downloadsExact(ANAME), "save " + k).toBe(1);
      expect(w.rc.propertiesOf(AP), "save " + k).toBe(1);
    }
  });

  it("a save under the assignment lock (legacy untimed, first write creates the submission): one assignment download", async () => {
    const w = world({ assignment: { attemptModelVersion: 0, schemaVersion: 1, durationMinutes: 0, maxAttempts: 3 } });
    w.rc.reset();
    const r = await post(w, { action: "saveDraft", answers: answers(2) });
    expect(r.status).toBe(200);
    expect(w.rc.uploadsOf(LP), "the assignment lock was taken").toBe(1);
    expect(w.rc.downloadsExact(ANAME)).toBe(1);
    expect(w.rc.propertiesOf(AP)).toBe(1);
    expect(w.ctx.getJson(SNAME).draftRevision).toBe(1);
  });
});

describe("H4-3 — the race guard still refuses what changed between the request's read and the write", () => {
  it("unpublished in between: 403, nothing written; the changed ETag makes it download the document again", async () => {
    const w = world(); const st = await start(w);
    const before = etagOf(w, SNAME);
    afterFirstSubmissionRead(w.ctx.container, () => w.ctx.setJson(ANAME, assignmentDoc({ status: "draft" })));
    w.rc.reset();
    const r = await save(w, st, 2);
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب غير متاح حاليًا." } });
    expect(etagOf(w, SNAME), "the submission is untouched").toBe(before);
    expect(w.rc.uploadsOf(SP)).toBe(0);
    expect(w.rc.downloadsExact(ANAME), "request read + the guard's fresh download").toBe(2);
  });

  it("archived in between: 403, nothing written", async () => {
    const w = world(); const st = await start(w);
    const before = etagOf(w, SNAME);
    afterFirstSubmissionRead(w.ctx.container, () => w.ctx.setJson(ANAME, assignmentDoc({ status: "archived", archivedFromStatus: "published" })));
    const r = await save(w, st, 2);
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب غير متاح حاليًا." } });
    expect(etagOf(w, SNAME)).toBe(before);
  });

  it("deleted in between: 403 from the properties read alone, nothing written", async () => {
    const w = world(); const st = await start(w);
    const before = etagOf(w, SNAME);
    afterFirstSubmissionRead(w.ctx.container, () => w.ctx.store.delete(ANAME));
    w.rc.reset();
    const r = await save(w, st, 2);
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب غير متاح حاليًا." } });
    expect(etagOf(w, SNAME)).toBe(before);
    expect(w.rc.propertiesOf(AP)).toBe(1);
    expect(w.rc.downloadsExact(ANAME), "only the request's read").toBe(1);
  });

  it("deleted and re-created with the same bytes in between: a new ETag, so the document is read again (published: saved)", async () => {
    const w = world(); const st = await start(w);
    afterFirstSubmissionRead(w.ctx.container, () => { const doc = w.ctx.getJson(ANAME); w.ctx.store.delete(ANAME); w.ctx.setJson(ANAME, doc); });
    w.rc.reset();
    const r = await save(w, st, 2);
    expect(r.status).toBe(200);
    expect(w.rc.downloadsExact(ANAME)).toBe(2);
  });

  it("edited but still published in between: saved, as before (the guard decides on the fresh document)", async () => {
    const w = world(); const st = await start(w);
    afterFirstSubmissionRead(w.ctx.container, () => w.ctx.setJson(ANAME, assignmentDoc({ title: "عنوان جديد" })));
    w.rc.reset();
    const r = await save(w, st, 2);
    expect(r.status).toBe(200);
    expect(w.ctx.getJson(SNAME).draftAnswers).toEqual(answers(2));
    expect(w.rc.downloadsExact(ANAME)).toBe(2);
  });

  it("unpublished while the write is retried (a concurrent writer moved the submission): the retry checks again and refuses", async () => {
    const seen = { fired: false };
    const seed = world(); const st = await start(seed);
    // the same world, rebuilt with a hook that fires right before the save's compare-and-set write, once
    const snapshot = Object.fromEntries(Array.from(seed.ctx.store.keys()).map(n => [n, seed.ctx.getJson(n)]));
    const ctx = createMemoryContainer(snapshot, { beforeConditionalUpload: (name, api) => { if (name === SNAME && !seen.fired) { seen.fired = true; api.setJson(ANAME, assignmentDoc({ status: "draft" })); api.setJson(SNAME, api.getJson(SNAME)); } } });
    const w = { ctx, rc: instrumentReadCost(ctx.container) };
    const before = ctx.getJson(SNAME);
    const r = await save(w, st, 2);
    expect(seen.fired).toBe(true);
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب غير متاح حاليًا." } });
    expect(ctx.getJson(SNAME)).toEqual(before);
    expect(w.rc.propertiesOf(AP), "one ETag check per mutation attempt").toBe(2);
  });

  it("locked path: a purge between the request's read and the lock leaves no orphan submission (403)", async () => {
    const w = world({ assignment: { attemptModelVersion: 0, schemaVersion: 1, durationMinutes: 0, maxAttempts: 3 } });
    afterFirstSubmissionRead(w.ctx.container, () => w.ctx.store.delete(ANAME));
    const r = await post(w, { action: "saveDraft", answers: answers(2) });
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب غير متاح حاليًا." } });
    expect(w.ctx.has(SNAME), "no submission created for a purged assignment").toBe(false);
  });

  it("locked path: archived between the request's read and the lock: 403, no submission created", async () => {
    const w = world({ assignment: { attemptModelVersion: 0, schemaVersion: 1, durationMinutes: 0, maxAttempts: 3 } });
    afterFirstSubmissionRead(w.ctx.container, () => w.ctx.setJson(ANAME, assignmentDoc({ attemptModelVersion: 0, schemaVersion: 1, durationMinutes: 0, maxAttempts: 3, status: "archived" })));
    const r = await post(w, { action: "saveDraft", answers: answers(2) });
    expect(r.status).toBe(403);
    expect(w.ctx.has(SNAME)).toBe(false);
  });

  it("a storage error on the properties read fails closed: the request's generic error, nothing written", async () => {
    const w = world(); const st = await start(w);
    const before = etagOf(w, SNAME), get = w.ctx.container.getBlobClient.bind(w.ctx.container);
    w.ctx.container.getBlobClient = name => { const client = get(name); if (name === ANAME) client.getProperties = async () => { const e = new Error("ServerBusy"); e.statusCode = 503; throw e; }; return client; };
    const r = await save(w, st, 2);
    expect(r).toEqual({ status: 500, jsonBody: { ok: false, error: "تعذر تنفيذ عملية التسليم حاليًا." } });
    expect(etagOf(w, SNAME)).toBe(before);
  });
});

// Each refusal: the response of the ETag path, the response of the former path, and nothing written.
async function refusal(setup) {
  const out = [];
  for (const legacy of [false, true]) {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW));
    const w = world(setup.world || {});
    const st = setup.prepare ? await setup.prepare(w, { legacy }) : null;
    if (setup.later) vi.setSystemTime(new Date(setup.later));
    const before = JSON.stringify(Array.from(w.ctx.store.entries()).map(([n, e]) => [n, e.etag]));
    const r = await setup.act(w, st, { legacy });
    expect(JSON.stringify(Array.from(w.ctx.store.entries()).map(([n, e]) => [n, e.etag])), "nothing written").toBe(before);
    out.push(r);
    vi.useRealTimers();
  }
  expect(JSON.stringify(out[0]), "the same bytes as the former path").toBe(JSON.stringify(out[1]));
  return out[0];
}

describe("H4-3 — every refusal of the save is unchanged and writes nothing", () => {
  it("not published (a draft assignment): 403", async () => {
    const r = await refusal({ world: { assignment: { status: "draft" } }, act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, o) });
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب غير متاح حاليًا." } });
  });
  it("archived assignment: 403", async () => {
    const r = await refusal({ world: { assignment: { status: "archived" } }, act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, o) });
    expect(r.status).toBe(403);
  });
  it("archived class: 403", async () => {
    const r = await refusal({ world: { classStatus: "archived" }, act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, o) });
    expect(r).toEqual({ status: 403, jsonBody: { ok: false, error: "هذا الصف مؤرشف وانتهت السنة الدراسية." } });
  });
  it("not a member (another class's assignment): 404", async () => {
    const r = await refusal({ act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, { ...o, id: OTHER }) });
    expect(r).toEqual({ status: 404, jsonBody: { ok: false, error: "الواجب غير متاح." } });
  });
  it("missing assignment: 404", async () => {
    const r = await refusal({ act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, { ...o, id: "no-such-exam" }) });
    expect(r.status).toBe(404);
  });
  it("outside the window: not open yet (403) and past the due date (409)", async () => {
    const early = await refusal({ world: { assignment: { openAt: "2099-01-01T00:00:00.000Z" } }, act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, o) });
    expect(early).toEqual({ status: 403, jsonBody: { ok: false, error: "الواجب لم يُفتح بعد." } });
    const late = await refusal({ world: { assignment: { dueAt: "2026-12-01T09:00:00.000Z" } }, prepare: (w, o) => start(w, o), later: "2026-12-01T09:30:00.000Z", act: (w, st, o) => save(w, st, 1, o) });
    expect(late).toEqual({ status: 409, jsonBody: { ok: false, error: "انتهى موعد التسليم." } });
  });
  it("no attempt started (closed): 409", async () => {
    const r = await refusal({ act: (w, _s, o) => post(w, { action: "saveDraft", answers: answers(1) }, o) });
    expect(r).toEqual({ status: 409, jsonBody: { ok: false, error: "ابدأ المحاولة أولاً." } });
  });
  it("the timed attempt expired: 409", async () => {
    const r = await refusal({ prepare: (w, o) => start(w, o), later: "2026-12-01T09:30:00.000Z", act: (w, st, o) => save(w, st, 1, o) });
    expect(r).toEqual({ status: 409, jsonBody: { ok: false, error: "انتهى وقت المحاولة." } });
  });
  it("the attempt was submitted (closed): 409", async () => {
    const r = await refusal({ prepare: async (w, o) => { const st = await start(w, o); const s = await post(w, { action: "submit", answers: answers(4), submitKey: "k1", ...st.id }, o); expect(s.status).toBe(200); return st; }, act: (w, st, o) => post(w, { action: "saveDraft", answers: answers(1), ...st.id }, o) });
    expect(r.status).toBe(409);
  });
  it("a stale draft revision (another device saved): 409 DRAFT_STALE", async () => {
    const r = await refusal({ prepare: async (w, o) => { const st = await start(w, o); const s1 = await save(w, st, 1, o); expect(s1.status).toBe(200); return st; }, act: (w, st, o) => save(w, st, 2, o) });
    expect(r.status).toBe(409);
    expect(r.jsonBody.code).toBe("DRAFT_STALE");
  });
  it("a stale attempt identity (another attempt): 409", async () => {
    const r = await refusal({ prepare: (w, o) => start(w, o), act: (w, st, o) => save(w, { ...st, id: { ...st.id, expectedStartedAt: "2026-11-30T08:00:00.000Z" } }, 1, o) });
    expect(r).toEqual({ status: 409, jsonBody: { ok: false, error: "تم بدء محاولة جديدة لهذا الواجب. حدّث الصفحة." } });
  });
});

describe("H4-3 — byte-identical responses: the ETag path answers exactly as the former path", () => {
  async function script(legacy) {
    vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(NOW));
    const w = world(), out = [], tick = () => vi.setSystemTime(new Date(Date.now() + 1000));
    let st = await start(w, { legacy });
    for (const k of [1, 2, 3]) { tick(); const r = await save(w, st, k, { legacy }); out.push(r); st = { ...st, rev: r.jsonBody.draftRevision }; }
    tick(); out.push(await save(w, { ...st, rev: st.rev - 1 }, 4, { legacy }));                  // stale revision
    tick(); out.push(await save(w, st, 4, { legacy }, { renderFailures: [], toolUsage: {} }));   // optional fields
    tick(); out.push(await post(w, { action: "submit", answers: answers(4), submitKey: "k1", expectedDraftRevision: st.rev + 1, ...st.id }, { legacy }));
    tick(); out.push(await save(w, st, 1, { legacy }));                                         // after submit
    const stored = Array.from(w.ctx.store.keys()).filter(n => !n.startsWith(LP)).sort().map(n => [n, w.ctx.getJson(n)]);
    vi.useRealTimers();
    return { out, stored };
  }
  it("a whole session (start, saves, a stale save, submit, a save after submit): same bytes, same stored documents", async () => {
    const fast = await script(false), former = await script(true);
    expect(fast.out.map(r => r.status)).toEqual([200, 200, 200, 409, 200, 200, 409]);
    expect(JSON.stringify(fast.out)).toBe(JSON.stringify(former.out));
    expect(JSON.stringify(fast.stored)).toBe(JSON.stringify(former.stored));
  });
});
