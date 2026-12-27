import { describe, it, expect } from "vitest";
import { LOCK_CODE, UNLOCKED_REASON, CLOCK_MARGIN_MS, MAX_EXTENSION_CANDIDATES, decideAssistantExamLock, extensionCandidate } from "../src/lib/assistant/exam-lock.js";
import { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency } from "../src/lib/platform-storage.js";
import { createMemoryContainer } from "./fixtures/memory-container.js";
import { instrumentReadCost } from "./helpers/read-cost.js";

// H7-3a — owner decision N4 (2026-12-26) on the H7-2 exam lock: a student whose own exam window has closed — submitted or not — stays
// locked until the LAST personal extension (dueAtOverride, plus the late window) among the class's students on that exam ends, not
// only until the class's own hard close. The extensions live on each student's submission document only. Unknown or corrupted
// extension data locks. An exam without a class due date keeps owner decision D2 (it never locks the class).
// REAL in-memory blob container and REAL platform-storage readers; synthetic data only. The helper asserts zero writes and deletes.
// FAIL-FIRST: these tests import only what the merged H7-2 module already exported, so on f4fcd38a they fail on their assertions
// (the lock answers "unlocked" at the class close), not at import.

const NOW = Date.UTC(2026, 11, 26, 10, 0, 0);
const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const iso = ms => new Date(ms).toISOString();
const CP = "platform/classes/", AP = "platform/assignments/", SP = "platform/submissions/";

const STUDENT = Object.freeze({ role: "student", userId: "stu-1", classId: "c-home", sharedClasses: [], displayName: "طالب تجريبي", code: "S0001" });
const cls = (classId, over = {}) => ({ classId, name: "صف " + classId, status: "active", ownerId: "t-" + classId, ...over });
/** An exam («اختبار») of c-home that opened two days ago and whose CLASS due date passed an hour ago. */
const exam = (id = "e1", over = {}) => ({
  schemaVersion: 2, attemptModelVersion: 2, attemptPolicy: "continuous", assignmentId: id, classId: "c-home", title: "امتحان " + id,
  assignmentType: "exam", status: "published", openAt: iso(NOW - 2 * DAY), dueAt: iso(NOW - HOUR), maxAttempts: 1, durationMinutes: 0,
  examSnapshot: { title: "امتحان", questions: [{ id: "q1", text: "نص سؤال سري", answer: "مفتاح سري" }] },
  createdAt: iso(NOW - 3 * DAY), updatedAt: iso(NOW - 3 * DAY), publishedAt: iso(NOW - 3 * DAY), ...over
});
const submitted = (id, studentId, over = {}) => ({ schemaVersion: 1, assignmentId: id, studentId, attempts: [{ attemptNumber: 1, endReason: "submitted", submittedAt: iso(NOW - 2 * HOUR) }], activeAttempt: null, updatedAt: iso(NOW - 2 * HOUR), ...over });
/** A classmate's submission document that carries only a personal extension (the teacher's setDueAtOverride on a student who never started). */
const extension = (id, studentId, dueAtOverride, over = {}) => ({ schemaVersion: 1, assignmentId: id, studentId, attempts: [], activeAttempt: null, dueAtOverride, updatedAt: iso(NOW - DAY), ...over });

function seedOf({ classes = [cls("c-home")], assignments = [], submissions = [] } = {}) {
  const seed = {};
  for (const c of classes) seed[CP + c.classId + ".json"] = c;
  for (const a of assignments) seed[AP + a.assignmentId + ".json"] = a;
  for (const s of submissions) seed[SP + s.assignmentId + "/" + s.studentId + ".json"] = s;
  return seed;
}
const READERS = { downloadJsonOrNull, listJson, mapConcurrent, getReadConcurrency };

