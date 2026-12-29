// Phase D — STORAGE-COUNT BASELINE of the student exam path (open, start, read the draft, save, submit) for 1 and 10 students of one
// class writing AT THE SAME TIME, with and without other teachers' data in storage.
//
// REAL handlers (student-assignment.js, student-submission.js, with the real grading, assignment lock and medal sync) over the REAL
// in-memory container, counted by tests/helpers/read-cost.js. Stubbed only: the student token (requireStudentAuth). Every phase runs
// all students concurrently (Promise.all), so the counts below are also the proof that one student's cost does not depend on how
// many classmates write beside them, nor on how much other teachers store: no step of this path LISTS a prefix.
//
// It is a BASELINE (counts, never timings): it pins today's cost on purpose. A phase that changes the cost of this path replaces the
// expectations below together with that change and its proof. The method, the timings and the lock-contention model are in
// docs/performance-scalability-baseline-d.md.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { handler: submission } = require("../src/functions/student-submission.js");
const { handler: assignment } = require("../src/functions/student-assignment.js");
const { normalizeDraftAnswers } = require("../src/lib/draft-answers.js");
const { createMemoryContainer } = require("./fixtures/memory-container.js");
const { instrumentReadCost } = require("./helpers/read-cost.js");

const UP = "platform/users/", CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/", FP = "platform/feed/", LP = "platform/locks/";
const NOW = "2026-12-01T08:00:00.000Z", DUE = "2099-06-30T20:00:00.000Z";
const EXAM = "exam-d";

// 4 multiple choice (choice), 2 short answer (text), 2 table fill (table).
const QUESTIONS = [
  ...[0, 1, 2, 3].map(i => ({ examQuestionId: "mc" + i, presentationType: "multipleChoice", text: "اختر " + i, marks: 2, options: [{ text: "أ" }, { text: "ب" }, { text: "ج" }, { text: "د" }], answer: { correctOptionIndex: i, text: "x" } })),
  ...[0, 1].map(i => ({ examQuestionId: "sa" + i, presentationType: "shortAnswer", text: "اكتب " + i, marks: 4, answer: { text: "ok" + i, values: ["ok" + i] } })),
  ...[0, 1].map(i => ({ examQuestionId: "tb" + i, presentationType: "tableFill", text: "| الصف | القيمة |\n|---|---|\n| R1 | |", marks: 4, fields: [{ id: "c1", label: "c1", correct: "A" + i }], answer: { text: "R1=A" + i, values: ["A" + i] } }))
];
const SNAPSHOT = { examId: "exam-d", title: "امتحان", sections: [{ id: "s1", title: "القسم", gradingPolicy: "all", questions: QUESTIONS }] };

// Save k (1..3) answers 3, 6, then all 8 questions. Even students submit every answer right (auto-graded and finalized: the medal path
// runs); odd students submit free text (held for the teacher: not finalized).
function answers(s, k) {
  const right = k === 4 && s % 2 === 0, n = k === 1 ? 3 : k === 2 ? 6 : 8, out = {};
  for (const q of QUESTIONS.slice(0, n)) {
    const i = Number(q.examQuestionId.slice(2));
    if (q.presentationType === "multipleChoice") out[q.examQuestionId] = { kind: "choice", index: right ? i : (s + i + 1) % 4 };
    else if (q.presentationType === "shortAnswer") out[q.examQuestionId] = { kind: "text", value: right ? "ok" + i : "إجابة " + s + " نسخة " + k };
    else out[q.examQuestionId] = { kind: "table", values: [right ? "A" + i : "Z" + s] };
  }
  return out;
}

