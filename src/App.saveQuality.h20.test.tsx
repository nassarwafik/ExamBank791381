// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of how App.tsx SAVES a flat exam, checks its quality and repairs it. The structured
// exam's saves are pinned by App.saveConflict.21f0.test.tsx; the issue list itself by App.test.ts. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, waitFor } from "@testing-library/react";
import App, { type ExamQuestion } from "./App";
import { LOAD, NOW, button, card, change, click, currentExam, deferred, freezeDate, json, makeExam, makePlan, makeQuestion, notice, ok, openFlatExam, resetBrowser, untilError, untilNotice } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const SAVE = "POST /api/save-exam-artifact", FIX = "POST /api/exam-quality-fix";
const saveStatus = () => document.querySelector(".save-status-line strong")?.textContent;
const asksBeforeLeaving = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const report = () => [...document.querySelectorAll(".quality-report li")].map(li => li.textContent);

describe("H2-0 pin — saving a flat exam", () => {
  it("«حفظ الامتحان» and «حفظ كقالب» send the same exam under their own kind and disable every save meanwhile", async () => {
    const exam = makeExam([makeQuestion("q1")]);
    const wait = deferred<Response>();
    const api = await openFlatExam(App, exam, { [SAVE]: async () => (await wait.promise).clone() });
    const saves = () => [".bottom-actions-card button:nth-child(1)", ".bottom-actions-card button:nth-child(2)", ".bottom-actions-card button:nth-child(3)"].map(s => document.querySelector(s) as HTMLButtonElement);
    await click(button("حفظ الامتحان"));
    expect(saves().map(b => [b.textContent, b.disabled])).toEqual([["جارٍ الحفظ…", true], ["💾 حفظ نسخة جديدة", true], ["📋 حفظ كقالب", true]]);
    wait.resolve(ok({ kind: "exam", blobName: "b", savedAt: "" }));
    await untilNotice("✓ تم حفظ الامتحان بنجاح.");
    await click(button("📋 حفظ كقالب"));
    await untilNotice("✓ تم حفظ القالب بنجاح.");
    expect(api.bodies(SAVE)).toEqual([{ kind: "exam", exam }, { kind: "template", exam }]);
    expect(saves().some(b => b.disabled)).toBe(false);
  }, 30000);

  it("TODAY an edited exam still reads «تغييرات غير محفوظة» after «حفظ الامتحان» (only «حفظ نسخة جديدة» clears it), and leaving the page still asks", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]));
    expect(asksBeforeLeaving()).toBe(false);
    await change(card("q1").querySelector(".marks-field input"), "5");
    expect([saveStatus(), asksBeforeLeaving()]).toEqual(["تغييرات غير محفوظة", true]);
    await currentExam(api);
    expect([saveStatus(), asksBeforeLeaving()]).toEqual(["تغييرات غير محفوظة", true]);
    await click(button("💾 حفظ نسخة جديدة"));
    await untilNotice("✓ تم حفظ نسخة جديدة، وأنت الآن تعمل على النسخة الجديدة.");
    expect([saveStatus(), asksBeforeLeaving()]).toEqual(["محفوظ", false]);
  }, 30000);

  it("«حفظ نسخة جديدة» saves a copy with a new id and title and continues on it; the open list of saved exams is read again", async () => {
    freezeDate();
    const exam = makeExam([makeQuestion("q1")]);
    const api = await openFlatExam(App, exam);
    await click(button("📚 الامتحانات المحفوظة"));
    await waitFor(() => expect(api.to("GET /api/saved-exams")).toHaveLength(2));
    await click(button("💾 حفظ نسخة جديدة"));
    await untilNotice("✓ تم حفظ نسخة جديدة، وأنت الآن تعمل على النسخة الجديدة.");
    const [{ kind, exam: copy }] = api.bodies(SAVE);
    expect(kind).toBe("exam");
    expect(copy.examId).toMatch(/^EXAM-/);
    expect(copy).toEqual({ ...exam, examId: copy.examId, title: "امتحان الشبكات - نسخة", createdAt: NOW, updatedAt: NOW });
    expect(document.querySelector(".exam-id")?.textContent).toBe(copy.examId);
    expect(document.querySelector(".save-status-line small")?.textContent).toContain(new Date("2026-10-05T10:00:00Z").toLocaleString("ar"));
    await waitFor(() => expect(api.to("GET /api/saved-exams")).toHaveLength(3));
  }, 30000);

  it("a failed save says why and changes nothing", async () => {
    await openFlatExam(App, makeExam([makeQuestion("q1")]), { [SAVE]: () => json(403, { ok: false, error: "لا تملك صلاحية الحفظ." }) });
    for (const name of ["حفظ الامتحان", "💾 حفظ نسخة جديدة"]) {
      await click(button(name));
      await untilError("لا تملك صلاحية الحفظ.");
      await waitFor(() => expect(button(name).disabled).toBe(false));
    }
    expect([document.querySelector(".exam-id")?.textContent, notice()]).toEqual(["E1", null]);
  }, 30000);
});