async function decide(spec = {}, { now = NOW, deps = {}, raw = {}, stu = STUDENT } = {}) {
  const ctx = createMemoryContainer(seedOf(spec));
  for (const [name, text] of Object.entries(raw)) ctx.store.set(name, { content: Buffer.from(text, "utf8"), etag: "raw-" + name });
  const rc = instrumentReadCost(ctx.container);
  const result = await decideAssistantExamLock({ container: ctx.container, student: stu, nowMs: now }, { ...READERS, ...deps });
  expect(rc.ops.uploads, "the lock never writes").toEqual([]);
  expect(rc.ops.deletes, "the lock never deletes").toEqual([]);
  return { result, rc };
}
const lockedBy = reason => ({ locked: true, code: LOCK_CODE, reason });
const UNLOCKED = { locked: false, code: null, reason: UNLOCKED_REASON };

describe("N4 — a classmate's personal extension keeps the class window open", () => {
  it("a student who SUBMITTED stays locked after the class close while a classmate's extension is open", async () => {
    const { result } = await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + HOUR))] });
    expect(result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("a student who never started stays locked too (same class window); without any extension both are unlocked at the class close", async () => {
    expect((await decide({ assignments: [exam()], submissions: [extension("e1", "stu-2", iso(NOW + HOUR))] })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect((await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1"), submitted("e1", "stu-2")] })).result).toEqual(UNLOCKED);
    expect((await decide({ assignments: [exam()] })).result).toEqual(UNLOCKED);
  });

  it("the LAST extension decides (the maximum, not the first or the earliest): one ended, one still open → locked", async () => {
    const submissions = [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW - 30 * MIN)), extension("e1", "stu-3", iso(NOW + 3 * HOUR)), extension("e1", "stu-4", iso(NOW - 20 * MIN))];
    expect((await decide({ assignments: [exam()], submissions })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
  });

  it("boundary: locked exactly at the last extension + the guard band, unlocked a millisecond later", async () => {
    const ext = NOW - 30 * MIN;
    const spec = { assignments: [exam()], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(ext))] };
    expect((await decide(spec, { now: ext + CLOCK_MARGIN_MS })).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect((await decide(spec, { now: ext + CLOCK_MARGIN_MS + 1 })).result).toEqual(UNLOCKED);
  });

  it("the late window applies to the extension as it does to the class due date", async () => {
    const late = { windowHours: 1, deductionPercent: 10 };
    const spec = { assignments: [exam("e1", { dueAt: iso(NOW - 3 * HOUR), latePolicy: late })], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW - 30 * MIN))] };
    expect((await decide(spec)).result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));            // extension + 1 h = NOW + 30 min
    expect((await decide(spec, { now: NOW + 30 * MIN + CLOCK_MARGIN_MS + 1 })).result).toEqual(UNLOCKED);
  });

  it("an extension that does not extend (earlier than the class due date) never reopens the window (extension-only contract)", async () => {
    const spec = { assignments: [exam("e1", { dueAt: iso(NOW - HOUR) })], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW - 2 * HOUR))] };
    expect((await decide(spec)).result).toEqual(UNLOCKED);
  });

  it("the student's own ended extension and no classmate's open one: unlocked", async () => {
    const spec = { assignments: [exam()], submissions: [submitted("e1", "stu-1", { dueAtOverride: iso(NOW - 10 * MIN) }), extension("e1", "stu-2", iso(NOW - 20 * MIN))] };
    expect((await decide(spec)).result).toEqual(UNLOCKED);
  });

  it("every exam-type signal counts (quiz, timed, strict, exam context), and a homework window never locks through a classmate", async () => {
    const ext = [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + HOUR))];
    for (const over of [{ assignmentType: "quiz" }, { assignmentType: undefined, durationMinutes: 30 }, { assignmentType: undefined, attemptModelVersion: 3, attemptPolicy: "strict" }, { assignmentType: undefined, activityContext: "exam" }]) {
      expect((await decide({ assignments: [exam("e1", over)], submissions: ext })).result, JSON.stringify(over)).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    }
    const hw = await decide({ assignments: [exam("e1", { assignmentType: "homework" })], submissions: ext });
    expect(hw.result).toEqual(UNLOCKED);
    expect(hw.rc.listsUnder(SP)).toBe(0);                                                    // no classmate document is read for a homework
  });

  it("D2 is kept: an exam WITHOUT a class due date never locks the class, even while a classmate's personal window is open", async () => {
    const { result, rc } = await decide({ assignments: [exam("e1", { dueAt: "" })], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + HOUR))] });
    expect(result).toEqual(UNLOCKED);
    expect(rc.listsUnder(SP)).toBe(0);
    // also when this student had a personal window of their own on the undated exam, now over
    const own = await decide({ assignments: [exam("e1", { dueAt: "" })], submissions: [submitted("e1", "stu-1", { dueAtOverride: iso(NOW - HOUR) }), extension("e1", "stu-2", iso(NOW + HOUR))] });
    expect(own.result).toEqual(UNLOCKED);
    expect(own.rc.listsUnder(SP)).toBe(0);
  });

  it("an exam that has not opened yet, or whose class window is still open, reads no classmate document", async () => {
    const future = await decide({ assignments: [exam("e1", { openAt: iso(NOW + DAY), dueAt: iso(NOW + 2 * DAY) })], submissions: [extension("e1", "stu-2", iso(NOW + 3 * DAY))] });
    expect(future.result).toEqual(UNLOCKED);
    expect(future.rc.listsUnder(SP)).toBe(0);
    const openNow = await decide({ assignments: [exam("e1", { dueAt: iso(NOW + HOUR) })], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + 5 * HOUR))] });
    expect(openNow.result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(openNow.rc.listsUnder(SP)).toBe(0);                                               // the class window already locks
  });

  it("an exam of an archived class, or of a class the student is not in, is never read for extensions", async () => {
    const other = { ...exam("e9"), classId: "c-other" };
    const spec = { classes: [cls("c-home", { status: "archived" }), cls("c-other")], assignments: [exam(), other], submissions: [extension("e1", "stu-2", iso(NOW + HOUR)), extension("e9", "stu-2", iso(NOW + HOUR))] };
    const { result, rc } = await decide(spec);
    expect(result).toEqual(UNLOCKED);
    expect(rc.listsUnder(SP)).toBe(0);
  });

  it("cost: one listing of the exam's submissions per candidate exam, and only for candidates", async () => {
    const assignments = [exam("e1"), exam("e2"), exam("e3", { dueAt: iso(NOW + HOUR) }), exam("h1", { assignmentType: "homework" })];
    const submissions = [submitted("e1", "stu-1"), submitted("e2", "stu-1"), extension("e1", "stu-2", iso(NOW - 30 * MIN))];
    const settled = await decide({ assignments, submissions });
    expect(settled.result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));                            // e3's own window
    expect(settled.rc.listsUnder(SP)).toBe(0);
    const { result, rc } = await decide({ assignments: assignments.filter(a => a.assignmentId !== "e3"), submissions });
    expect(result).toEqual(UNLOCKED);
    expect(rc.listsOf(SP + "e1/")).toBe(1);
    expect(rc.listsOf(SP + "e2/")).toBe(1);
    expect(rc.listsUnder(SP)).toBe(2);
  });

  it("the result names nothing of the classmate, the exam or the class", async () => {
    const { result } = await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + HOUR))] });
    const text = JSON.stringify(result);
    for (const secret of ["stu-2", "stu-1", "e1", "c-home", "امتحان", "نص سؤال سري", "مفتاح سري", iso(NOW + HOUR)]) expect(text).not.toContain(secret);
    expect(Object.isFrozen(result)).toBe(true);
  });

  it("the access mode does not matter (the lock never reads it)", async () => {
    for (const mode of ["legacy", "observe", "enforce"]) {
      const ctxSpec = { assignments: [exam()], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + HOUR))] };
      const { result, rc } = await decide(ctxSpec, { raw: { "platform/system/access-control.json": JSON.stringify({ schemaVersion: 1, mode }) } });
      expect(result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
      expect(rc.downloadsExact("platform/system/access-control.json")).toBe(0);
    }
  });
});

