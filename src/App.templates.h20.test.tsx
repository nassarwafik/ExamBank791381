// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's TEMPLATES panel («القوالب») and the instruction for the whole exam
// («تطبيق على الامتحان بالذكاء الاصطناعي»). The delete confirmation is pinned by App.sharedConfirm.21e1.test.tsx, the merge itself by
// App.test.ts. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { DEFAULT_METADATA, LOAD, button, card, change, click, currentExam, installApi, json, makeExam, makePlan, makeQuestion, notice, ok, openBuilder, openFlatExam, resetBrowser, savedExamRoutes, untilError, untilNotice } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const LIST = "GET /api/templates", ACT = "POST /api/templates", GENERATE = "POST /api/generate-exam";
const TEMPLATE = { blobName: "templates/t1.json", templateId: "T1", title: "قالب نهائي", savedAt: "2026-10-01T10:00:00Z", totalMarks: 50, totalQuestions: 10 };
const prompt = () => (document.querySelector(".prompt-card textarea") as HTMLTextAreaElement).value;

async function openTemplates(routes = {}) {
  const generated = makeExam([makeQuestion("g1")], { examId: "GEN-1", title: "من القالب", metadata: { ...DEFAULT_METADATA, school: "مدرسة الخادم" } });
  const api = installApi({ ...savedExamRoutes(null), [LIST]: () => ok({ templates: [TEMPLATE] }), [GENERATE]: () => ok({ exam: generated }), ...routes });
  await openBuilder(App);
  await click(button("🗂 القوالب"));
  await screen.findByText("قالب نهائي", {}, LOAD);
  return { api, generated };
}

describe("H2-0 pin — the templates panel", () => {
  it("lists the templates with a fresh read, refreshes and closes", async () => {
    const { api } = await openTemplates();
    expect([...document.querySelectorAll(".templates-panel article :is(strong, span, small)")].map(e => e.textContent)).toEqual(["قالب نهائي", "10 سؤال · 50 علامة", "الحفظ: " + new Date(TEMPLATE.savedAt).toLocaleString("ar")]);
    api.routes[LIST] = () => ok({});
    await click(button("↻ تحديث"));
    await screen.findByText("لا توجد قوالب محفوظة حتى الآن.", {}, LOAD);
    api.routes[LIST] = () => json(500, { ok: false, error: "تعذرت القراءة." });
    await click(button("↻ تحديث"));
    await untilError("تعذرت القراءة.");
    await click(button("✕ إغلاق القوالب"));
    expect(document.querySelector(".templates-panel")).toBeNull();
    expect(api.to(LIST)).toHaveLength(3);
  }, 30000);

  it("«استخدام القالب» loads it, generates a NEW exam from its plan, and applies the template's details and theme to it, unsaved", async () => {
    const plan = makePlan({ title: "خطة القالب" });
    const { api, generated } = await openTemplates({ [ACT]: () => ok({ template: { title: "قالب نهائي", originalRequest: "طلب القالب", plan, metadata: { school: "مدرسة القالب" }, presentationTheme: "modern" } }) });
    await click(button("استخدام القالب"));
    await untilNotice("✓ تم إنشاء امتحان جديد من القالب.");
    expect(api.bodies(ACT)).toEqual([{ action: "load", blobName: "templates/t1.json" }]);
    expect(api.bodies(GENERATE)).toEqual([{ plan }]);
    expect([prompt(), document.querySelector(".plan-card h3")?.textContent, document.querySelector(".templates-panel"), document.querySelector(".save-status-line strong")?.textContent]).toEqual(["طلب القالب", "خطة القالب", null, "تغييرات غير محفوظة"]);
    expect(await currentExam(api)).toEqual({ ...generated, metadata: { ...DEFAULT_METADATA, school: "مدرسة القالب" }, presentationTheme: "modern" });
  }, 30000);

  it("a template without a plan, or a failed generation, creates nothing and keeps the panel open", async () => {
    const { api } = await openTemplates({ [ACT]: () => ok({ template: { title: "قالب نهائي", originalRequest: "" } }) });
    await click(button("استخدام القالب"));
    await untilError("القالب لا يحتوي على خطة امتحان.");
    expect(api.to(GENERATE)).toHaveLength(0);
    api.routes[ACT] = () => ok({ template: { title: "قالب نهائي", originalRequest: "", plan: makePlan() } });
    api.routes[GENERATE] = () => json(422, { ok: false, error: "لا توجد أسئلة كافية." });
    await click(button("استخدام القالب"));
    await untilError("لا توجد أسئلة كافية.");
    expect([document.getElementById("generated-exam"), !!document.querySelector(".templates-panel"), button("استخدام القالب").disabled]).toEqual([null, true, false]);
  }, 30000);

  it("a deleted template leaves the list without another read, with its notice under the open exam", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]), { [LIST]: () => ok({ templates: [TEMPLATE, { ...TEMPLATE, blobName: "templates/t2.json", title: "آخر" }] }), [ACT]: () => ok({ deleted: true }) });
    await click(button("🗂 القوالب"));
    const row = (await screen.findByText("قالب نهائي", {}, LOAD)).closest("article") as HTMLElement;
    await click(button("حذف", row));
    await click(within(await screen.findByRole("dialog", { name: "حذف قالب" }, LOAD)).getByRole("button", { name: "حذف القالب" }));
    await untilNotice("✓ تم حذف القالب.");
    expect([...document.querySelectorAll(".templates-panel article strong")].map(e => e.textContent)).toEqual(["آخر"]);
    expect(api.to(LIST)).toHaveLength(1);
  }, 30000);
});

