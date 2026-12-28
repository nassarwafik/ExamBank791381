// @vitest-environment happy-dom
//
// H2-0 — CHARACTERIZATION PINS (not fail-first) of App.tsx's FLAT EXAM EDITOR: editing questions, the per-question undo history, the
// question actions through the bank and the AI, and the marks distribution. The confirmations themselves are pinned by
// App.sharedConfirm.21e1.test.tsx. Every check reads the exam as «حفظ الامتحان» would send it. Harness: src/test-setup/appHarness.h20.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import App, { type ExamQuestion } from "./App";
import { legacyTypeConversionInstruction } from "./legacyTypeConversionInstruction";
import { LOAD, NOW, builderError, button, card, cardOrder, change, click, currentExam, deferred, freezeDate, json, makeExam, makeQuestion, notice, ok, openFlatExam, resetBrowser, untilError, untilNotice } from "./test-setup/appHarness.h20";

beforeEach(resetBrowser);
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const three = () => [makeQuestion("q1", { difficulty: 1 }), makeQuestion("q2", { difficulty: 2 }), makeQuestion("q3", { difficulty: 4 })];
const withoutHistory = (q: ExamQuestion): ExamQuestion => ({ ...q, history: [], redoStack: [] });
const text = (id: string) => card(id).querySelector(".question-text")?.textContent;
const selects = (id: string) => [...card(id).querySelectorAll(".select-action select")] as HTMLSelectElement[];   // [difficulty, type]
const BANK = "POST /api/question-bank-action", AI = "POST /api/question-ai-action";

describe("H2-0 pin — editing the questions of a flat exam", () => {
  it("marks, lock, teacher note and AI instruction change only their question; a negative mark becomes 0; the total and the status follow", async () => {
    freezeDate();
    const exam = makeExam(three());
    const api = await openFlatExam(App, exam);
    expect(document.querySelector(".save-status-line strong")?.textContent).toBe("محفوظ");
    await change(card("q1").querySelector(".marks-field input"), "-4");
    await change(card("q2").querySelector(".marks-field input"), "12");
    await click(button("🔓 تثبيت", card("q3")));
    await change(card("q2").querySelector(".teacher-note-panel textarea"), "للمراجعة");
    await change(card("q2").querySelector(".per-question-ai textarea"), "أسهل");
    expect(document.querySelector(".exam-total")?.textContent).toBe("22/ 30 علامة");
    expect(document.querySelector(".save-status-line strong")?.textContent).toBe("تغييرات غير محفوظة");
    const [q1, q2, q3] = exam.questions;
    expect(await currentExam(api)).toEqual({
      ...exam, updatedAt: NOW,
      questions: [{ ...q1, marks: 0 }, { ...q2, marks: 12, teacherNote: "للمراجعة", aiInstruction: "أسهل" }, { ...q3, locked: true }],
      summary: { sections: { BASIC: 3 }, difficulty: { "1": 1, "2": 1, "3": 0, "4": 1, "5": 0 }, topics: { IPV4: 3 }, types: { open: 3 }, images: 0, cli: 0, calculations: 0 }
    });
  }, 30000);

  it("the summary counts sections, topics, types, pictures, CLI and calculation questions again after every edit", async () => {
    const image: ExamQuestion["image"] = { exists: true, visible: true, origin: "bank", assets: [{ origin: "bank", dataUrl: "data:image/png;base64,AA==" }], prompt: null };
    const api = await openFlatExam(App, makeExam([
      makeQuestion("q1", { section: "INFRASTRUCTURE", topic: "OSPF", presentationType: "multipleChoice", hasCLI: true, image }),
      makeQuestion("q2", { requiresCalculation: true, difficulty: 9 }), makeQuestion("q3", { hasCLI: true })
    ]));
    await change(card("q2").querySelector(".marks-field input"), "11");
    expect((await currentExam(api)).summary).toEqual({ sections: { INFRASTRUCTURE: 1, BASIC: 2 }, difficulty: { "1": 0, "2": 2, "3": 0, "4": 0, "5": 0 }, topics: { OSPF: 1, IPV4: 2 }, types: { multipleChoice: 1, open: 2 }, images: 1, cli: 2, calculations: 1 });
    expect([...document.querySelectorAll(".exam-toolbar-card .stat-box strong")].map(e => e.textContent)).toEqual(["3", "2", "1", "1"]);
  }, 30000);

  it("moving, copying and deleting keep every other question as it was; a copy is unlocked, has its own id and says what it copies", async () => {
    freezeDate();
    const exam = makeExam([makeQuestion("q1", { history: [makeQuestion("old")] }), makeQuestion("q2", { locked: true, teacherNote: "ملاحظة" }), makeQuestion("q3")]);
    const api = await openFlatExam(App, exam);
    expect([button("نقل للأعلى", card("q1")).disabled, button("نقل للأسفل", card("q3")).disabled]).toEqual([true, true]);
    await click(button("نقل للأسفل", card("q1")));
    expect(cardOrder()).toEqual(["q2", "q1", "q3"]);
    await click(button("نقل للأعلى", card("q3")));
    expect(cardOrder()).toEqual(["q2", "q3", "q1"]);
    await click(button("نسخ السؤال", card("q2")));
    await click(button("نسخ السؤال", card("q1")));
    const stamp = Date.parse(NOW);
    expect(cardOrder()).toEqual(["q2", "q2-copy-" + stamp, "q3", "q1", "q1-copy-" + stamp]);
    const [q1, q2] = exam.questions;
    const saved = (await currentExam(api)).questions;
    expect(saved[1]).toEqual({ ...q2, examQuestionId: "q2-copy-" + stamp, locked: false, teacherNote: "ملاحظة (نسخة)" });
    expect(saved[4]).toEqual({ ...q1, examQuestionId: "q1-copy-" + stamp, teacherNote: "نسخة من السؤال 4", history: [] });
    expect(saved[3]).toEqual(q1);
    await click(button("حذف السؤال", card("q3")));
    await click(within(await screen.findByRole("dialog", { name: "حذف سؤال من الامتحان" }, LOAD)).getByRole("button", { name: "حذف السؤال" }));
    expect(cardOrder()).toEqual(["q2", "q2-copy-" + stamp, "q1", "q1-copy-" + stamp]);
  }, 30000);

  it("the exam's details: one field changes, the others keep their values, and an exam without details gets the defaults", async () => {
    const api = await openFlatExam(App, makeExam(three(), { metadata: undefined }));
    await change(document.querySelector(".exam-metadata-grid input"), "ثانوية الأمل");
    expect((await currentExam(api)).metadata).toEqual({ school: "ثانوية الأمل", subject: "شبكات الاتصال", grade: "", className: "", teacherName: "", date: "", duration: "", semester: "", generalInstructions: "أجب عن جميع الأسئلة، واقرأ السؤال جيدًا قبل الإجابة." });
  }, 30000);

  it("the jump bar scrolls to its question", async () => {
    await openFlatExam(App, makeExam(three()));
    const scrolled = vi.fn();
    card("q3").scrollIntoView = scrolled;
    await click(document.querySelectorAll(".builder-navigator-item")[2]);
    expect(scrolled).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
  }, 30000);
});

