// @vitest-environment happy-dom
//
// ES3 — a direct start and one way to add, on the REAL builder with the REAL history hook and the REAL bank picker: a question added from the
// bank, the AI or by hand lands in the section and the place it was asked for; an empty exam starts without a placeholder question.
import { networkingBlueprint } from "../assessmentBlueprintFixtures";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useRef } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import StudioExamsHome from "./StudioExamsHome";
import { STUDIO_VIEW_KEY, writeStudioView } from "./studioPreference";
import type { HomeExam } from "./studioHome";
import type { StructuredExam } from "../examTypes";

const tf = (id: string, x: object = {}) => ({ examQuestionId: id, presentationType: "trueFalse", marks: 10, text: "عبارة " + id, answer: { correct: true }, ...x });
const sec = (id: string, title: string, questions: object[], x: object = {}) => ({ id, title, gradingPolicy: "all", stimuli: {}, questions, ...x });
const exam = (): StructuredExam => ({ examId: "E3", title: "شبكات", status: "draft", sections: [
  sec("a", "أساسيات", ["a1", "a2"].map(i => tf(i))), sec("b", "البنى", ["b1", "b2", "b3", "b4", "b5"].map(i => tf(i)))] } as unknown as StructuredExam);
const blank = (): StructuredExam => ({ examId: "N3", title: "امتحان منظّم جديد", status: "draft", sections: [sec("a", "القسم الأول", [])] } as unknown as StructuredExam);

const row = (id: string) => ({ id, questionNumber: id, section: "A", type: "mcq", presentationType: "multipleChoice", text: "سؤال بنك " + id, options: [{ text: "أ", value: "0" }, { text: "ب", value: "1" }], fields: [], wordBank: [], topic: "", difficulty: 2, official: false, sourceKind: "manual", hasImage: false, answer: { correctOptionIndex: 1 } });
const canonical = (id: string) => ({ examQuestionId: "", origin: "bank", bankQuestionId: id, presentationType: "multipleChoice", marks: 0, text: "سؤال بنك " + id, options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } });
let release: (() => void) | null = null, hold = false;
const bank = { scope: { subjectId: "networking", courseId: "791381" }, list: async () => ["K1", "K2", "K3"].map(row), select: async (ids: string[]) => { if (hold) await new Promise<void>(r => { release = r; }); return ids.map(canonical); } };
const draft = { examQuestionId: "ai", presentationType: "trueFalse", marks: 2, text: "من الذكاء", answer: { correct: true } };
const ai = { author: async () => ({ ok: true as const, intent: "trueFalse", question: draft, notes: [] }), authorScenario: async () => ({ ok: false as const }), composeExam: async () => ({}) };