describe("N4 — unknown or corrupted extension data locks", () => {
  it("a classmate's submission that is not a document: DOCUMENT_CORRUPT", async () => {
    for (const text of ["[1,2]", "\"text\"", "42", "true"]) {
      const { result } = await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1")] }, { raw: { [SP + "e1/stu-2.json"]: text } });
      expect(result, text).toEqual(lockedBy("DOCUMENT_CORRUPT"));
    }
  });

  it("an extension that is present but unparsable: WINDOW_INVALID", async () => {
    for (const bad of ["not a date", "2026-13-45T99:00:00Z", 1e20, { at: "x" }]) {
      const { result } = await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", bad)] });
      expect(result, JSON.stringify(bad)).toEqual(lockedBy("WINDOW_INVALID"));
    }
  });

  it("an absent, null or empty extension is no extension (the repository's rule), never a doubt", async () => {
    for (const none of [undefined, null, ""]) {
      const { result } = await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", none)] });
      expect(result, String(none)).toEqual(UNLOCKED);
    }
  });

  it("a classmate's submission that does not parse: STORAGE_ERROR", async () => {
    const { result } = await decide({ assignments: [exam()], submissions: [submitted("e1", "stu-1")] }, { raw: { [SP + "e1/stu-2.json"]: "{ not json" } });
    expect(result).toEqual(lockedBy("STORAGE_ERROR"));
  });

  it("the listing fails, answers something that is not a list, or is cut short: locked", async () => {
    const spec = { assignments: [exam()], submissions: [submitted("e1", "stu-1")] };
    const failing = async (c, prefix) => { if (prefix.startsWith(SP)) throw new Error("list down"); return listJson(c, prefix); };
    expect((await decide(spec, { deps: { listJson: failing } })).result).toEqual(lockedBy("STORAGE_ERROR"));
    const notAList = async (c, prefix) => (prefix.startsWith(SP) ? { docs: [] } : listJson(c, prefix));
    expect((await decide(spec, { deps: { listJson: notAList } })).result).toEqual(lockedBy("PARTIAL_READ"));
    const short = async (items, limit, fn) => { const out = await mapConcurrent(items, limit, fn); return items.length && String(items[0] && items[0].assignmentId) === "e1" && out.length === 1 && Array.isArray(out[0]) ? [] : out; };
    expect((await decide(spec, { deps: { mapConcurrent: short } })).result).toEqual(lockedBy("PARTIAL_READ"));
    // a listing answer LONGER than the candidates is as untrustworthy as a short one (never «the first one is enough»)
    const long = async (items, limit, fn) => { const out = await mapConcurrent(items, limit, fn); return items.length && out.length === 1 && Array.isArray(out[0]) ? [...out, []] : out; };
    expect((await decide(spec, { deps: { mapConcurrent: long } })).result).toEqual(lockedBy("PARTIAL_READ"));
  });

  it("a listing that never answers: STORAGE_TIMEOUT within the deadline", async () => {
    const spec = { assignments: [exam()], submissions: [submitted("e1", "stu-1")] };
    const hang = async (c, prefix) => (prefix.startsWith(SP) ? new Promise(() => {}) : listJson(c, prefix));
    const t0 = Date.now();
    expect((await decide(spec, { deps: { listJson: hang, timeoutMs: 50 } })).result).toEqual(lockedBy("STORAGE_TIMEOUT"));
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it("a corrupt classmate document on an exam that is NOT a candidate (homework, undated, class window open) is not read", async () => {
    for (const over of [{ assignmentType: "homework" }, { dueAt: "" }]) {
      const { result } = await decide({ assignments: [exam("e1", over)], submissions: [submitted("e1", "stu-1")] }, { raw: { [SP + "e1/stu-2.json"]: "[1]" } });
      expect(result, JSON.stringify(over)).toEqual(UNLOCKED);
    }
  });
});

describe("N4 — which exams are candidates (extensionCandidate, unit)", () => {
  const mine = submitted("e1", "stu-1");
  it("only a dated exam-type assignment whose window opened and closed for this student", () => {
    expect(extensionCandidate(exam(), mine, NOW)).toBe(true);
    expect(extensionCandidate(exam("e1", { assignmentType: "homework" }), mine, NOW)).toBe(false);      // not exam-type
    expect(extensionCandidate(exam("e1", { dueAt: "" }), mine, NOW)).toBe(false);                       // D2: no class due date
  });
  it("never while this student's own window is still open (own extension, or the class window itself)", () => {
    expect(extensionCandidate(exam("e1", { dueAt: iso(NOW + HOUR) }), mine, NOW)).toBe(false);
    expect(extensionCandidate(exam(), { ...mine, dueAtOverride: iso(NOW + HOUR) }, NOW)).toBe(false);
    expect(extensionCandidate(exam(), mine, NOW - HOUR + CLOCK_MARGIN_MS)).toBe(false);                 // inside the guard band
  });
  it("never before the class window opens — even for a malformed exam whose opening is after its due date", () => {
    const backwards = exam("e1", { openAt: iso(NOW + HOUR), dueAt: iso(NOW - HOUR) });
    expect(extensionCandidate(backwards, mine, NOW)).toBe(false);
    expect(extensionCandidate(backwards, mine, NOW + 2 * HOUR)).toBe(true);
  });
});

describe("N4 — reason precedence (RF1 I1)", () => {
  // A classmate's open extension is a DEFINITE lock (OPEN_EXAM_WINDOW); it outranks an unknown-state reason the student's own reads
  // produce on ANOTHER assignment. The N4 scan is skipped only when the student's own verdict is already a definite lock.
  for (const [label, bad] of [
    ["an unparsable window", exam("e0", { dueAt: "not a date" })],
    ["an unknown type label", exam("e0", { assignmentType: "mystery" })],
    ["an unknown schema version", exam("e0", { schemaVersion: 9 })]
  ]) {
    it("a classmate's open extension is reported as OPEN_EXAM_WINDOW even beside " + label + " on another assignment", async () => {
      const { result, rc } = await decide({ assignments: [bad, exam("e1")], submissions: [submitted("e1", "stu-1"), extension("e1", "stu-2", iso(NOW + HOUR))] });
      expect(result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
      expect(rc.listsUnder(SP + "e1/")).toBe(1);
    });
  }
  it("without the classmate's extension the unknown state is the reason (still locked, never open)", async () => {
    const { result } = await decide({ assignments: [exam("e0", { dueAt: "not a date" }), exam("e1")], submissions: [submitted("e1", "stu-1")] });
    expect(result).toEqual(lockedBy("WINDOW_INVALID"));
  });
});

describe("L1 (H7-3b) — the N4 scan is bounded: above MAX_EXTENSION_CANDIDATES closed exams the lock closes WITHOUT listing", () => {
  // A fixed read-cost test: N closed exams of c-home, each with this student's submission and CLASSMATES submissions (no extension).
  const CLASSMATES = 3;
  const closedExams = n => {
    const assignments = [], submissions = [];
    for (let i = 0; i < n; i++) {
      const id = "x" + i;
      assignments.push(exam(id, { dueAt: iso(NOW - HOUR - i * MIN) }));
      submissions.push(submitted(id, "stu-1"));
      for (let k = 0; k < CLASSMATES; k++) submissions.push(submitted(id, "mate-" + k));
    }
    return { assignments, submissions };
  };
  it("the bound is the measured 16 (docs/enterprise-assistant-route-h73.md §13)", () => {
    expect(MAX_EXTENSION_CANDIDATES).toBe(16);
  });
  it("AT the bound: every candidate is scanned — one listing each, and one download per stored submission — and the answer is open", async () => {
    const { result, rc } = await decide(closedExams(MAX_EXTENSION_CANDIDATES));
    expect(result).toEqual(UNLOCKED);
    expect(rc.listsUnder(SP)).toBe(MAX_EXTENSION_CANDIDATES);
    for (let i = 0; i < MAX_EXTENSION_CANDIDATES; i++) expect(rc.listsOf(SP + "x" + i + "/")).toBe(1);
    // own submission per exam (1 each) + the scan's download of every stored submission (1 + CLASSMATES each)
    expect(rc.downloadsOf(SP)).toBe(MAX_EXTENSION_CANDIDATES * (1 + 1 + CLASSMATES));
  });
  it("ONE ABOVE the bound: locked with EXTENSION_SCAN_LIMIT, and not one classmate listing or document is read", async () => {
    const { result, rc } = await decide(closedExams(MAX_EXTENSION_CANDIDATES + 1));
    expect(result).toEqual(lockedBy("EXTENSION_SCAN_LIMIT"));
    expect(rc.listsUnder(SP)).toBe(0);
    expect(rc.downloadsOf(SP)).toBe(MAX_EXTENSION_CANDIDATES + 1);                             // only the student's own submissions
  });
  it("far above the bound the cost stays the same (no listing), and an open extension cannot slip through: still locked", async () => {
    const spec = closedExams(60);
    spec.submissions.push(extension("x59", "mate-ext", iso(NOW + HOUR)));
    const { result, rc } = await decide(spec);
    expect(result).toEqual(lockedBy("EXTENSION_SCAN_LIMIT"));
    expect(rc.listsUnder(SP)).toBe(0);
  });
  it("the bound counts CANDIDATES only: homework and undated exams do not count toward it", async () => {
    const spec = closedExams(MAX_EXTENSION_CANDIDATES);
    for (let i = 0; i < 10; i++) {
      spec.assignments.push(exam("hw" + i, { assignmentType: "homework" }));
      spec.assignments.push(exam("nd" + i, { dueAt: null }));
    }
    const { result, rc } = await decide(spec);
    expect(result).toEqual(UNLOCKED);
    expect(rc.listsUnder(SP)).toBe(MAX_EXTENSION_CANDIDATES);
  });
  it("an exam window open for this student already locks: the bound is never reached and nothing is listed", async () => {
    const spec = closedExams(MAX_EXTENSION_CANDIDATES + 5);
    spec.assignments.push(exam("live", { dueAt: iso(NOW + HOUR) }));
    const { result, rc } = await decide(spec);
    expect(result).toEqual(lockedBy("OPEN_EXAM_WINDOW"));
    expect(rc.listsUnder(SP)).toBe(0);
  });
});

describe("L1 (RF1 L3) — the bound counts closed exams across ALL the student's classes together", () => {
  const SHARED = { ...STUDENT, sharedClasses: [{ classId: "c-shared" }] };
  const examsOf = (classId, n) => {
    const assignments = [], submissions = [];
    for (let i = 0; i < n; i++) {
      const id = classId + "-x" + i;
      assignments.push(exam(id, { classId, dueAt: iso(NOW - HOUR - i * MIN) }));
      submissions.push(submitted(id, "stu-1"), submitted(id, "mate-0"));
    }
    return { assignments, submissions };
  };
  const two = (a, b) => {
    const x = examsOf("c-home", a), y = examsOf("c-shared", b);
    return { classes: [cls("c-home"), cls("c-shared")], assignments: [...x.assignments, ...y.assignments], submissions: [...x.submissions, ...y.submissions] };
  };
  it("two classes with 9 closed exams each (18 > 16): locked with EXTENSION_SCAN_LIMIT — no class alone is above the bound", async () => {
    const { result, rc } = await decide(two(9, 9), { stu: SHARED });
    expect(result).toEqual(lockedBy("EXTENSION_SCAN_LIMIT"));
    expect(rc.listsUnder(SP)).toBe(0);
  });
  it("8 and 8 (16 together): scanned, every one of the 16, and open", async () => {
    const { result, rc } = await decide(two(8, 8), { stu: SHARED });
    expect(result).toEqual(UNLOCKED);
    expect(rc.listsUnder(SP)).toBe(16);
  });
  it("the control: the same 9 closed exams of the shared class alone are below the bound", async () => {
    const { result } = await decide(two(0, 9), { stu: SHARED });
    expect(result).toEqual(UNLOCKED);
  });
});