describe("H2-0 pin — replacing a question and its undo history", () => {
  const replacement = (id: string) => makeQuestion("server-id", { bankQuestionId: "bank-" + id, familyKey: "family-" + id, text: "بديل " + id, marks: 3, locked: true, teacherNote: "ملاحظة الخادم", difficulty: 3 });

  it("«تغيير السؤال» sends the question with what the exam already uses; the answer keeps the question's id, marks, lock and note", async () => {
    const exam = makeExam([makeQuestion("q1", { teacherNote: "ملاحظتي" }), makeQuestion("q2", { bankQuestionId: undefined, familyKey: "" })]);
    const api = await openFlatExam(App, exam, { [BANK]: () => ok({ question: replacement("n1") }) });
    await click(button("🔄 تغيير السؤال", card("q1")));
    await waitFor(() => expect(text("q1")).toBe("بديل n1"));
    expect(api.bodies(BANK)).toEqual([JSON.parse(JSON.stringify({ question: exam.questions[0], usedBankQuestionIds: ["bank-q1"], usedFamilyKeys: ["family-q1"] }))]);
    expect((await currentExam(api)).questions[0]).toEqual({ ...replacement("n1"), examQuestionId: "q1", marks: 10, locked: false, teacherNote: "ملاحظتي", history: [exam.questions[0]], redoStack: [] });
    await change(selects("q1")[0], "5");
    await waitFor(() => expect(api.bodies(BANK)).toHaveLength(2));
    expect(api.bodies(BANK)[1].difficulty).toBe(5);
  }, 30000);

  it("undo, redo and «الرجوع للأصل» walk the same versions, and a new replacement forgets what could be redone", async () => {
    const versions = [replacement("n1"), replacement("n2"), replacement("n3")];
    const api = await openFlatExam(App, makeExam([makeQuestion("q1")]), { [BANK]: () => ok({ question: versions.shift() }) });
    const [undo, redo, original] = ["↩ تراجع", "↪ إعادة", "↩ الرجوع للأصل"].map(name => () => button(name, card("q1")));
    const state = () => [text("q1"), undo().disabled, redo().disabled, original().disabled];
    expect(state()).toEqual(["نص السؤال q1", true, true, true]);
    for (const n of ["n1", "n2"]) { await click(button("🔄 تغيير السؤال", card("q1"))); await waitFor(() => expect(text("q1")).toBe("بديل " + n)); }
    expect(state()).toEqual(["بديل n2", false, true, false]);
    await click(undo());
    expect(state()).toEqual(["بديل n1", false, false, false]);
    await click(undo());
    expect(state()).toEqual(["نص السؤال q1", true, false, true]);
    await click(redo());
    await click(redo());
    expect(state()).toEqual(["بديل n2", false, true, false]);
    await click(original());
    expect(state()).toEqual(["نص السؤال q1", true, false, true]);
    await click(redo());
    expect(text("q1")).toBe("بديل n2");
    await click(undo());
    await click(button("🔄 تغيير السؤال", card("q1")));
    await waitFor(() => expect(text("q1")).toBe("بديل n3"));
    expect(redo().disabled).toBe(true);
    const saved = (await currentExam(api)).questions[0];
    expect((saved.history as ExamQuestion[]).map(q => [q.text, q.history, q.redoStack])).toEqual([["نص السؤال q1", [], []]]);
  }, 30000);

  it("the history keeps the last 30 versions", async () => {
    const history = Array.from({ length: 30 }, (_, i) => makeQuestion("h" + i));
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { history })]), { [BANK]: () => ok({ question: replacement("n1") }) });
    await click(button("🔄 تغيير السؤال", card("q1")));
    await waitFor(() => expect(text("q1")).toBe("بديل n1"));
    const kept = (await currentExam(api)).questions[0].history as ExamQuestion[];
    expect(kept.map(q => q.examQuestionId)).toEqual([...history.slice(1).map(q => q.examQuestionId), "q1"]);
  }, 30000);

  it("a locked question refuses every replacement; a request in flight disables its own question only", async () => {
    const wait = deferred<Response>();
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { locked: true, aiInstruction: "أسهل" }), makeQuestion("q2"), makeQuestion("q3")]), { [BANK]: () => wait.promise });
    const controls = (id: string) => [button("🔄 تغيير السؤال", card(id)), ...selects(id), button("✨ بناء سؤال خارجي", card(id))].map(c => (c as HTMLButtonElement).disabled);
    expect(controls("q1")).toEqual([true, true, true, true]);
    expect(button("🤖 تطبيق التعديل", card("q1")).disabled).toBe(true);
    await click(button("🔄 تغيير السؤال", card("q2")));
    expect(controls("q2")).toEqual([true, true, true, true]);
    expect(controls("q3")).toEqual([false, false, false, false]);
    wait.resolve(json(404, { ok: false, error: "لا يوجد بديل مناسب." }));
    await untilError("لا يوجد بديل مناسب.");
    expect(controls("q2")).toEqual([false, false, false, false]);
    expect(text("q2")).toBe("نص السؤال q2");
    api.routes[BANK] = () => ok({ question: replacement("n1") });
    await click(button("🔄 تغيير السؤال", card("q2")));
    await waitFor(() => expect(text("q2")).toBe("بديل n1"));
    expect(builderError()).toBeNull();
  }, 30000);

  it("the AI edit sends the trimmed instruction and the chosen model; the external question sends no instruction", async () => {
    const api = await openFlatExam(App, makeExam([makeQuestion("q1", { aiInstruction: "  اجعله أسهل " })]), { [AI]: () => ok({ question: replacement("n1") }) });
    await change(document.querySelector(".model-picker select"), "openai");
    await click(button("🤖 تطبيق التعديل", card("q1")));
    await waitFor(() => expect(text("q1")).toBe("بديل n1"));
    await click(button("✨ بناء سؤال خارجي", card("q1")));
    await waitFor(() => expect(api.bodies(AI)).toHaveLength(2));
    expect(api.bodies(AI).map(({ action, instruction, provider }) => ({ action, instruction, provider }))).toEqual([{ action: "modify", instruction: "اجعله أسهل", provider: "openai" }, { action: "external", instruction: "", provider: "openai" }]);
  }, 30000);

  it("converting the type sends no picture bytes and no history, and keeps the question's classification, marks and picture", async () => {
    const image: ExamQuestion["image"] = { exists: true, visible: true, origin: "bank", assets: [{ origin: "bank", dataUrl: "data:image/png;base64,AA==" }], prompt: "وصف" };
    const question = makeQuestion("q1", { image, aiInstruction: "تعليمة", history: [makeQuestion("old")] });
    const converted = makeQuestion("x", { text: "بعد التحويل", presentationType: "multipleChoice", section: "INFRASTRUCTURE", topic: "OSPF", secondaryTopics: [], difficulty: 5, difficultyLabel: "Advanced", marks: 1 });
    const api = await openFlatExam(App, makeExam([question]), { [AI]: () => ok({ question: converted }) });
    await change(document.querySelector(".model-picker select"), "openai");
    await change(selects("q1")[1], "multipleChoice");
    await untilNotice("✓ تم تحويل السؤال إلى أمريكي مع الحفاظ على نفس السؤال.");
    expect(api.bodies(AI)).toEqual([JSON.parse(JSON.stringify({
      action: "modify", provider: "openai", instruction: legacyTypeConversionInstruction("multipleChoice", "أمريكي"),
      question: { ...question, presentationType: "multipleChoice", aiInstruction: "", image: { ...image, assets: [] }, history: [], redoStack: [] }
    }))]);
    expect(withoutHistory((await currentExam(api)).questions[0])).toEqual({ ...converted, examQuestionId: "q1", section: "BASIC", topic: "IPV4", secondaryTopics: ["SUBNET"], difficulty: 2, difficultyLabel: "Easy-Medium", marks: 10, image });
    api.routes[AI] = () => ok({ question: makeQuestion("x", { presentationType: "open" }) });
    await change(selects("q1")[1], "fillBlank");
    await untilError("لم يُرجع الذكاء الاصطناعي نوع السؤال المطلوب. حاول مرة أخرى.");
    expect(text("q1")).toBe("بعد التحويل");
  }, 30000);
});