type Hist = ReturnType<typeof useStructuredExamHistory>;
const hist: { current: Hist | null } = { current: null };
function Host({ initial, startTool, layout = "studio" }: { initial: StructuredExam; startTool?: { examId: string; key: string }; layout?: "studio" | "classic" }) {
  const h = useStructuredExamHistory();
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(initial, initial.examId === "N3" ? "unsaved" : "saved", null); } }, [h, initial]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return (
    <div className="structured-builder-overlay" role="dialog" aria-modal="true" aria-labelledby="sb-builder-title" tabIndex={-1}>
      <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout={layout} onLayoutChange={() => {}} onSave={onSave}
        saveState={examSaveState(h.history, false)} backupStorage={null} bankPicker={bank as never} aiAuthor={ai as never} startTool={startTool as never} />
    </div>
  );
}
// The builder loads these on demand: loaded once here, so no case waits for a module on a busy machine.
beforeAll(async () => {
  await Promise.all([import("./StudioWorkspace"), import("./StudioReview"), import("./StudioSetup"), import("./StudioPublish"), import("../BankQuestionPicker"), import("../BlueprintCoveragePanel"),
    import("../aiAuthoring/AiQuestionAuthorDialog"), import("../aiAuthoring/AiScenarioAuthorDialog"), import("../aiComposer/AiExamComposerDialog"), import("../FinalizationPanel")]);
});
const onSave = vi.fn();
let narrow = false;
beforeEach(() => {
  onSave.mockClear(); hold = false; release = null; narrow = false; localStorage.removeItem(STUDIO_VIEW_KEY);
  window.matchMedia = ((q: string) => ({ matches: narrow && /max-width/.test(q), media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); localStorage.removeItem(STUDIO_VIEW_KEY); vi.restoreAllMocks(); });

const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const open = async (view: "simple" | "pro", initial = exam(), startTool?: { examId: string; key: string }) => {
  writeStudioView(view); render(<Host initial={initial} startTool={startTool} />);
  await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle();
};
const card = (id: string) => document.getElementById("sb-q-" + id) as HTMLElement;
const edit = (id: string) => click(card(id).querySelector(".st-card-cover")!);
const qs = (i: number) => hist.current!.present!.sections![i].questions as unknown as { examQuestionId: string; bankQuestionId?: string; text: string; presentationType: string }[];
const names = (i: number) => qs(i).map(q => q.bankQuestionId || (/^[ab]\d$/.test(q.examQuestionId) ? q.examQuestionId : "new:" + q.presentationType));
const bankDialog = () => screen.findByRole("dialog", { name: "إضافة من بنك الأسئلة" });
const pick = async (...ids: string[]) => { const d = await bankDialog(); await settle(); for (const id of ids) await click(within(d).getByRole("checkbox", { name: "اختيار السؤال: سؤال بنك " + id })); return d; };
const destination = (d: HTMLElement) => d.querySelector("[data-insert-destination]")?.textContent;
const plus = (position: number, section: number) => screen.getByRole("button", { name: "إضافة سؤال في الموضع " + position + " من القسم " + section });

describe("ES3 — from the second section, after the third question", () => {
  it("from the bank, by «+» between the two questions: the same section, the same place, in order, one step", async () => {
    await open("simple");
    const steps = hist.current!.history.past.length;
    await click(plus(4, 2));
    await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    const d = await pick("K1", "K2");
    await click(within(d).getByRole("button", { name: "إضافة 2 أسئلة" }));
    expect(names(0)).toEqual(["a1", "a2"]);
    expect(names(1)).toEqual(["b1", "b2", "b3", "K1", "K2", "b4", "b5"]);
    expect(hist.current!.history.past.length).toBe(steps + 1);
    await act(async () => { hist.current!.undo(); });
    expect(names(1)).toEqual(["b1", "b2", "b3", "b4", "b5"]);
  });
  it("from the bank, in the professional view's «إضافة» menu: after the open question", async () => {
    await open("pro"); await edit("b3");
    await click(screen.getByRole("button", { name: "إضافة أسئلة" }));
    await click(document.querySelector('.eb-menu-panel [data-action="bank"]')!);
    const d = await pick("K1");
    expect(destination(d)).toBe("سيُضاف السؤال بعد السؤال 3 في القسم 2 («البنى»)");
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(1)).toEqual(["b1", "b2", "b3", "K1", "b4", "b5"]);
    // the added question is open, so the next one follows it
    expect(card(qs(1)[3].examQuestionId).getAttribute("data-active")).toBe("true");
    await click(screen.getByRole("button", { name: "إضافة أسئلة" }));
    await click(document.querySelector('.eb-menu-panel [data-action="bank"]')!);
    await click(within(await pick("K3")).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(1)).toEqual(["b1", "b2", "b3", "K1", "K3", "b4", "b5"]);
  });
  it("by hand, from the bar: after it, with the cursor in its text", async () => {
    await open("simple"); await edit("b3");
    await click(screen.getByRole("button", { name: "إضافة سؤال" }));
    await click(screen.getByRole("button", { name: "اختيار من متعدد" }));
    expect(names(1)).toEqual(["b1", "b2", "b3", "new:multipleChoice", "b4", "b5"]);
    expect(document.activeElement).toBe(within(card(qs(1)[3].examQuestionId)).getByLabelText("نص السؤال"));
  });
  it("from the AI: after it", async () => {
    await open("simple"); await edit("b3");
    await click(screen.getByRole("button", { name: "إضافة سؤال" }));
    await click(screen.getByRole("button", { name: "سؤال بالذكاء الاصطناعي" }));
    const d = await screen.findByRole("dialog", { name: "إنشاء سؤال بالذكاء الاصطناعي" });
    expect((within(d).getByRole("combobox", { name: "القسم الهدف" }) as HTMLSelectElement).value).toBe("b");
    expect(destination(d)).toBe("سيُضاف السؤال بعد السؤال 3 في القسم 2 («البنى»)");
    await act(async () => { fireEvent.change(within(d).getByRole("textbox", { name: "اكتب طلبك" }), { target: { value: "سؤال" } }); });
    await click(within(d).getByRole("button", { name: "إنشاء المسودة" }));
    await click(within(d).getByRole("button", { name: "إدراج في الامتحان" }));
    expect(names(1)).toEqual(["b1", "b2", "b3", "new:trueFalse", "b4", "b5"]);
  });
  it("a scenario goes to the end of that section, and the dialog says so", async () => {
    await open("simple");
    await click(plus(4, 2)); await click(screen.getByRole("button", { name: "سيناريو بالذكاء الاصطناعي" }));
    expect(destination(await screen.findByRole("dialog", { name: /سيناريو/ }))).toBe("سيُضاف السيناريو وأسئلته في نهاية القسم 2 («البنى»)");
  });
});

describe("ES3 — the destination is always said", () => {
  it("another section chosen in the picker: its end; back to the first choice: the place again", async () => {
    await open("simple"); await click(plus(4, 2)); await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    const d = await pick("K1", "K2"), select = within(d).getByRole("combobox", { name: "القسم الهدف" });
    await act(async () => { fireEvent.change(select, { target: { value: "a" } }); });
    expect(destination(d)).toBe("ستُضاف الأسئلة في نهاية القسم 1 («أساسيات»)");
    await act(async () => { fireEvent.change(select, { target: { value: "b" } }); });
    expect(destination(d)).toBe("ستُضاف الأسئلة بعد السؤال 3 في القسم 2 («البنى»)");
    await act(async () => { fireEvent.change(select, { target: { value: "a" } }); });
    await click(within(d).getByRole("button", { name: "إضافة 2 أسئلة" }));
    expect(names(0)).toEqual(["a1", "a2", "K1", "K2"]);
  });
  it("first in the section", async () => {
    await open("simple"); await click(plus(1, 2)); await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    const d = await pick("K1");
    expect(destination(d)).toBe("سيُضاف السؤال في بداية القسم 2 («البنى»)");
    const select = within(d).getByRole("combobox", { name: "القسم الهدف" });
    await act(async () => { fireEvent.change(select, { target: { value: "a" } }); });
    expect(destination(d)).toBe("سيُضاف السؤال في نهاية القسم 1 («أساسيات»)");   // «first» was meant for section 2 only
    await act(async () => { fireEvent.change(select, { target: { value: "b" } }); });
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(1)).toEqual(["K1", "b1", "b2", "b3", "b4", "b5"]);
  });
  it("the question before the place disappears while the bank answers: nothing is added, the choice stays, the new destination shows", async () => {
    await open("simple"); await click(plus(4, 2)); await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    const d = await pick("K1");
    hold = true;
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    await act(async () => { hist.current!.update(prev => ({ ...prev, sections: prev.sections.map(s => ({ ...s, questions: s.questions.filter(q => q.examQuestionId !== "b3") })) })); });
    await act(async () => { release!(); }); await settle();
    expect(names(1)).toEqual(["b1", "b2", "b4", "b5"]);
    expect(within(d).getByRole("alert").textContent).toMatch(/لم يعد في مكانه/);
    expect(destination(d)).toBe("سيُضاف السؤال في نهاية القسم 2 («البنى»)");
    hold = false;
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(1)).toEqual(["b1", "b2", "b4", "b5", "K1"]);
  });
  it("a place is used once: the next opening follows the open question", async () => {
    await open("pro"); await click(plus(2, 1)); await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    await click(within(await bankDialog()).getByRole("button", { name: "إلغاء" }));
    await edit("b4");
    await click(screen.getByRole("button", { name: "إضافة أسئلة" })); await click(document.querySelector('.eb-menu-panel [data-action="bank"]')!);
    expect(destination(await pick("K1"))).toBe("سيُضاف السؤال بعد السؤال 4 في القسم 2 («البنى»)");
  });
  it("a bank search started from the blueprint analysis has no place of its own: an earlier, cancelled one is not reused", async () => {
    const blueprint = { ...networkingBlueprint, constraints: [{ id: "c-ip", dimension: "topic" as const, ref: "IP_ADDRESSING", metric: "count" as const, unit: "absolute" as const, target: 2 }] };
    await open("pro", { ...exam(), blueprint } as unknown as StructuredExam);
    await click(plus(2, 2)); await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    await click(within(await bankDialog()).getByRole("button", { name: "إلغاء" }));
    await click(screen.getByRole("button", { name: "أدوات الامتحان" })); await click(document.querySelector('.eb-menu-panel [data-action="coverage"]')!);
    await click(within(await screen.findByRole("dialog", { name: "تحليل المخطط الحي" })).getByRole("button", { name: "ابحث في بنك الأسئلة" }));
    expect(destination(await bankDialog())).toBe("سيُضاف السؤال في نهاية القسم 1 («أساسيات»)");
  });
  it("between two questions of one scenario: after the scenario, which stays whole", async () => {
    const e = exam(); (e.sections[1] as { scenarios?: unknown }).scenarios = [{ v: 1, id: "sc", title: "سيناريو", sources: [], questionIds: ["b2", "b3", "b4"] }];
    await open("simple", e); await click(plus(3, 2)); await click(screen.getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    const d = await pick("K1");
    expect(destination(d)).toBe("سيُضاف السؤال بعد السؤال 4 في القسم 2 («البنى»)");
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(1)).toEqual(["b1", "b2", "b3", "b4", "K1", "b5"]);
  });
  it("the classic layout keeps its picker: the end of the chosen section, no place", async () => {
    render(<Host initial={exam()} layout="classic" />); await settle();
    await click(screen.getByRole("button", { name: "إضافة أسئلة" })); await click(document.querySelector('.eb-menu-panel [data-action="bank"]')!);
    const d = await pick("K1");
    expect(destination(d)).toBeUndefined();
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(0)).toEqual(["a1", "a2", "K1"]);
  });
});

