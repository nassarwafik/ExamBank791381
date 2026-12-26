import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  LOCK_CODE, LOCK_REASONS, DEFINITE_REASONS, UNKNOWN_STATE_REASONS, UNLOCKED_REASON, CLOCK_MARGIN_MS, DEFAULT_TIMEOUT_MS,
  MIN_TRUSTED_NOW_MS, MAX_TRUSTED_NOW_MS, EXAM_TYPE_LABELS, decideAssistantExamLock, isExamType
} from "../src/lib/assistant/exam-lock.js";
import { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency } from "../src/lib/platform-storage.js";
import { CONTROL_NAME, indexName, loadPublishedAssignmentsForClasses } from "../src/lib/class-assignment-index.js";
import { CLOCK_SKEW_SECONDS } from "../src/lib/student-auth.js";
import { ASSIGNMENT_TYPES } from "../src/lib/assignment-type.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { instrumentReadCost } from "./helpers/read-cost.js";

// H7-2 (docs/enterprise-assistant-exam-lock-h72.md) — the student assistant's exam lock, on the REAL in-memory blob container and the
// REAL platform-storage readers and class index reader. Synthetic data only (no real name, no identity number). Every decision below
// also proves that the lock wrote NOTHING (the `decide` helper asserts zero uploads and zero deletes).
// FAIL-FIRST (absence, not a defect fix): on the baseline (9638125) the module does not exist, so every test here fails at import.

const ROOT = path.resolve(__dirname, "../..");
const NOW = Date.UTC(2026, 11, 26, 10, 0, 0);
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const iso = ms => new Date(ms).toISOString();
const CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/";
const SECRET_TITLE = "عنوان سري للامتحان";

const STUDENT = Object.freeze({ role: "student", userId: "stu-1", classId: "c-home", sharedClasses: [{ classId: "c-shared", addedAt: iso(NOW - 30 * DAY), addedBy: "owner" }], displayName: "طالب تجريبي", code: "S0001" });
const student = (over = {}) => ({ ...STUDENT, ...over });
const cls = (classId, over = {}) => ({ classId, name: "صف " + classId, status: "active", ownerId: "t-" + classId, ...over });
/** A published, untyped, untimed model-2 assignment whose window is open now (opened yesterday, due tomorrow). */
const asg = (id, classId, over = {}) => ({
  schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: id, classId, title: SECRET_TITLE + " " + id,
  status: "published", openAt: iso(NOW - DAY), dueAt: iso(NOW + DAY), maxAttempts: 1, durationMinutes: 0,
  examSnapshot: { title: SECRET_TITLE, questions: [{ id: "q1", text: "نص سؤال سري", answer: "مفتاح سري" }] },
  createdAt: iso(NOW - 2 * DAY), updatedAt: iso(NOW - 2 * DAY), publishedAt: iso(NOW - 2 * DAY), ...over
});
const examAsg = (id, classId, over = {}) => asg(id, classId, { assignmentType: "exam", ...over });
const active = (over = {}) => ({ attemptNumber: 1, startedAt: iso(NOW - 10 * MIN), endsAt: "", status: "started", lastSavedAt: iso(NOW - 5 * MIN), ...over });
const sub = (id, over = {}) => ({ schemaVersion: 1, assignmentId: id, studentId: "stu-1", draftAnswers: {}, attempts: [], activeAttempt: null, updatedAt: iso(NOW - 5 * MIN), ...over });

/** Seed map: classes (both open by default), assignments and the student's submissions. */
function seedOf({ classes = [cls("c-home"), cls("c-shared")], assignments = [], submissions = [], extra = {} } = {}) {
  const seed = { ...extra };
  for (const c of classes) seed[CP + c.classId + ".json"] = c;
  for (const a of assignments) seed[AP + a.assignmentId + ".json"] = a;
  for (const s of submissions) seed[SP + s.assignmentId + "/" + (s.studentId || "stu-1") + ".json"] = s;
  return seed;
}
const READERS = { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency };

/** One decision on a fresh container; asserts that nothing was written or deleted. */
async function decide(seedSpec = {}, opts = {}) {
  const { now = NOW, deps = {}, raw = {} } = opts;
  const stu = Object.prototype.hasOwnProperty.call(opts, "stu") ? opts.stu : STUDENT;   // an explicit undefined student is tested too
  const ctx = createMemoryContainer(seedOf(seedSpec));
  for (const [name, text] of Object.entries(raw)) ctx.store.set(name, { content: Buffer.from(text, "utf8"), etag: "raw-" + name });
  const rc = instrumentReadCost(ctx.container);
  const result = await decideAssistantExamLock({ container: ctx.container, student: stu, nowMs: now }, { ...READERS, ...deps });
  expect(rc.ops.uploads, "the lock never writes").toEqual([]);
  expect(rc.ops.deletes, "the lock never deletes").toEqual([]);
  return { result, rc, ctx };
}
const lockedBy = reason => ({ locked: true, code: LOCK_CODE, reason });
const UNLOCKED = { locked: false, code: null, reason: UNLOCKED_REASON };