describe("H2-0 pin — distributing the marks", () => {
  const distribute = async (choice: string) => {
    await click(button("⚖️ توزيع العلامات"));
    await click(within(await screen.findByRole("dialog", { name: "توزيع العلامات تلقائيًا" }, LOAD)).getByRole("button", { name: choice }));
  };
  it("always adds up to the exam's total: equally, or by difficulty, with the remainder to the largest fractions", async () => {
    const api = await openFlatExam(App, makeExam(three(), { totalMarks: 20 }));
    await distribute("توزيع متساوٍ");
    expect(notice()).toBe("✓ تم توزيع العلامات بالتساوي.");
    expect((await currentExam(api)).questions.map(q => q.marks)).toEqual([7, 7, 6]);
    await distribute("حسب الصعوبة");
    expect(notice()).toBe("✓ تم توزيع العلامات حسب الصعوبة.");
    expect((await currentExam(api)).questions.map(q => q.marks)).toEqual([3, 6, 11]);
  }, 30000);
  it("an exam without a total is distributed over 100", async () => {
    const api = await openFlatExam(App, makeExam(three(), { totalMarks: 0 }));
    await distribute("توزيع متساوٍ");
    expect((await currentExam(api)).questions.map(q => q.marks)).toEqual([34, 33, 33]);
  }, 30000);
});