describe("ES3 — a new exam", () => {
  const starter = () => document.querySelector<HTMLElement>(".st-insert-menu.is-start")!;
  it.each(["simple", "pro"] as const)("%s: no placeholder question, no warning; the title is ready to be replaced and the ways to start are there", async view => {
    await open(view, blank());
    expect(qs(0)).toEqual([]);
    expect(document.querySelector(".sb-inline-issues")).toBeNull();
    const title = screen.getByRole("textbox", { name: "عنوان الامتحان" }) as HTMLInputElement;
    expect(document.activeElement).toBe(title);
    expect([title.selectionStart, title.selectionEnd]).toEqual([0, title.value.length]);
    expect(starter().textContent).toMatch(/ابدأ بسؤالك الأول/);
    expect(within(starter()).getAllByRole("button").map(b => b.textContent)).toEqual(["اختيار من متعدد", "صح أو خطأ", "إجابة قصيرة", "كل الأنواع…", "إضافة من بنك الأسئلة", "لصق أسئلة من نص", "سؤال بالذكاء الاصطناعي", "سيناريو بالذكاء الاصطناعي", "المؤلف الذكي للامتحان"]);
  });
  it("started from the bank, it holds the bank's questions only", async () => {
    await open("simple", blank());
    await click(within(starter()).getByRole("button", { name: "إضافة من بنك الأسئلة" }));
    const d = await pick("K2");
    expect(destination(d)).toBe("سيُضاف السؤال في القسم 1 («القسم الأول»)، وهو فارغ الآن");
    await click(within(d).getByRole("button", { name: "إضافة 1 أسئلة" }));
    expect(names(0)).toEqual(["K2"]); expect(starter()).toBeNull();
  });
  it("the first question opens for writing without a list of errors; they show after the first word, or from the review", async () => {
    await open("simple", blank());
    await click(within(starter()).getByRole("button", { name: "اختيار من متعدد" }));
    const c = () => card(qs(0)[0].examQuestionId);
    expect(document.activeElement).toBe(within(c()).getByLabelText("نص السؤال"));
    expect(c().querySelector(".sb-inline-issues")).toBeNull(); expect(c().className).not.toMatch(/is-error/);
    await click(screen.getByRole("button", { name: "متابعة إلى المراجعة" }));
    expect(document.querySelector("[data-readiness]")!.getAttribute("data-readiness")).toBe("blocked");   // never hidden from the review
    await click(screen.getByRole("button", { name: "إصلاح أول مشكلة" }));
    expect(c().querySelector(".sb-inline-issues")).not.toBeNull();
  });
  it("anything written shows what is still missing", async () => {
    await open("simple", blank());
    await click(within(starter()).getByRole("button", { name: "اختيار من متعدد" }));
    const c = card(qs(0)[0].examQuestionId);
    await act(async () => { fireEvent.change(within(c).getByPlaceholderText("الخيار 1"), { target: { value: "ما" } }); }); await settle();
    expect(c.querySelector(".sb-inline-issues")).not.toBeNull();
  });
  it("focus is left alone on a phone, in an exam with questions, in a saved one, and under a dialog that opened with the exam", async () => {
    const title = () => screen.getByRole("textbox", { name: "عنوان الامتحان", hidden: true });
    narrow = true; await open("simple", blank()); expect(document.activeElement).not.toBe(title()); cleanup(); narrow = false;
    await open("simple"); expect(document.activeElement).not.toBe(title()); cleanup();
    await open("simple", { ...blank(), examId: "SAVED" }); expect(document.activeElement).not.toBe(title()); cleanup();
    await open("simple", blank(), { examId: "N3", key: "ai-composer" });
    const composer = await screen.findByRole("dialog", { name: "المؤلف الذكي للامتحان" });
    await waitFor(() => expect(composer.contains(document.activeElement)).toBe(true));
  });
  it("another empty section: «إضافة سؤال» goes to the section in hand, not to the first start panel on the page", async () => {
    await open("simple", { ...blank(), sections: [sec("a", "", []), sec("b", "", [])] } as unknown as StructuredExam);
    await click(screen.getByRole("button", { name: "إضافة سؤال" }));
    expect(document.activeElement?.closest("[data-insert]")?.getAttribute("data-insert")).toBe("b:0");
    await click(document.activeElement!);
    expect(qs(0)).toHaveLength(0); expect(qs(1)).toHaveLength(1);
  });
  it("an exam without any question is saved as a draft but not finalized, and says why; a written question lifts it", async () => {
    await open("simple", blank());
    const step = () => screen.getByRole("navigation", { name: "خطوات العمل" });
    await click(within(step()).getByRole("button", { name: /المراجعة والاعتماد/ }));
    await click(screen.getByRole("button", { name: "متابعة إلى الاعتماد" }));
    expect(document.querySelector("[data-finalize-reasons]")!.textContent).toContain("لا توجد أسئلة في الامتحان بعد.");
    for (const b of screen.getAllByRole("button", { name: /اعتماد نهائي/ })) await click(b);
    expect(onSave).not.toHaveBeenCalledWith("final");
    await act(async () => { hist.current!.update((e: StructuredExam) => ({ ...e, sections: [{ ...e.sections![0], questions: [tf("z")] }] }) as unknown as StructuredExam); });
    await settle();
    expect(document.querySelector("[data-finalize-reasons]")).toBeNull();
  });
});