function school(students, others) {
  const seed = {};
  const teacher = (owner, classId, n, exam) => {
    seed[CP + classId + ".json"] = { classId, name: "صف " + classId, status: "active", active: true, ownerId: owner };
    for (let s = 0; s < n; s++) seed[UP + classId + "-s" + s + ".json"] = { userId: classId + "-s" + s, role: "student", active: true, archived: false, classId, ownerId: owner, authVersion: 1, displayName: "طالب " + s, code: "S" + classId + s };
    const aid = exam ? EXAM : classId + "-a";
    seed[AP + aid + ".json"] = { schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: aid, classId, ownerId: owner, status: "published", title: "امتحان", createdAt: NOW, publishedAt: NOW, openAt: "", dueAt: DUE, durationMinutes: 60, maxAttempts: 1, totalMarks: 24, questionCount: 8, examSnapshot: SNAPSHOT };
    if (!exam) for (let s = 0; s < n; s++) seed[SP + aid + "/" + classId + "-s" + s + ".json"] = { assignmentId: aid, studentId: classId + "-s" + s, attempts: [{ attemptNumber: 1, submittedAt: NOW, score: 10, totalMarks: 24, percentage: 42, finalized: true, answers: answers(s, 3) }] };
  };
  teacher("teacher-a", "ca", students, true);
  for (let t = 0; t < others; t++) teacher("teacher-o" + t, "co" + t, 10, false);
  return createMemoryContainer(seed);
}

const deps = (ctx, sid) => ({ requireStudentAuth: () => ({ ok: true, user: { sub: sid, sv: 1 } }), container: ctx.container });
const post = (ctx, sid, body) => submission({ method: "POST", params: { assignmentId: EXAM }, json: async () => body }, deps(ctx, sid));
const getState = (ctx, sid) => submission({ method: "GET", params: { assignmentId: EXAM } }, deps(ctx, sid));
const getExam = (ctx, sid) => assignment({ method: "GET", params: { assignmentId: EXAM }, headers: { get: () => "" } }, deps(ctx, sid));

// One request of each step, by prefix (lists / downloads / properties reads / uploads). A 404 download (no submission yet) is still a
// round trip. Phase H4-3 (docs/enterprise-h4-3-save-single-read.md) changed the save: its race guard reads the assignment's ETag (a
// properties read, no body) instead of downloading the document again — assignments 2 → 1 download, plus 1 properties read.
const COST = {
  open:      { lists: 0, downloads: { users: 1, classes: 1, assignments: 1, submissions: 1, feed: 0 }, properties: { assignments: 0 }, uploads: { submissions: 0, locks: 0, feed: 0 } },
  start:     { lists: 0, downloads: { users: 1, classes: 3, assignments: 2, submissions: 2, feed: 0 }, properties: { assignments: 0 }, uploads: { submissions: 1, locks: 1, feed: 0 } },
  save:      { lists: 0, downloads: { users: 1, classes: 1, assignments: 1, submissions: 2, feed: 0 }, properties: { assignments: 1 }, uploads: { submissions: 1, locks: 0, feed: 0 } },
  submitFinal:  { lists: 0, downloads: { users: 1, classes: 1, assignments: 2, submissions: 3, feed: 1 }, properties: { assignments: 0 }, uploads: { submissions: 1, locks: 0, feed: 1 } },
  submitReview: { lists: 0, downloads: { users: 1, classes: 1, assignments: 2, submissions: 2, feed: 0 }, properties: { assignments: 0 }, uploads: { submissions: 1, locks: 0, feed: 0 } }
};
const sum = (parts) => {
  const out = { lists: 0, downloads: { users: 0, classes: 0, assignments: 0, submissions: 0, feed: 0 }, properties: { assignments: 0 }, uploads: { submissions: 0, locks: 0, feed: 0 } };
  for (const [cost, times] of parts) { out.lists += cost.lists * times; for (const k in out.downloads) out.downloads[k] += cost.downloads[k] * times; for (const k in out.properties) out.properties[k] += cost.properties[k] * times; for (const k in out.uploads) out.uploads[k] += cost.uploads[k] * times; }
  // every write of the step is one of the three prefixes above (no write anywhere else), and nothing is deleted
  out.uploadsTotal = Object.values(out.uploads).reduce((x, y) => x + y, 0);
  out.deletes = 0;
  return out;
};
const measured = rc => ({
  lists: rc.snapshot().lists,
  downloads: { users: rc.downloadsOf(UP), classes: rc.downloadsOf(CP), assignments: rc.downloadsOf(AP), submissions: rc.downloadsOf(SP), feed: rc.downloadsOf(FP) },
  properties: { assignments: rc.propertiesOf(AP) },
  uploads: { submissions: rc.uploadsOf(SP), locks: rc.uploadsOf(LP), feed: rc.uploadsOf(FP) },
  uploadsTotal: rc.snapshot().uploads,
  deletes: rc.snapshot().deletes
});