describe("H2-0 pin — the quality check and its automatic repair", () => {
  it("a clean exam is «جاهز»; the report closes", async () => {
    await openFlatExam(App, makeExam([makeQuestion("q1", { marks: 30 })]));
    await click(button("✅ فحص جودة الامتحان"));
    expect([notice(), document.querySelector(".quality-report strong")?.textContent]).toEqual(["✓ فحص الجودة اكتمل: لم يتم العثور على مشاكل.", "✓ الامتحان جاهز"]);
    await click(button("×"));
    expect(document.querySelector(".quality-report")).toBeNull();
  }, 30000);

  it("repairs marks and table fields itself, asks the AI once per question that needs it, names what failed, and can be undone", async () => {
    freezeDate();
    const table = "| الجهاز | الطبقة |\n|---|---|\n| راوتر | |\n| مبدّل | |";
    const options = [{ value: "3" }];
    const questions = [
      makeQuestion("q1", { marks: 0 }),
      makeQuestion("q2", { marks: 4, text: table, fields: [{ id: "f0", order: 0, kind: "boolean" }] }),
      makeQuestion("q3", { marks: 7, answer: {} }),
      makeQuestion("q4", { marks: 7, presentationType: "multipleChoice", options: [{ text: "أ" }] })
    ];
    const exam = makeExam(questions, { plan: makePlan({ totalQuestions: 4 }), totalMarks: 24 });
    const replies = [ok({ patch: { fields: [{ id: "f0", order: 0, kind: "boolean" }, { id: "f1", order: 1, kind: "select", options }] } }), ok({ patch: { answer: { text: "إجابة الخادم" } } }), json(500, { ok: false })];
    const api = await openFlatExam(App, exam, { [FIX]: () => replies.shift() as Response });
    await click(button("✅ فحص جودة الامتحان"));
    expect(notice()).toBe("⚠ فحص الجودة وجد 6 ملاحظة.");
    await click(button("✨ تصحيح جميع الأخطاء"));
    await untilNotice("✅ تم إصلاح 4 مشاكل — ⚠ 2 مشكلة تحتاج مراجعة يدوية.");

    const asked = (q: ExamQuestion, issueCodes: string[]) => ({ question: { text: q.text, presentationType: q.presentationType, options: q.options, fields: q.fields, answer: q.answer, topic: q.topic, difficulty: q.difficulty }, issueCodes });
    const q2Fields = [...questions[1].fields, { id: "auto-fix-field-1", order: 1, kind: "select", options: [] }];
    expect(api.bodies(FIX)).toEqual([
      asked({ ...questions[1], fields: q2Fields }, ["TABLE_MISSING_OPTIONS"]),
      asked(questions[2], ["MISSING_ANSWER"]),
      asked(questions[3], ["MISSING_ANSWER", "QUESTION_TYPE_PROBLEM"])
    ]);
    expect(report()).toEqual(Array(2).fill("تعذر إصلاح نموذج إجابة السؤال 4 تلقائيًا — يحتاج مراجعة المعلم."));
    expect(document.querySelector(".quality-autofix-actions button")?.textContent).toBe("↩ التراجع عن الإصلاح التلقائي");

    const repaired = await currentExam(api);
    expect(repaired.updatedAt).toBe(NOW);
    expect(repaired.questions[0]).toEqual({ ...questions[0], marks: 6 });                      // the rounded average of the valid marks
    expect(repaired.questions[1]).toEqual({ ...questions[1], fields: [questions[1].fields[0], { id: "f1", order: 1, kind: "select", options }], history: [{ ...questions[1], fields: q2Fields }] });
    expect(repaired.questions[2]).toEqual({ ...questions[2], answer: { text: "إجابة الخادم" }, history: [questions[2]] });
    expect(repaired.questions[3]).toEqual(questions[3]);
    expect(saveStatus()).toBe("تغييرات غير محفوظة");

    await click(button("↩ التراجع عن الإصلاح التلقائي"));
    expect([notice(), document.querySelector(".quality-report")]).toEqual(["↩ تم التراجع عن الإصلاح التلقائي.", null]);
    expect(await currentExam(api)).toEqual(exam);
  }, 30000);

  it("a failed repair does not stop the ones after it", async () => {
    const questions = [makeQuestion("q1", { answer: {} }), makeQuestion("q2", { answer: {}, wordBank: ["موجّه"] })];
    const replies = [json(500, { ok: false }), ok({ patch: { answer: { text: "ب" } } })];
    const api = await openFlatExam(App, makeExam(questions, { totalMarks: 20 }), { [FIX]: () => replies.shift() as Response });
    await click(button("✅ فحص جودة الامتحان"));
    await click(button("✨ تصحيح جميع الأخطاء"));
    await waitFor(() => expect(report()).toEqual(["تعذر إصلاح نموذج إجابة السؤال 1 تلقائيًا — يحتاج مراجعة المعلم."]), LOAD);
    expect((await currentExam(api)).questions.map(q => q.answer)).toEqual([{}, { text: "ب" }]);
    expect(api.bodies(FIX).map(b => b.question.wordBank)).toEqual([undefined, ["موجّه"]]);
  }, 30000);

  it("an exam where no question has marks gets 5 for each", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { marks: 0 }), makeQuestion("q2", { marks: 0 })], { totalMarks: 10 }));
    await click(button("✅ فحص جودة الامتحان"));
    await click(button("✨ تصحيح جميع الأخطاء"));
    await waitFor(() => expect(notice()).toMatch(/^✅ /), LOAD);
    expect((await currentExam(api)).questions.map(q => q.marks)).toEqual([5, 5]);
  }, 30000);

  it("shows which question the AI is repairing", async () => {
    const wait = deferred<Response>();
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { answer: {} }), makeQuestion("q2", { answer: {} })], { totalMarks: 20 }), { [FIX]: () => wait.promise });
    await click(button("✅ فحص جودة الامتحان"));
    await click(button("✨ تصحيح جميع الأخطاء"));
    const running = await waitFor(() => button("⏳ جارٍ إصلاح الامتحان... السؤال 1 من 2"), LOAD);
    expect(running.disabled).toBe(true);
    api.routes[FIX] = () => ok({ patch: { answer: { text: "ب" } } });
    wait.resolve(ok({ patch: { answer: { text: "أ" } } }));
    await untilNotice("✅ الامتحان جاهز — لم يتم العثور على مشاكل أساسية في الامتحان.");
    expect((await currentExam(api)).questions.map(q => q.answer)).toEqual([{ text: "أ" }, { text: "ب" }]);
  }, 30000);
});