describe("ES3 — steps and the home", () => {
  const stepper = () => within(screen.getByRole("navigation", { name: "خطوات العمل" }));
  it("the simple view names three steps; the finalization page belongs to the last", async () => {
    await open("simple");
    expect(stepper().getAllByRole("button").map(b => b.querySelector(".st-step-label")!.textContent)).toEqual(["بيانات الامتحان", "الأسئلة", "المراجعة والاعتماد"]);
    await click(screen.getByRole("button", { name: "متابعة إلى المراجعة" }));
    await click(screen.getByRole("button", { name: "متابعة إلى الاعتماد" }));
    expect(document.querySelector('[data-studio-step="publish"]')).not.toBeNull();
    expect(stepper().getByRole("button", { current: "step" }).getAttribute("data-step")).toBe("review");
    await click(stepper().getByRole("button", { name: /بيانات الامتحان/ }));
    await click(screen.getAllByRole("button", { name: "متابعة إلى الأسئلة" })[0]);
    expect(card("a1")).not.toBeNull();
  });
  it("the professional view keeps its four", async () => {
    await open("pro");
    expect(stepper().getAllByRole("button").map(b => b.getAttribute("data-step"))).toEqual(["setup", "content", "review", "publish"]);
    expect(screen.getByRole("button", { name: "متابعة إلى المراجعة" })).toBeTruthy();
  });
  it("the professional «إضافة» menu starts with a question written by hand, from any step", async () => {
    await open("pro"); await edit("b3");
    await click(stepper().getByRole("button", { name: /المراجعة/ }));
    await click(screen.getByRole("button", { name: "إضافة أسئلة" }));
    expect(document.querySelector(".eb-menu-panel [data-action]")!.getAttribute("data-action")).toBe("manual");
    await click(document.querySelector('.eb-menu-panel [data-action="manual"]')!);
    expect(screen.getByRole("group", { name: "إضافة سؤال في الموضع 4 من القسم 2" }).contains(document.activeElement)).toBe(true);
  });
  const ex = (examId: string, savedAt: string, x: object = {}) => ({ blobName: examId, examId, title: "امتحان " + examId, savedAt, questionCount: 1, totalMarks: 1, kind: "structured", status: "draft", ...x }) as unknown as HomeExam;
  it("«متابعة آخر مسودة» opens the draft saved last: not a finalized exam, not an old-format one", async () => {
    const onOpen = vi.fn(), list = [ex("x", "2026-01-01T00:00:00Z"), ex("y", "2026-03-01T00:00:00Z"), ex("f", "2026-05-01T00:00:00Z", { status: "final" }), ex("l", "2026-06-01T00:00:00Z", { kind: "legacy" }), ex("z", "")];
    const home = (exams: HomeExam[], onContinue?: () => void) => <StudioExamsHome exams={exams} loading={false} onRefresh={() => {}} onOpen={onOpen} onDelete={() => {}} onCreateBlank={() => {}} onContinue={onContinue} />;
    const v = render(home(list));
    await click(screen.getByRole("button", { name: "متابعة آخر مسودة" }));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(list[1]);
    v.rerender(home(list, () => {}));                                     // an exam is still open: that one is offered instead
    expect(screen.queryByRole("button", { name: "متابعة آخر مسودة" })).toBeNull();
    v.rerender(home([list[2], list[3]]));
    expect(screen.queryByRole("button", { name: "متابعة آخر مسودة" })).toBeNull();
  });
});
