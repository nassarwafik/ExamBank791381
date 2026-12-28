// H2-3 — the flat editor's pure edits, by themselves (no page). The page's own pins are src/App.*.h20.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeExam, makeQuestion } from "../test-setup/appHarness.h20";
import type { ExamQuestion } from "../App";
import { distributedMarks, exportRemarks, noImage, originalQuestion, recoveryExam, redoneQuestion, replacingImage, undoneQuestion, versionsWithCurrent, withDuplicatedQuestion, withMarks, withMetadata, withMovedQuestion, withUpdatedQuestion, withoutQuestion } from "./examEdits";

const NOW = "2026-12-28T10:00:00.000Z";
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(NOW)); });
afterEach(() => { vi.useRealTimers(); });

/** The whole input is frozen: an edit that changed it would throw. */
function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(freeze); }
  return value;
}
const exam = (over = {}) => freeze(makeExam([makeQuestion("q1"), makeQuestion("q2"), makeQuestion("q3")], over));
const ids = (e: { questions: ExamQuestion[] }) => e.questions.map(q => q.examQuestionId);

describe("H2-3 — edits of the exam", () => {
  it("one question changes, the others stay the same objects, and the time of change follows", () => {
    const before = exam();
    const after = withUpdatedQuestion(before, "q2", q => ({ ...q, hasCLI: true }));
    expect([after.questions[1].hasCLI, after.updatedAt]).toEqual([true, NOW]);
    expect([after.questions[0] === before.questions[0], after.questions[2] === before.questions[2]]).toEqual([true, true]);
    expect(after.summary.cli - withUpdatedQuestion(before, "none", q => q).summary.cli).toBe(1);
  });

  it("a question moves one place; past either end the exam is the same object", () => {
    const before = exam();
    expect(ids(withMovedQuestion(before, 0, 1))).toEqual(["q2", "q1", "q3"]);
    expect(ids(withMovedQuestion(before, 2, -1))).toEqual(["q1", "q3", "q2"]);
    expect(withMovedQuestion(before, 0, -1)).toBe(before);
    expect(withMovedQuestion(before, 2, 1)).toBe(before);
    expect(ids(before)).toEqual(["q1", "q2", "q3"]);
  });

  it("a copy follows its question, unlocked, with its own id and note; a removal takes one question", () => {
    const locked = freeze({ ...makeQuestion("q1"), locked: true, teacherNote: "مهم" });
    const after = withDuplicatedQuestion(exam(), locked, 0);
    expect(ids(after)).toEqual(["q1", "q1-copy-" + Date.parse(NOW), "q2", "q3"]);
    expect([after.questions[1].locked, after.questions[1].teacherNote]).toEqual([false, "مهم (نسخة)"]);
    expect(withDuplicatedQuestion(exam(), freeze({ ...makeQuestion("q2"), teacherNote: "" }), 1).questions[2].teacherNote).toBe("نسخة من السؤال 2");
    expect(ids(withoutQuestion(exam(), "q2"))).toEqual(["q1", "q3"]);
  });

  it("a detail of the exam changes alone", () => {
    const first = withMetadata(exam({ metadata: undefined }), "school", "المدرسة");
    const second = withMetadata(freeze(first), "grade", "العاشر");
    expect([second.metadata?.school, second.metadata?.grade, second.metadata?.subject]).toEqual(["المدرسة", "العاشر", "شبكات الاتصال"]);
  });
});

describe("H2-3 — sharing out the marks", () => {
  const of = (difficulties: number[], totalMarks: number) => freeze(makeExam(difficulties.map((difficulty, i) => makeQuestion("q" + i, { difficulty })), { totalMarks }));

  it("equally or by difficulty, always whole marks that add up to the total", () => {
    expect(distributedMarks(of([1, 1, 1], 100), "1")).toEqual([34, 33, 33]);
    expect(distributedMarks(of([1, 4, 5], 100), "2")).toEqual([10, 40, 50]);
    for (const total of [1, 7, 30, 99]) for (const mode of ["1", "2"] as const)
      expect(distributedMarks(of([1, 2, 3, 5, 5, 4, 1], total), mode).reduce((a, b) => a + b, 0)).toBe(total);
  });

  it("what is left goes to the largest fractions, and a missing total counts as 100", () => {
    expect(distributedMarks(of([1, 2, 3], 10), "2")).toEqual([2, 3, 5]);           // 1.67, 3.33, 5
    expect(distributedMarks(of([1, 1], 0), "1")).toEqual([50, 50]);
    expect(withMarks(of([1, 2, 3], 10), [2, 3, 5]).questions.map(q => q.marks)).toEqual([2, 3, 5]);
  });
});

