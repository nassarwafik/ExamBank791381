// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of the state App.tsx keeps ACROSS its responsibilities, where moving code apart loses it most
// easily: every kind of edit makes the exam unsaved work (so the recovery draft and the leave warning follow), and what the last exam leaves
// behind when another one takes its place. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { EXAM_THEMES } from "./examTheme";
import { LOAD, builderError, button, card, cardOrder, change, click, currentExam, json, makeExam, makePlan, makeQuestion, notice, ok, openFlatExam, resetBrowser, untilError, untilNotice } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const status = () => document.querySelector(".save-status-line strong")?.textContent;
const asksBeforeLeaving = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const mode = () => document.getElementById("generated-exam")?.className;
const answerDialog = async (title: string, choice: string) => click(within(await screen.findByRole("dialog", { name: title }, LOAD)).getByRole("button", { name: choice }));
const openAgain = async () => { await click(button("📚 الامتحانات المحفوظة")); await click(await screen.findByRole("button", { name: "فتح وتعديل" }, LOAD)); };
const OPERATION = { examQuestionId: "q1", action: "replace", targetTopic: "", targetDifficulty: 0, targetType: "", instruction: "" };

describe("H2-0 pin — every edit of the exam is unsaved work", () => {
  const EDITS: [string, () => Promise<unknown>][] = [
    ["moving a question", () => click(button("نقل للأسفل", card("q1")))],
    ["copying a question", () => click(button("نسخ السؤال", card("q1")))],
    ["deleting a question", async () => { await click(button("حذف السؤال", card("q1"))); await answerDialog("حذف سؤال من الامتحان", "حذف السؤال"); }],
    ["a detail of the exam", () => change(document.querySelector(".exam-metadata-grid input"), "ثانوية الأمل")],
    ["distributing the marks", async () => { await click(button("⚖️ توزيع العلامات")); await answerDialog("توزيع العلامات تلقائيًا", "توزيع متساوٍ"); }],
    ["choosing a theme", () => click(document.querySelector(".theme-card:not(.selected)"))],
    ["one instruction for the whole exam", async () => {
      await change(document.querySelector(".global-ai-box textarea"), "أسهل");
      await click(button("🤖 تطبيق على الامتحان بالذكاء الاصطناعي"));
      await answerDialog("تطبيق التعليمات العامة على الامتحان", "تطبيق التعديلات");
      await untilNotice("✓ تم تطبيق التعليمات العامة على 1 عملية. الأسئلة المثبتة لم تتغير.");
    }]
  ];
  it.each(EDITS)("%s", async (_name, edit) => {
    await openFlatExam(App, makeExam([makeQuestion("q1"), makeQuestion("q2")]), {
      "POST /api/analyze-global-exam-instruction": () => ok({ summary: "", operations: [OPERATION] }),
      "POST /api/question-bank-action": () => ok({ question: makeQuestion("new") })
    });
    expect([status(), asksBeforeLeaving()]).toEqual(["محفوظ", false]);
    await edit();
    expect([status(), asksBeforeLeaving()]).toEqual(["تغييرات غير محفوظة", true]);
  }, 30000);

  it("the chosen theme is marked and kept in the exam", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]));
    const selected = () => [...document.querySelectorAll(".theme-card")].flatMap((c, i) => (c.classList.contains("selected") ? [i] : []));
    expect(selected()).not.toEqual([1]);
    await click(document.querySelectorAll(".theme-card")[1]);
    expect(selected()).toEqual([1]);
    expect((await currentExam(api)).presentationTheme).toBe(EXAM_THEMES[1]);
  }, 30000);
});

describe("H2-0 pin — another exam takes the place of the open one", () => {
  it("analysing a request lets the open exam go", async () => {
    await openFlatExam(App, makeExam([makeQuestion("q1")]), { "POST /api/interpret-exam-request": () => ok({ plan: makePlan({ title: "خطة جديدة" }), topics: [] }) });
    await click(button("تحليل الطلب"));
    await waitFor(() => expect(document.querySelector(".plan-card h3")?.textContent).toBe("خطة جديدة"), LOAD);
    expect(document.getElementById("generated-exam")).toBeNull();
  }, 30000);

  it("the exam's warnings are listed; a save that succeeds clears the error of the one before", async () => {
    const exam = makeExam([makeQuestion("q1")], { warnings: ["عدد أسئلة OSPF أقل من المطلوب."] });
    const api = await openFlatExam(App, exam);
    expect([...document.querySelectorAll(".warning-panel li")].map(li => li.textContent)).toEqual(["عدد أسئلة OSPF أقل من المطلوب."]);
    api.routes["POST /api/save-exam-artifact"] = () => json(500, { ok: false, error: "تعذر الحفظ." });
    await click(button("حفظ الامتحان"));
    await untilError("تعذر الحفظ.");
    api.routes["POST /api/save-exam-artifact"] = () => ok({ kind: "exam", blobName: "b", savedAt: "" });
    await currentExam(api);
    expect(builderError()).toBeNull();
  }, 30000);

  it("a template used from the teacher's copy opens its exam in the editor", async () => {
    await openFlatExam(App, makeExam([makeQuestion("q1")]), {
      "GET /api/templates": () => ok({ templates: [{ blobName: "templates/t1.json", templateId: "T1", title: "قالب", savedAt: "2026-10-01T10:00:00Z", totalMarks: 10, totalQuestions: 1 }] }),
      "POST /api/templates": () => ok({ template: { title: "قالب", originalRequest: "", plan: makePlan() } }),
      "POST /api/generate-exam": () => ok({ exam: makeExam([makeQuestion("g1")]) })
    });
    await click(button("👨‍🏫 نسخة المعلم"));
    expect(mode()).toBe("generated-exam preview-teacher");
    await click(button("🗂 القوالب"));
    await click(await screen.findByRole("button", { name: "استخدام القالب" }, LOAD));
    await waitFor(() => expect(cardOrder()).toEqual(["g1"]), LOAD);
    expect(mode()).toBe("generated-exam preview-edit");
  }, 30000);

  it("TODAY a saved exam opened after unsaved edits still reads «تغييرات غير محفوظة», and leaving the page asks", async () => {
    await openFlatExam(App, makeExam([makeQuestion("q1")]));
    await change(card("q1").querySelector(".marks-field input"), "4");
    await openAgain();
    await untilNotice("✓ تم فتح الامتحان المحفوظ ويمكنك متابعة تعديله.");
    expect((card("q1").querySelector(".marks-field input") as HTMLInputElement).value).toBe("10");
    expect([status(), asksBeforeLeaving()]).toEqual(["تغييرات غير محفوظة", true]);
  }, 30000);

  it("TODAY the repair of one exam can be «undone» from the next one, which it then replaces", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { marks: 0 }), makeQuestion("q2", { marks: 30 })]));
    await click(button("✅ فحص جودة الامتحان"));
    await click(button("✨ تصحيح جميع الأخطاء"));
    await waitFor(() => expect(notice()).toMatch(/^✅ /), LOAD);
    api.routes["POST /api/saved-exams"] = () => ok({ exam: makeExam([makeQuestion("other", { marks: 0 })], { examId: "E2" }) });
    await openAgain();
    await waitFor(() => expect(cardOrder()).toEqual(["other"]), LOAD);
    await click(button("✅ فحص جودة الامتحان"));
    await click(button("↩ التراجع عن الإصلاح التلقائي"));
    expect(cardOrder()).toEqual(["q1", "q2"]);
  }, 30000);
});