describe("H7-2 exam lock — vocabulary and result shape", () => {
  it("a stable, enumerated vocabulary: two definite reasons, eleven unknown-state reasons, one unlocked reason, all distinct", () => {
    expect(LOCK_CODE).toBe("ASSISTANT_EXAM_LOCK");
    expect(DEFINITE_REASONS).toEqual(["LIVE_ATTEMPT", "OPEN_EXAM_WINDOW"]);
    expect(UNKNOWN_STATE_REASONS).toEqual(["CLOCK_UNTRUSTED", "IDENTITY_UNKNOWN", "MEMBERSHIP_UNKNOWN", "STORAGE_TIMEOUT", "STORAGE_ERROR", "PARTIAL_READ", "CLASS_UNREADABLE", "DOCUMENT_CORRUPT", "ASSIGNMENT_TYPE_UNKNOWN", "ASSIGNMENT_VERSION_UNKNOWN", "WINDOW_INVALID"]);
    expect(LOCK_REASONS).toEqual([...DEFINITE_REASONS, ...UNKNOWN_STATE_REASONS]);
    expect(new Set([...LOCK_REASONS, UNLOCKED_REASON]).size).toBe(LOCK_REASONS.length + 1);
    for (const list of [LOCK_REASONS, DEFINITE_REASONS, UNKNOWN_STATE_REASONS, EXAM_TYPE_LABELS]) expect(Object.isFrozen(list)).toBe(true);
    expect(DEFAULT_TIMEOUT_MS).toBe(5000);
  });

  it("the guard band equals the student tokens' clock-skew tolerance", () => {
    expect(CLOCK_MARGIN_MS).toBe(CLOCK_SKEW_SECONDS * 1000);
    expect(CLOCK_MARGIN_MS).toBe(120000);
  });

  it("unlocked: a frozen { locked:false, code:null, reason } with exactly three keys", async () => {
    const { result } = await decide();
    expect(result).toEqual(UNLOCKED);
    expect(Object.keys(result).sort()).toEqual(["code", "locked", "reason"]);
    expect(Object.isFrozen(result)).toBe(true);
  });
});

describe("H7-2 exam lock — the unlock path (positively shown)", () => {
  it("open homework windows without a live attempt do not lock (plan §4 row 1: only exam-type windows lock)", async () => {
    const assignments = [asg("h1", "c-home"), asg("h2", "c-shared", { assignmentType: "homework" }), asg("h3", "c-home", { assignmentType: "practice" }), asg("h4", "c-home", { activityContext: "training" })];
    const { result } = await decide({ assignments, submissions: [sub("h1"), sub("h2", { attempts: [{ attemptNumber: 1, endReason: "submitted" }] })] });
    expect(result).toEqual(UNLOCKED);
  });

  it("exams whose window closed long ago or opens later do not lock; a draft or archived exam is not served and does not lock", async () => {
    const assignments = [
      examAsg("e-past", "c-home", { openAt: iso(NOW - 3 * DAY), dueAt: iso(NOW - DAY) }),
      examAsg("e-future", "c-shared", { openAt: iso(NOW + DAY), dueAt: iso(NOW + 2 * DAY) }),
      examAsg("e-draft", "c-home", { status: "draft" }),
      examAsg("e-arch", "c-home", { status: "archived" }),
      examAsg("e-other", "c-other")   // a class the student is not in
    ];
    const { result } = await decide({ assignments, classes: [cls("c-home"), cls("c-shared"), cls("c-other")] });
    expect(result).toEqual(UNLOCKED);
  });

  it("an archived class, or a shared class whose document is gone, is not a class the student can take an exam in", async () => {
    const assignments = [examAsg("e1", "c-shared")];
    expect((await decide({ assignments, classes: [cls("c-home"), cls("c-shared", { status: "archived" })] })).result).toEqual(UNLOCKED);
    expect((await decide({ assignments, classes: [cls("c-home"), cls("c-shared", { active: false })] })).result).toEqual(UNLOCKED);
    expect((await decide({ assignments, classes: [cls("c-home")] })).result).toEqual(UNLOCKED);
  });

  it("a student whose only class is archived has no exam to take: unlocked (the per-class activation of H7-3 decides use)", async () => {
    const { result } = await decide({ classes: [cls("c-home", { status: "archived" })], assignments: [examAsg("e1", "c-home")] }, { stu: student({ sharedClasses: [] }) });
    expect(result).toEqual(UNLOCKED);
  });
});