describe("H2-3 — the versions of a question", () => {
  const v = (n: number, over = {}) => makeQuestion("q1", { text: "v" + n, ...over });

  it("undo, redo and the original return to the right version and keep the way back", () => {
    const now = freeze(v(3, { history: [v(1), v(2)], redoStack: [v(4)] }));
    const undone = undoneQuestion(now)!;
    expect([undone.text, (undone.history as ExamQuestion[]).map(q => q.text), (undone.redoStack as ExamQuestion[]).map(q => q.text)]).toEqual(["v2", ["v1"], ["v4", "v3"]]);
    const redone = redoneQuestion(now)!;
    expect([redone.text, (redone.history as ExamQuestion[]).map(q => q.text), redone.redoStack]).toEqual(["v4", ["v1", "v2", "v3"], []]);
    const original = originalQuestion(now)!;
    expect([original.text, original.history, (original.redoStack as ExamQuestion[]).map(q => q.text)]).toEqual(["v1", [], ["v4", "v3"]]);
  });

  it("nothing to return to is null, and at most 30 versions are kept", () => {
    expect([undoneQuestion(v(1)), redoneQuestion(v(1)), originalQuestion(v(1))]).toEqual([null, null, null]);
    const kept = versionsWithCurrent(v(40, { history: Array.from({ length: 35 }, (_, i) => v(i)) }));
    expect([kept.length, kept[29].text]).toEqual([30, "v40"]);
  });

  it("a new picture keeps later edits, but undo returns to the question as it was when the picture was asked for", () => {
    const asked = freeze(v(1)), edited = freeze(v(1, { text: "عُدّل أثناء الانتظار", redoStack: [v(9)] }));
    const after = replacingImage(asked, noImage())(edited);
    expect([after.text, after.redoStack, (after.history as ExamQuestion[]).map(q => q.text), after.image]).toEqual(["عُدّل أثناء الانتظار", [], ["v1"], noImage()]);
  });
});

describe("H2-3 — the recovery draft and the remarks before the export", () => {
  const picture = (length: number) => ({ origin: "uploaded" as const, dataUrl: "data:".padEnd(length, "x") });
  const withPictures = (...lengths: number[]) => ({ image: { exists: true, visible: true, origin: "uploaded" as const, assets: lengths.map(picture), prompt: null } });

  it("holds no undo versions and no large picture; the open exam keeps both", () => {
    const open = freeze(makeExam([makeQuestion("q1", { history: [makeQuestion("q1")], ...withPictures(300000, 300001) }), makeQuestion("q2", withPictures(300001))]));
    const draft = recoveryExam(open);
    expect(draft.questions.map(q => [q.history, q.redoStack, q.image.assets.length, q.image.exists, q.image.visible])).toEqual([[[], [], 1, true, true], [[], [], 0, false, false]]);
    expect(open.questions[0].history).toHaveLength(1);
  });

  it("names every remark in the order of the questions", () => {
    const e = makeExam([makeQuestion("q1", { text: " ", marks: 1 }), makeQuestion("q2", { answer: {}, marks: 1 })], { totalMarks: 5 });
    expect(exportRemarks(freeze(e), { q2: true })).toEqual([
      "مجموع العلامات الحالي 2 وليس 5.", "السؤال 1 بلا نص.", "السؤال 2 بلا نموذج إجابة.", "صورة السؤال 2 ما زالت قيد الإنشاء."
    ]);
    expect(exportRemarks(freeze(makeExam([makeQuestion("q1", { marks: 5 })], { totalMarks: 5 })), {})).toEqual([]);
  });
});