describe("H2-0 pin — the student's and the teacher's copy", () => {
  it("the student's copy hides every answer, the teacher's shows them all, and the editor returns with them still shown", async () => {
    await openFlatExam(App, makeExam(three()));
    const answers = () => document.querySelectorAll(".answer-box").length;
    const mode = () => document.getElementById("generated-exam")?.className;
    await click(button(/نموذج الإجابة/, card("q1")));
    expect(card("q1").querySelector(".answer-box")?.textContent).toBe(JSON.stringify({ text: "إجابة q1" }, null, 2));
    await click(button("👨‍🎓 نسخة الطالب"));
    expect([mode(), answers(), notice()]).toEqual(["generated-exam preview-student", 0, "أنت الآن في معاينة نسخة الطالب."]);
    expect(document.querySelector(".theme-picker-card")).toBeNull();
    await click(button("👨‍🏫 نسخة المعلم"));
    expect([mode(), answers(), notice()]).toEqual(["generated-exam preview-teacher", 3, "أنت الآن في معاينة نسخة المعلم مع نموذج الإجابة."]);
    await click(button("العودة للتحرير"));
    expect([mode(), answers(), notice()]).toEqual(["generated-exam preview-edit", 3, "تم الرجوع إلى وضع تحرير الامتحان."]);
    expect(document.querySelector(".theme-picker-card")).toBeTruthy();
  }, 30000);
});