describe("H2-0 pin — one instruction for the whole exam", () => {
  const ANALYSE = "POST /api/analyze-global-exam-instruction", BANK = "POST /api/question-bank-action", AI = "POST /api/question-ai-action";
  const op = (examQuestionId: string, action: string, over = {}) => ({ examQuestionId, action, targetTopic: "", targetDifficulty: 0, targetType: "", instruction: "", ...over });
  const field = () => document.querySelector(".global-ai-box textarea") as HTMLTextAreaElement;
  const run = async (instruction: string) => { await change(field(), instruction); await click(button("🤖 تطبيق على الامتحان بالذكاء الاصطناعي")); };
  const dialog = () => screen.findByRole("dialog", { name: "تطبيق التعليمات العامة على الامتحان" }, LOAD);

  it("asks first with the summary and the count, then applies each operation in order, skipping locked and unknown questions", async () => {
    const exam = makeExam([makeQuestion("q1"), makeQuestion("q2"), makeQuestion("q3", { locked: true }), makeQuestion("q4")]);
    const operations = [op("q1", "replace", { targetTopic: "VLAN", targetDifficulty: 3, targetType: "open" }), op("q3", "modify"), op("gone", "replace"), op("q2", "modify", { instruction: "أسهل" }), op("q4", "replace"), op("q4", "modify")];
    const api = await openFlatExam(App, exam, {
      [ANALYSE]: () => ok({ summary: "سيُستبدل سؤالان.", operations }),
      [BANK]: sent => ok({ question: makeQuestion("new", { bankQuestionId: "b-" + sent.body.question.examQuestionId, familyKey: "f-" + sent.body.question.examQuestionId, text: "من المخزن", marks: 1 }) }),
      [AI]: sent => ok({ question: { ...sent.body.question, text: "عدّله: " + sent.body.instruction } })
    });
    await change(document.querySelector(".model-picker select"), "openai");
    await run("  اجعل الامتحان أسهل ");
    const ask = await dialog();
    expect(ask.textContent).toContain("سيُستبدل سؤالان.");
    expect(ask.textContent).toContain("عدد العمليات: 6");
    expect([api.to(BANK).length, api.to(AI).length]).toEqual([0, 0]);
    await click(within(ask).getByRole("button", { name: "تطبيق التعديلات" }));
    await untilNotice("✓ تم تطبيق التعليمات العامة على 6 عملية. الأسئلة المثبتة لم تتغير.");
    expect(api.bodies(ANALYSE)).toEqual([{ instruction: "اجعل الامتحان أسهل", exam, provider: "openai" }]);
    const ids = ["bank-q1", "bank-q2", "bank-q3", "bank-q4"], families = ["family-q1", "family-q2", "family-q3", "family-q4"];
    expect(api.bodies(BANK)).toEqual([
      { question: exam.questions[0], topic: "VLAN", difficulty: 3, presentationType: "open", usedBankQuestionIds: ids, usedFamilyKeys: families },
      { question: exam.questions[3], usedBankQuestionIds: [...ids, "b-q1"], usedFamilyKeys: [...families, "f-q1"] }                 // …and what the first one brought
    ]);
    expect(api.bodies(AI).map(b => [b.action, b.question.examQuestionId, b.question.text, b.instruction, b.provider])).toEqual([["modify", "q2", "نص السؤال q2", "أسهل", "openai"], ["modify", "q4", "من المخزن", "اجعل الامتحان أسهل", "openai"]]);
    const saved = (await currentExam(api)).questions;
    expect(saved.map(q => [q.examQuestionId, q.text, q.marks, q.history.length])).toEqual([["q1", "من المخزن", 10, 1], ["q2", "عدّله: أسهل", 10, 1], ["q3", "نص السؤال q3", 10, 0], ["q4", "عدّله: اجعل الامتحان أسهل", 10, 2]]);
    expect(field().value).toBe("");
  }, 30000);

  it("nothing to change, a refusal in the dialog, or a failure half way leaves every question as it was", async () => {
    const exam = makeExam([makeQuestion("q1"), makeQuestion("q2")]);
    const api = await openFlatExam(App, exam, { [ANALYSE]: () => ok({ summary: "", operations: [] }) });
    await run("تعليمة");
    await untilNotice("لم يجد الذكاء الاصطناعي تغييرات ضرورية لتنفيذها.");
    api.routes[ANALYSE] = () => ok({ summary: "", operations: [op("q1", "replace"), op("q2", "replace")] });
    await run("تعليمة");
    expect((await dialog()).textContent).toContain("سيتم تعديل الامتحان.");
    await click(within(await dialog()).getByRole("button", { name: "إلغاء" }));
    await untilNotice("تم إلغاء تطبيق التعليمات العامة.");
    expect(field().value).toBe("تعليمة");
    const replies = [ok({ question: makeQuestion("new", { text: "بديل" }) }), json(404, { ok: false, error: "لا بديل." })];
    api.routes[BANK] = () => replies.shift() as Response;
    await run("تعليمة");
    await click(within(await dialog()).getByRole("button", { name: "تطبيق التعديلات" }));
    await untilError("لا بديل.");
    expect(notice()).toBe("⏳ تنفيذ التغيير 2 من 2...");                                       // TODAY the progress line stays after a failure
    await waitFor(() => expect(button("🤖 تطبيق على الامتحان بالذكاء الاصطناعي").disabled).toBe(false));
    expect(card("q1").querySelector(".question-text")?.textContent).toBe("نص السؤال q1");
    expect(await currentExam(api)).toEqual(exam);
  }, 30000);
});