async function classRun(students, others) {
  const ctx = school(students, others), rc = instrumentReadCost(ctx.container);
  const ids = Array.from({ length: students }, (_, s) => "ca-s" + s), st = ids.map(() => ({}));
  const all = fn => Promise.all(ids.map((sid, s) => fn(sid, s)));
  const phase = async (fn) => { rc.reset(); await all(fn); const m = measured(rc); expect(rc.snapshot().downloads, "only the prefixes above are read").toBe(Object.values(m.downloads).reduce((a, b) => a + b, 0)); expect(rc.snapshot().properties, "no properties read outside the assignments").toBe(m.properties.assignments); return m; };
  const finals = Math.ceil(students / 2), reviews = students - finals;

  expect(await phase(async sid => { expect((await getExam(ctx, sid)).status).toBe(200); }), "open: exam before start").toEqual(sum([[COST.open, students]]));
  expect(await phase(async sid => { expect((await getState(ctx, sid)).status).toBe(200); }), "open: state").toEqual(sum([[COST.open, students]]));
  expect(await phase(async (sid, s) => {
    const r = await post(ctx, sid, { action: "startAttempt" });
    expect(r.status).toBe(200);
    const a = r.jsonBody.state.activeAttempt;
    st[s].id = { expectedAttemptNumber: a.attemptNumber, expectedStartedAt: a.startedAt };
    expect(a.attemptNumber).toBe(1);
  }), "startAttempt").toEqual(sum([[COST.start, students]]));
  expect(await phase(async sid => { expect((await getExam(ctx, sid)).status).toBe(200); }), "exam body after start").toEqual(sum([[COST.open, students]]));
  expect(await phase(async (sid, s) => { const r = await getState(ctx, sid); expect(r.status).toBe(200); st[s].rev = r.jsonBody.state.draftRevision; }), "read the draft").toEqual(sum([[COST.open, students]]));
  for (const k of [1, 2, 3]) {
    expect(await phase(async (sid, s) => {
      const r = await post(ctx, sid, { action: "saveDraft", answers: answers(s, k), expectedDraftRevision: st[s].rev, ...st[s].id });
      expect(r.status, "save " + k).toBe(200);
      st[s].rev = r.jsonBody.draftRevision;
    }), "saveDraft " + k).toEqual(sum([[COST.save, students]]));
  }
  // no lost save: every stored draft is exactly the last acknowledged save
  ids.forEach((sid, s) => expect(ctx.getJson(SP + EXAM + "/" + sid + ".json").draftAnswers, sid).toEqual(normalizeDraftAnswers(answers(s, 3), SNAPSHOT).answers));
  expect(await phase(async (sid, s) => {
    const r = await post(ctx, sid, { action: "submit", answers: answers(s, 4), submitKey: "submit-key-" + sid, expectedDraftRevision: st[s].rev, ...st[s].id });
    expect(r.status).toBe(200);
    expect(r.jsonBody.result.attemptNumber).toBe(1);
    expect(r.jsonBody.result.finalized).toBe(s % 2 === 0);
  }), "submit").toEqual(sum([[COST.submitFinal, finals], [COST.submitReview, reviews]]));

  // answer integrity: one attempt, number 1, the stored answers are exactly what was sent, nothing left open, no other exam document
  // (writes outside the counted prefixes and deletes are refused by every phase above: uploadsTotal / deletes)
  ids.forEach((sid, s) => {
    const doc = ctx.getJson(SP + EXAM + "/" + sid + ".json");
    expect(doc.attempts.map(a => a.attemptNumber), sid).toEqual([1]);
    expect(doc.attempts[0].answers, sid).toEqual(answers(s, 4));
    expect(doc.activeAttempt, sid).toBeNull();
  });
  expect(ctx.names(SP).filter(n => n.startsWith(SP + EXAM + "/")).sort()).toEqual(ids.map(sid => SP + EXAM + "/" + sid + ".json").sort());
}

describe("Phase D BASELINE — the student exam path costs the same per student at any class size and any amount of other data", () => {
  it("1 student: open, start, read, three saves, submit — no listing, fixed downloads and writes per request", async () => { await classRun(1, 0); });
  it("10 students at once: exactly 10 × the single-student cost, answers intact", async () => { await classRun(10, 0); });
  it("10 students at once with 5 other teachers' classes, assignments and submissions in storage: the same counts", async () => { await classRun(10, 5); });
});