describe("H7-2 exam lock — live attempt (any assignment type)", () => {
  it("a started attempt on an untyped, untimed homework locks", async () => {
    const { result } = await decide({ assignments: [asg("h1", "c-home")], submissions: [sub("h1", { activeAttempt: active() })] });
    expect(result).toEqual(lockedBy("LIVE_ATTEMPT"));
  });

  it("draft and paused (resumable) attempts lock; a legacy model-0 lazily created attempt locks", async () => {
    for (const s of [active({ status: "draft" }), active({ status: "paused", attemptEpoch: 2, pausedAt: iso(NOW - MIN), pausedRemainingMs: 600000 })]) {
      const a = asg("h1", "c-shared", { attemptModelVersion: 3, attemptPolicy: "pausable", durationMinutes: 30 });
      expect((await decide({ assignments: [a], submissions: [sub("h1", { activeAttempt: s })] })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
    }
    const legacy = asg("h0", "c-home", { schemaVersion: undefined, attemptModelVersion: undefined, attemptPolicy: undefined });
    expect((await decide({ assignments: [legacy], submissions: [sub("h0", { activeAttempt: active({ endsAt: "" }) })] })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
  });

  it("a timed attempt past its duration but before the hard close is not finalized yet (the teacher may extend it): it locks", async () => {
    const a = asg("t1", "c-home", { durationMinutes: 30, assignmentType: "homework" });
    const s = sub("t1", { activeAttempt: active({ startedAt: iso(NOW - 2 * HOUR), endsAt: iso(NOW - 90 * MIN) }) });
    expect((await decide({ assignments: [a], submissions: [s] })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
  });

  it("an attempt left on an assignment whose hard close passed (beyond the guard band) is over; exactly at close + margin it still locks", async () => {
    const due = NOW - HOUR;
    const a = asg("h1", "c-home", { openAt: iso(NOW - DAY), dueAt: iso(due) });
    const s = sub("h1", { activeAttempt: active({ startedAt: iso(due - HOUR), lastSavedAt: iso(due - MIN) }), updatedAt: iso(due - MIN) });
    expect((await decide({ assignments: [a], submissions: [s] }, { now: due + CLOCK_MARGIN_MS + 1 })).result).toEqual(UNLOCKED);
    expect((await decide({ assignments: [a], submissions: [s] }, { now: due + CLOCK_MARGIN_MS })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
  });

  it("extra time: a per-student extension (dueAtOverride) keeps the attempt live after the class due date", async () => {
    const due = NOW - HOUR;
    const a = asg("h1", "c-home", { dueAt: iso(due) });
    const s = sub("h1", { dueAtOverride: iso(NOW + HOUR), activeAttempt: active() });
    expect((await decide({ assignments: [a], submissions: [s] })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
    expect((await decide({ assignments: [a], submissions: [{ ...s, dueAtOverride: "" }] })).result).toEqual(UNLOCKED);
  });

  it("a late window keeps the attempt live after the due date until the late cut-off", async () => {
    const a = asg("h1", "c-home", { dueAt: iso(NOW - HOUR), latePolicy: { windowHours: 2, deductionPercent: 10 } });
    const s = sub("h1", { activeAttempt: active() });
    expect((await decide({ assignments: [a], submissions: [s] })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
    expect((await decide({ assignments: [a], submissions: [s] }, { now: NOW + HOUR + CLOCK_MARGIN_MS + 1 })).result).toEqual(UNLOCKED);
  });

  it("a completed attempt (no active attempt) on a homework does not lock", async () => {
    const s = sub("h1", { attempts: [{ attemptNumber: 1, endReason: "submitted", submittedAt: iso(NOW - HOUR) }] });
    expect((await decide({ assignments: [asg("h1", "c-home")], submissions: [s] })).result).toEqual(UNLOCKED);
  });
});

describe("H7-2 exam lock — open exam window (before the student starts)", () => {
  it("every exam-type signal locks an open window with no submission at all", async () => {
    const variants = {
      typeExam: { assignmentType: "exam" },
      typeQuiz: { assignmentType: "quiz" },
      contextExam: { activityContext: "exam" },
      coverExam: { examSnapshot: { title: "x", coverPage: { activityType: "exam" }, questions: [] } },
      coverOtherType: { examSnapshot: { title: "x", coverPage: { activityType: "midterm" }, questions: [] } },
      timed: { durationMinutes: 45 },
      strict: { attemptModelVersion: 3, attemptPolicy: "strict" }
    };
    for (const [name, over] of Object.entries(variants)) {
      const { result } = await decide({ assignments: [asg("e1", "c-shared", over)] });
      expect(result, name).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    }
  });

  it("non-exam signals: homework / practice labels, the training context and a training cover do not make an exam", () => {
    expect(isExamType(asg("a", "c", { assignmentType: "homework" }))).toBe(false);
    expect(isExamType(asg("a", "c", { assignmentType: "practice" }))).toBe(false);
    expect(isExamType(asg("a", "c", { activityContext: "training" }))).toBe(false);
    expect(isExamType(asg("a", "c", { examSnapshot: { coverPage: { activityType: "training" } } }))).toBe(false);
    expect(isExamType(asg("a", "c", { examSnapshot: { coverPage: {} } }))).toBe(false);
    expect(isExamType(asg("a", "c", { attemptModelVersion: 2, attemptPolicy: "strict" }))).toBe(false);   // strict exists only on model 3
    expect(isExamType(asg("a", "c", { attemptModelVersion: 3, attemptPolicy: "pausable" }))).toBe(false);
    // the explicit training context wins over an exam cover (the platform's own rule) — but the teacher's «اختبار» label still counts
    expect(isExamType(asg("a", "c", { activityContext: "training", examSnapshot: { coverPage: { activityType: "exam" } } }))).toBe(false);
    expect(isExamType(asg("a", "c", { activityContext: "training", assignmentType: "exam" }))).toBe(true);
  });

  it("window boundaries with the guard band: open from openAt − margin to the hard close + margin, inclusive", async () => {
    const openAt = NOW, dueAt = NOW + 2 * HOUR;
    const a = examAsg("e1", "c-home", { openAt: iso(openAt), dueAt: iso(dueAt), createdAt: iso(NOW - 3 * DAY), updatedAt: iso(NOW - 3 * DAY), publishedAt: iso(NOW - 3 * DAY) });
    const at = async now => (await decide({ assignments: [a] }, { now })).result;
    expect(await at(openAt - CLOCK_MARGIN_MS - 1)).toEqual(UNLOCKED);
    expect(await at(openAt - CLOCK_MARGIN_MS)).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(await at(openAt)).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(await at(dueAt)).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(await at(dueAt + CLOCK_MARGIN_MS)).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(await at(dueAt + CLOCK_MARGIN_MS + 1)).toEqual(UNLOCKED);
  });

  it("extra time: the student's extension and a late window extend the exam window for this student", async () => {
    const a = examAsg("e1", "c-home", { openAt: iso(NOW - 3 * HOUR), dueAt: iso(NOW - HOUR) });
    expect((await decide({ assignments: [a] })).result).toEqual(UNLOCKED);
    expect((await decide({ assignments: [a], submissions: [sub("e1", { dueAtOverride: iso(NOW + 30 * MIN) })] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    // an override that is EARLIER than the class due date never shortens it (extension-only), and does not reopen anything
    expect((await decide({ assignments: [a], submissions: [sub("e1", { dueAtOverride: iso(NOW - 2 * HOUR) })] })).result).toEqual(UNLOCKED);
    const late = { ...a, latePolicy: { windowHours: 2, deductionPercent: 20 } };
    expect((await decide({ assignments: [late] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect((await decide({ assignments: [late] }, { now: NOW + HOUR + CLOCK_MARGIN_MS + 1 })).result).toEqual(UNLOCKED);
    // both: the late window starts at the student's own extended due date
    expect((await decide({ assignments: [late], submissions: [sub("e1", { dueAtOverride: iso(NOW + HOUR) })] }, { now: NOW + 2 * HOUR })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("an exam without openAt is open from publication; without a due date it stays open", async () => {
    expect((await decide({ assignments: [examAsg("e1", "c-home", { openAt: "" })] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect((await decide({ assignments: [examAsg("e1", "c-home", { dueAt: "" })] }, { now: NOW + 300 * DAY })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect((await decide({ assignments: [examAsg("e1", "c-home", { openAt: "", dueAt: "" })] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("timezones: instants are compared in epoch ms, so an offset date is the same instant as its UTC form (as the repository does)", async () => {
    // NOW is 10:00Z = 12:00+02:00. An exam opening at 12:05+02:00 (10:05Z) is outside the 2-minute guard band; at 12:01+02:00 it is inside.
    const at = async openAt => (await decide({ assignments: [examAsg("e1", "c-home", { openAt, dueAt: "2026-12-26T14:00:00+02:00" })] })).result;
    expect(await at("2026-12-26T12:05:00+02:00")).toEqual(UNLOCKED);
    expect(await at("2026-12-26T12:01:00+02:00")).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(await at("2026-12-26T10:01:00.000Z")).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    // a due date at 11:59+02:00 (09:59Z) closed before NOW − margin
    expect((await decide({ assignments: [examAsg("e1", "c-home", { dueAt: "2026-12-26T11:57:59+02:00" })] })).result).toEqual(UNLOCKED);
  });

  it("an exam the student already submitted still locks while its window is open (classmates may still be taking it)", async () => {
    const s = sub("e1", { attempts: [{ attemptNumber: 1, endReason: "submitted", submittedAt: iso(NOW - HOUR) }] });
    expect((await decide({ assignments: [examAsg("e1", "c-home")], submissions: [s] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });
});

describe("H7-2 exam lock — every class of the student (shared enrolment, other teachers and schools)", () => {
  const three = student({ sharedClasses: [{ classId: "c-s1" }, { classId: "c-s2" }] });
  const classes = [cls("c-home", { ownerId: "t-a", schoolId: "school-a" }), cls("c-s1", { ownerId: "t-b", schoolId: "school-b" }), cls("c-s2", { ownerId: "t-c" })];
  for (const where of ["c-home", "c-s1", "c-s2"]) {
    it("an open exam in " + where + " locks, whoever owns the class", async () => {
      const assignments = ["c-home", "c-s1", "c-s2"].map(c => (c === where ? examAsg("e-" + c, c) : asg("h-" + c, c)));
      expect((await decide({ classes, assignments }, { stu: three })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    });
    it("a live attempt in " + where + " locks", async () => {
      const assignments = ["c-home", "c-s1", "c-s2"].map(c => asg("h-" + c, c));
      expect((await decide({ classes, assignments, submissions: [sub("h-" + where, { activeAttempt: active() })] }, { stu: three })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
    });
  }

  it("the home class's assignments still count when its document is missing (as the dashboard serves them)", async () => {
    expect((await decide({ classes: [cls("c-shared")], assignments: [examAsg("e1", "c-home")] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("the home archived but a shared class open: the shared exam locks", async () => {
    expect((await decide({ classes: [cls("c-home", { status: "archived" }), cls("c-shared")], assignments: [examAsg("e1", "c-shared")] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("the access mode never weakens the lock: the same decision with no access document, legacy, observe, enforce or an unreadable one", async () => {
    for (const doc of [null, { schemaVersion: 1, mode: "legacy" }, { schemaVersion: 1, mode: "observe" }, { schemaVersion: 1, mode: "enforce" }, { schemaVersion: 9, mode: "?" }]) {
      const extra = doc ? { "platform/system/access-control.json": doc } : {};
      const { result, rc } = await decide({ assignments: [examAsg("e1", "c-shared")], extra });
      expect(result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
      expect(rc.downloadsExact("platform/system/access-control.json")).toBe(0);
    }
  });

  it("the authoritative class index (trusted) and a cold index under authority (served by the scan, never reconciled by the lock)", async () => {
    const control = { [CONTROL_NAME]: { schemaVersion: 1, state: "authoritative", epoch: "E1", updatedAt: iso(NOW - DAY) } };
    const trusted = { ...control, [indexName("c-home")]: { schemaVersion: 1, classId: "c-home", ready: true, epoch: "E1", publishedAssignmentIds: ["e1"], updatedAt: iso(NOW - DAY) }, [indexName("c-shared")]: { schemaVersion: 1, classId: "c-shared", ready: true, epoch: "E1", publishedAssignmentIds: [], updatedAt: iso(NOW - DAY) } };
    const t = await decide({ assignments: [examAsg("e1", "c-home")], extra: trusted });
    expect(t.result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(t.rc.listsOf(AP)).toBe(0);
    const cold = await decide({ assignments: [examAsg("e1", "c-shared")], extra: control });
    expect(cold.result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(cold.rc.listsOf(AP)).toBe(1);
    expect(cold.ctx.has(indexName("c-shared"))).toBe(false);   // the reconcile write was refused: no index created
  });
});

describe("H7-2 exam lock — fail closed on every unknown state", () => {
  it("CLOCK_UNTRUSTED: a server time that is not a plausible instant", async () => {
    for (const now of [Number.NaN, Infinity, "2026-12-26T10:00:00Z", null, 0, -1, MIN_TRUSTED_NOW_MS - 1, MAX_TRUSTED_NOW_MS, 4102444800001]) {
      const { result, rc } = await decide({}, { now });
      expect(result, String(now)).toEqual(lockedBy("CLOCK_UNTRUSTED"));
      expect(rc.ops.downloads.length).toBe(0);
    }
    expect((await decide({}, { now: MIN_TRUSTED_NOW_MS })).result).toEqual(UNLOCKED);
  });

  it("CLOCK_UNTRUSTED: a server-stamped time in storage ahead of now by more than the margin (the clocks disagree)", async () => {
    const ahead = iso(NOW + CLOCK_MARGIN_MS + 1000), within = iso(NOW + CLOCK_MARGIN_MS);
    for (const over of [{ updatedAt: ahead }, { createdAt: ahead }, { publishedAt: ahead }]) {
      expect((await decide({ assignments: [asg("h1", "c-home", over)] })).result).toEqual(lockedBy("CLOCK_UNTRUSTED"));
    }
    expect((await decide({ assignments: [asg("h1", "c-home")], submissions: [sub("h1", { updatedAt: ahead })] })).result).toEqual(lockedBy("CLOCK_UNTRUSTED"));
    expect((await decide({ assignments: [asg("h1", "c-home", { dueAt: iso(NOW - DAY) })], submissions: [sub("h1", { activeAttempt: active({ startedAt: ahead }), updatedAt: iso(NOW - DAY) })] })).result).toEqual(lockedBy("CLOCK_UNTRUSTED"));
    expect((await decide({ assignments: [asg("h1", "c-home", { updatedAt: within })] })).result).toEqual(UNLOCKED);
    // a teacher's FUTURE openAt / dueAt is not a server stamp: never a clock doubt
    expect((await decide({ assignments: [asg("h1", "c-home", { openAt: iso(NOW + 30 * DAY), dueAt: iso(NOW + 40 * DAY) })] })).result).toEqual(UNLOCKED);
  });

  it("IDENTITY_UNKNOWN: no student, not a student, an unsafe user id", async () => {
    for (const stu of [null, undefined, "stu-1", [], {}, student({ role: "teacher" }), student({ role: undefined }), student({ userId: "" }), student({ userId: "../x" }), student({ userId: 7 })]) {
      const { result, rc } = await decide({ assignments: [] }, { stu });
      expect(result).toEqual(lockedBy("IDENTITY_UNKNOWN"));
      expect(rc.ops.downloads.length).toBe(0);
    }
  });

  it("MEMBERSHIP_UNKNOWN: a malformed home class id or shared-class list, or no class at all (never silently narrowed)", async () => {
    const bad = [
      student({ classId: 42 }), student({ classId: "../c" }), student({ sharedClasses: "c-shared" }), student({ sharedClasses: { classId: "c" } }),
      student({ sharedClasses: [null] }), student({ sharedClasses: [{ classId: 5 }] }), student({ sharedClasses: [{ classId: "a b" }] }), student({ sharedClasses: ["c-shared"] }),
      student({ classId: "", sharedClasses: [] }), student({ classId: undefined, sharedClasses: undefined })
    ];
    for (const stu of bad) expect((await decide({}, { stu })).result, JSON.stringify(stu.sharedClasses ?? stu.classId)).toEqual(lockedBy("MEMBERSHIP_UNKNOWN"));
    // a repeated entry, or the home class listed again, is harmless
    expect((await decide({ assignments: [examAsg("e1", "c-shared")] }, { stu: student({ sharedClasses: [{ classId: "c-home" }, { classId: "c-shared" }, { classId: "c-shared" }] }) })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    // a shared class only (no home class) is a valid membership
    expect((await decide({ assignments: [examAsg("e1", "c-shared")] }, { stu: student({ classId: "" }) })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("STORAGE_ERROR: a failing read of a class, the assignment listing, a submission, or an unparsable document — never 'unlocked'", async () => {
    const failOn = prefix => ({ downloadJsonOrNull: (c, n) => (n.startsWith(prefix) ? Promise.reject(Object.assign(new Error("boom"), { statusCode: 500 })) : downloadJsonOrNull(c, n)) });
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { deps: failOn(CP + "c-shared") })).result).toEqual(lockedBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { deps: failOn(SP) })).result).toEqual(lockedBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { deps: { listJson: () => Promise.reject(new Error("list down")) } })).result).toEqual(lockedBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { raw: { [SP + "h1/stu-1.json"]: "{ not json" } })).result).toEqual(lockedBy("STORAGE_ERROR"));
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { raw: { [CP + "c-home.json"]: "{" } })).result).toEqual(lockedBy("STORAGE_ERROR"));
    expect((await decide({}, { raw: { [AP + "x.json"]: "[1," } })).result).toEqual(lockedBy("STORAGE_ERROR"));
  });

  it("STORAGE_ERROR: a missing reader, missing input or a thrown evaluation", async () => {
    for (const key of Object.keys(READERS)) expect((await decide({}, { deps: { [key]: undefined } })).result, key).toEqual(lockedBy("STORAGE_ERROR"));
    expect(await decideAssistantExamLock({ container: createMemoryContainer().container, student: STUDENT, nowMs: NOW })).toEqual(lockedBy("STORAGE_ERROR"));
    expect(await decideAssistantExamLock(null, READERS)).toEqual(lockedBy("IDENTITY_UNKNOWN"));
    expect((await decide({}, { deps: { getReadConcurrency: () => { throw new Error("x"); } } })).result).toEqual(lockedBy("STORAGE_ERROR"));
  });

  it("STORAGE_TIMEOUT: reads that do not finish within the deadline", async () => {
    const hang = () => new Promise(() => {});
    const t0 = Date.now();
    expect((await decide({}, { deps: { downloadJsonOrNull: hang, timeoutMs: 30 } })).result).toEqual(lockedBy("STORAGE_TIMEOUT"));
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { deps: { listJson: hang, timeoutMs: 30 } })).result).toEqual(lockedBy("STORAGE_TIMEOUT"));
    expect(Date.now() - t0).toBeLessThan(DEFAULT_TIMEOUT_MS);
    // a read that fails AFTER the deadline changes nothing and raises no unhandled rejection
    const late = () => new Promise((_, reject) => setTimeout(() => reject(new Error("late")), 60));
    expect((await decide({}, { deps: { downloadJsonOrNull: late, timeoutMs: 20 } })).result).toEqual(lockedBy("STORAGE_TIMEOUT"));
    await new Promise(r => setTimeout(r, 80));
  });

  it("PARTIAL_READ: the class reader omits a class, or the reads answer for fewer classes or assignments than asked", async () => {
    const dropLast = (c, ids, deps, obs) => loadPublishedAssignmentsForClasses(c, ids, deps, obs).then(r => { r.byClass.delete(ids[ids.length - 1]); return r; });
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { deps: { loadPublishedAssignmentsForClasses: dropLast } })).result).toEqual(lockedBy("PARTIAL_READ"));
    expect((await decide({}, { deps: { loadPublishedAssignmentsForClasses: async () => ({}) } })).result).toEqual(lockedBy("PARTIAL_READ"));
    expect((await decide({}, { deps: { loadPublishedAssignmentsForClasses: async () => null } })).result).toEqual(lockedBy("PARTIAL_READ"));
    const short = (items, limit, fn) => mapConcurrent(items, limit, fn).then(out => out.slice(0, Math.max(0, out.length - 1)));
    expect((await decide({ assignments: [asg("h1", "c-home")] }, { deps: { mapConcurrent: short } })).result).toEqual(lockedBy("PARTIAL_READ"));
  });

  it("CLASS_UNREADABLE: a class document that exists but is not a document", async () => {
    for (const doc of [[1, 2], "c-home", 7, true]) {
      const raw = { [CP + "c-home.json"]: JSON.stringify(doc) };
      expect((await decide({ classes: [cls("c-shared")] }, { raw })).result).toEqual(lockedBy("CLASS_UNREADABLE"));
    }
  });

  it("DOCUMENT_CORRUPT: a submission that is not a document, a malformed active attempt, an assignment with an unsafe id", async () => {
    const a = asg("h1", "c-home");
    for (const raw of ["[]", "\"x\"", "5"]) expect((await decide({ assignments: [a] }, { raw: { [SP + "h1/stu-1.json"]: raw } })).result).toEqual(lockedBy("DOCUMENT_CORRUPT"));
    for (const aa of ["started", [], { status: "started" }, { startedAt: "not a date" }, { startedAt: "" }, 7]) {
      expect((await decide({ assignments: [a], submissions: [sub("h1", { activeAttempt: aa })] })).result, JSON.stringify(aa)).toEqual(lockedBy("DOCUMENT_CORRUPT"));
    }
    // the legacy scan serves a published document of the class whatever its id: an unsafe id is corrupt, never skipped
    const unsafe = { ...asg("ok", "c-home"), assignmentId: "../../x" };
    expect((await decide({}, { raw: { [AP + "ok.json"]: JSON.stringify(unsafe) } })).result).toEqual(lockedBy("DOCUMENT_CORRUPT"));
  });

  it("ASSIGNMENT_TYPE_UNKNOWN: a stored type label or activity context outside the known values (never treated as non-exam)", async () => {
    for (const over of [{ assignmentType: "test" }, { assignmentType: "EXAM" }, { assignmentType: 1 }, { activityContext: "homework" }, { activityContext: "Exam" }]) {
      expect((await decide({ assignments: [asg("h1", "c-home", over)] })).result, JSON.stringify(over)).toEqual(lockedBy("ASSIGNMENT_TYPE_UNKNOWN"));
    }
    expect(ASSIGNMENT_TYPES).toEqual(["homework", "quiz", "exam", "practice"]);
  });

  it("ASSIGNMENT_VERSION_UNKNOWN: a schema or attempt-model version this module does not know", async () => {
    for (const over of [{ attemptModelVersion: 4 }, { attemptModelVersion: "2" }, { attemptModelVersion: 2.5 }, { attemptModelVersion: -1 }, { schemaVersion: 3 }, { schemaVersion: "2" }]) {
      expect((await decide({ assignments: [asg("h1", "c-home", over)] })).result, JSON.stringify(over)).toEqual(lockedBy("ASSIGNMENT_VERSION_UNKNOWN"));
    }
    for (const over of [{ attemptModelVersion: 0 }, { attemptModelVersion: 1 }, { attemptModelVersion: 3 }, { schemaVersion: 1 }, { schemaVersion: undefined, attemptModelVersion: undefined }]) {
      expect((await decide({ assignments: [asg("h1", "c-home", over)] })).result, JSON.stringify(over)).toEqual(UNLOCKED);
    }
  });

  it("WINDOW_INVALID: an exam (or an assignment with an attempt) whose window dates, extension or late policy cannot be read", async () => {
    for (const over of [{ openAt: "soon" }, { dueAt: "tomorrow" }, { dueAt: "2026-13-45T00:00:00Z" }, { latePolicy: { windowHours: 0, deductionPercent: 10 } }, { latePolicy: "2h" }]) {
      expect((await decide({ assignments: [examAsg("e1", "c-home", { ...over, ...(over.latePolicy ? { dueAt: iso(NOW - 3 * DAY) } : {}) })] })).result, JSON.stringify(over)).toEqual(lockedBy("WINDOW_INVALID"));
    }
    expect((await decide({ assignments: [examAsg("e1", "c-home", { dueAt: iso(NOW - 3 * DAY) })], submissions: [sub("e1", { dueAtOverride: "later" })] })).result).toEqual(lockedBy("WINDOW_INVALID"));
    expect((await decide({ assignments: [asg("h1", "c-home", { dueAt: "x" })], submissions: [sub("h1", { activeAttempt: active() })] })).result).toEqual(lockedBy("WINDOW_INVALID"));
    // a homework without a live attempt: its window never decides, so its dates are not read
    expect((await decide({ assignments: [asg("h1", "c-home", { dueAt: "x" })] })).result).toEqual(UNLOCKED);
  });

  it("precedence: a definite reason is reported over an unknown state found in another assignment", async () => {
    const corrupt = asg("h2", "c-shared", { assignmentType: "bogus" });
    expect((await decide({ assignments: [asg("h1", "c-home"), corrupt], submissions: [sub("h1", { activeAttempt: active() })] })).result).toEqual(lockedBy("LIVE_ATTEMPT"));
    expect((await decide({ assignments: [examAsg("e1", "c-home"), corrupt] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect((await decide({ assignments: [asg("h1", "c-home"), corrupt] })).result).toEqual(lockedBy("ASSIGNMENT_TYPE_UNKNOWN"));
  });
});

describe("H7-2 exam lock — the result never carries data", () => {
  it("no title, question, answer, id or other student's data in any result; one frozen object per reason", async () => {
    const other = sub("e1", { studentId: "stu-2", activeAttempt: active() });
    const cases = [
      { assignments: [examAsg("e1", "c-home")], submissions: [other] },
      { assignments: [asg("h1", "c-home")], submissions: [sub("h1", { activeAttempt: active() })] },
      { assignments: [asg("h1", "c-home", { assignmentType: "bogus" })] },
      { assignments: [asg("h1", "c-home")] }
    ];
    const seen = new Map();
    for (const spec of cases) {
      const { result } = await decide(spec);
      expect(Object.keys(result).sort()).toEqual(["code", "locked", "reason"]);
      expect(Object.isFrozen(result)).toBe(true);
      const text = JSON.stringify(result);
      for (const secret of [SECRET_TITLE, "نص سؤال سري", "مفتاح سري", "e1", "h1", "stu-1", "stu-2", "c-home", "c-shared", "طالب تجريبي", "S0001"]) expect(text).not.toContain(secret);
      if (seen.has(result.reason)) expect(result).toBe(seen.get(result.reason));
      seen.set(result.reason, result);
    }
    // another student's live attempt is not this student's: only the exam window locks here
    expect((await decide({ assignments: [asg("h9", "c-home")], submissions: [sub("h9", { studentId: "stu-2", activeAttempt: active() })] })).result).toEqual(UNLOCKED);
  });
});

describe("H7-2 exam lock — import guard (threat model row 2: no grading, no submission writing, no storage writing)", () => {
  const LIB = path.join(ROOT, "api/src/lib");
  const code = text => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\/\/[^\n"]*$/gm, "");
  const requiresOf = file => [...code(fs.readFileSync(file, "utf8")).matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]);
  const resolve = (from, spec) => { const base = path.resolve(path.dirname(from), spec); return fs.existsSync(base + ".js") ? base + ".js" : base; };
  function closure(entry) {
    const files = new Set(), externals = new Set(), queue = [entry];
    while (queue.length) {
      const f = queue.shift();
      if (files.has(f)) continue;
      files.add(f);
      for (const spec of requiresOf(f)) { if (spec.startsWith(".")) queue.push(resolve(f, spec)); else externals.add(spec); }
    }
    return { files: [...files].map(f => path.relative(LIB, f).split(path.sep).join("/")).sort(), externals: [...externals].sort() };
  }
  const ENTRY = path.join(LIB, "assistant/exam-lock.js");

  it("the module's own imports are exactly the pure helpers and the class index reader (never platform-storage, access, grading)", () => {
    expect(requiresOf(ENTRY).sort()).toEqual([
      "../assignment-availability", "../assignment-lifecycle", "../assignment-type", "../class-assignment-index", "../class-lifecycle", "../late-policy",
      "../shared-finalization/assessmentActivityPolicy"
    ]);
  });

  it("everything it can reach, transitively, is this exact set — no grading, submission, audit, access or provider module", () => {
    const { files, externals } = closure(ENTRY);
    expect(files).toEqual([
      "assignment-availability.js", "assignment-lifecycle.js", "assignment-type.js", "assistant/exam-lock.js", "blob-names.js", "class-assignment-index.js",
      "class-lifecycle.js", "late-policy.js", "platform-storage.js", "shared-finalization/assessmentActivityPolicy.js"
    ]);
    expect(externals).toEqual(["@azure/storage-blob", "node:crypto"]);
    for (const f of files) expect(f).not.toMatch(/grading|submission|attempt-grade|draft-answers|audit|access\/|coding\/|import-ai|ai-|provider|notification/);
  });

  it("the module never names a write: the class index reader gets only the refusing write function, and the source calls no writer", () => {
    const src = code(fs.readFileSync(ENTRY, "utf8"));
    expect(src).not.toMatch(/uploadJson|uploadBinary|uploadJsonConditional|deleteBlob|ensurePublishedAssignmentIndexed|removePublishedAssignmentFromIndex|bootstrapClassIndex|activateAssignmentIndex|deactivateAssignmentIndex|recordAuditEvent|getContainer/);
    expect(src.match(/mutateJsonWithRetry/g)).toEqual(["mutateJsonWithRetry"]);
    expect(src).toMatch(/mutateJsonWithRetry: refuseWrite/);
    expect(src).toMatch(/const \{ loadPublishedAssignmentsForClasses \} = require\("\.\.\/class-assignment-index"\)/);
  });

  it("H7-2 adds no route and nothing in the web app: no function or client file reaches the exam lock", () => {
    const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
    for (const f of walk(path.join(ROOT, "api/src/functions"))) expect(code(fs.readFileSync(f, "utf8")), f).not.toMatch(/exam-lock|decideAssistantExamLock/);
    for (const f of walk(path.join(ROOT, "src")).filter(f => /\.(ts|tsx|js|mjs|cjs)$/.test(f))) expect(code(fs.readFileSync(f, "utf8")), f).not.toMatch(/exam-lock|decideAssistantExamLock/);
  });
});
