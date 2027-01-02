// @vitest-environment happy-dom
//
// ES4 — the daily question card on the REAL builder with the REAL history hook: what belongs to writing a question is in one card, the next
// question is one click away and clean, and a change of type says what it throws away.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { useEffect, useRef } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import { newQuestion } from "../examBuilderState";
import { STUDIO_VIEW_KEY, writeStudioView } from "./studioPreference";
import type { BuilderQuestion, StructuredExam } from "../examTypes";

const RICH = { schemaVersion: 1, blocks: [{ type: "paragraph", runs: [{ text: "نص منسق" }] }] };
const IMAGE = { exists: true, visible: true, assets: [{ dataUrl: "data:image/png;base64,iVBORw0KGgo=" }] };
const mcq = (id: string, x: object = {}) => ({ examQuestionId: id, presentationType: "multipleChoice", marks: 5, text: "سؤال " + id, options: [{ text: "أ" }, { text: "ب" }, { text: "ج" }], answer: { correctOptionIndex: 1 }, ...x });
const exam = (questions: object[], x: object = {}): StructuredExam => ({ examId: "E4", title: "امتحان", status: "draft", sections: [{ id: "a", title: "الأول", gradingPolicy: "all", stimuli: {}, questions, ...x }] } as unknown as StructuredExam);

const hist: { current: ReturnType<typeof useStructuredExamHistory> | null } = { current: null };
function Host({ initial }: { initial: StructuredExam }) {
  const h = useStructuredExamHistory();
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(initial, "saved", null); } }, [h, initial]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return (
    <div className="structured-builder-overlay" role="dialog" aria-modal="true" aria-labelledby="sb-builder-title" tabIndex={-1}>
      <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout="studio" onLayoutChange={() => {}} onSave={() => {}} saveState={examSaveState(h.history, false)} backupStorage={null} />
    </div>
  );
}
beforeAll(async () => { await Promise.all([import("./StudioWorkspace"), import("../questionTypes/QuestionTypePalette"), import("../questionTypes/editors/CodingQuestionEditor"), import("../richContent/RichContentEditor")]); });
beforeEach(() => {
  localStorage.removeItem(STUDIO_VIEW_KEY);
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); localStorage.removeItem(STUDIO_VIEW_KEY); });

const settle = (ms = 20) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const card = (id: string) => document.getElementById("sb-q-" + id) as HTMLElement;
const open = async (view: "simple" | "pro", questions: object[], id: string, x: object = {}) => {
  writeStudioView(view); render(<Host initial={exam(questions, x)} />);
  await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle();
  await click(card(id).querySelector(".st-card-cover")!);
};
const qs = () => hist.current!.present!.sections![0].questions as unknown as (BuilderQuestion & Record<string, unknown>)[];
const ids = () => qs().map(q => q.examQuestionId);
const button = (id: string, name: string | RegExp) => within(card(id)).getByRole("button", { name });
const changeType = async (id: string, type: string) => { await act(async () => { fireEvent.change(within(card(id)).getByRole("combobox", { name: "نوع السؤال" }), { target: { value: type } }); }); await settle(); };
const dialog = () => screen.queryByRole("dialog", { name: "تغيير نوع السؤال" });
const present = (id: string) => [...card(id).querySelectorAll("[data-more-present]")].map(e => e.textContent);

describe("ES4 — the next question", () => {
  it.each(["simple", "pro"] as const)("%s: «سؤال جديد من نفس النوع» adds a clean question right after, in one step, with the cursor in its text", async view => {
    await open(view, [mcq("q1", { image: IMAGE, codeStimulus: { language: "csharp", source: "x" }, assessmentMeta: { topicIds: ["t"] }, displayNumber: "7", groupId: "g", bankQuestionId: "K", origin: "bank" }), mcq("q2")], "q1");
    const steps = hist.current!.history.past.length;
    await click(button("q1", "سؤال جديد من نفس النوع"));
    expect(ids()).toHaveLength(3); expect(ids()[0]).toBe("q1"); expect(ids()[2]).toBe("q2");
    const { examQuestionId, ...fresh } = qs()[1];
    expect(["q1", "q2"]).not.toContain(examQuestionId);
    const { examQuestionId: _, ...clean } = newQuestion("multipleChoice"); void _;
    expect(fresh).toEqual(clean);
    expect(hist.current!.history.past.length).toBe(steps + 1);
    expect(document.activeElement?.tagName).toBe("TEXTAREA"); expect(card(examQuestionId).contains(document.activeElement)).toBe(true);
    await act(async () => { hist.current!.undo(); });
    expect(ids()).toEqual(["q1", "q2"]);
  });
  it("«تكرار السؤال» stays the intended copy: text, key and picture, with its own id", async () => {
    await open("simple", [mcq("q1", { image: IMAGE }), mcq("q2")], "q1");
    await click(button("q1", "تكرار السؤال"));
    expect(qs()[1]).toMatchObject({ text: "سؤال q1", marks: 5, answer: { correctOptionIndex: 1 }, image: IMAGE }); expect(qs()[1].examQuestionId).not.toBe("q1");
  });
  it("a coding question keeps the language, not the code, the examples or the tests", async () => {
    const c = newQuestion("coding"), coding = { ...c.coding, allowedLanguages: ["csharp"], defaultLanguage: "csharp", starterCode: { csharp: "class Secret {}" }, publicTests: [{ id: "p", input: "1", sampleOutput: "1" }] };
    await open("simple", [{ ...c, examQuestionId: "q1", text: "اكتب", coding, answer: { ...c.answer, hiddenTests: [{ id: "h", input: "1", expectedOutput: "1", weight: 1 }] } }], "q1");
    await click(button("q1", "سؤال جديد من نفس النوع"));
    const fresh = qs()[1];
    expect(fresh.coding).toMatchObject({ allowedLanguages: ["csharp"], defaultLanguage: "csharp", publicTests: [] });
    expect(JSON.stringify(fresh)).not.toContain("Secret"); expect((fresh.answer as { hiddenTests: unknown[] }).hiddenTests).toEqual([]);
    expect(card(fresh.examQuestionId).querySelector(".sb-inline-issues")).toBeNull();                // the language's empty shell is not something the teacher wrote
  });
  it("after a question of a scenario: the new one follows the whole scenario", async () => {
    await open("simple", [mcq("q1"), mcq("q2"), mcq("q3")], "q1", { scenarios: [{ v: 1, id: "sc", title: "سيناريو", sources: [], questionIds: ["q1", "q2"] }] });
    await click(button("q1", "سؤال جديد من نفس النوع"));
    expect(ids().slice(0, 2)).toEqual(["q1", "q2"]); expect(ids()[3]).toBe("q3");
  });
  it("«نوع آخر…» opens every type and puts the chosen one right after", async () => {
    await open("simple", [mcq("q1"), mcq("q2")], "q1");
    await click(button("q1", "نوع آخر…"));
    const d = await screen.findByRole("dialog", { name: "إضافة سؤال" });
    await click(within(d).getAllByTestId("qt-card").find(c => c.textContent!.includes("صح أو خطأ"))!);
    expect(qs().map(q => q.presentationType)).toEqual(["multipleChoice", "trueFalse", "multipleChoice"]);
    expect(card(ids()[1]).contains(document.activeElement)).toBe(true);
  });
});

describe("ES4 — one card", () => {
  it("text, then the picture and the code, then the options; formatting is folded", async () => {
    await open("simple", [mcq("q1")], "q1");
    const order = [...card("q1").querySelectorAll("textarea, .st-card-tools, .sb-options, .st-more")].map(e => e.className.split(" ")[0]);
    expect(order).toEqual(["sb-input", "st-card-tools", "eb-field-group", "st-more"]);
    expect(within(card("q1")).getByRole("spinbutton", { name: "العلامة" })).toBeTruthy();
    expect(within(card("q1")).queryByRole("button", { name: "محتوى منسق للسؤال" })).toBeNull(); expect(present("q1")).toEqual([]);
    const more = button("q1", "خيارات إضافية");
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await click(more);
    for (const name of ["محتوى منسق للسؤال", "عرض السؤال", "التصنيف والمستوى"]) expect(button("q1", name)).toBeTruthy();
  });
  it("what the question already has there is named while it is folded; formatted content is open from the start", async () => {
    await open("simple", [mcq("q1", { presentation: { schemaVersion: 1, width: "wide" }, assessmentMeta: { topicIds: ["t"] }, displayNumber: "3أ" }), mcq("q2", { richContent: RICH })], "q1");
    expect(present("q1")).toEqual(["تخصيص العرض", "تصنيف", "رقم ظاهر"]);
    expect(button("q1", "خيارات إضافية").getAttribute("aria-expanded")).toBe("false");
    await click(card("q2").querySelector(".st-card-cover")!);
    expect(present("q2")).toEqual(["محتوى منسق"]);
    expect(button("q2", "خيارات إضافية").getAttribute("aria-expanded")).toBe("true");
    await click(button("q2", "خيارات إضافية"));
    expect(card("q2").textContent).toContain("لهذا السؤال محتوى منسق يُعرض للطالب بدل النص العادي");
  });
  it("a stored display setting to repair is open from the start; a picture hidden from the student says so", async () => {
    await open("simple", [mcq("q1", { presentation: { schemaVersion: 9 }, image: { ...IMAGE, visible: false } })], "q1");
    expect(button("q1", "خيارات إضافية").getAttribute("aria-expanded")).toBe("true");
    expect(button("q1", "صورة مرفقة (مخفية عن الطالب)")).toBeTruthy();
  });
  it.each(["simple", "pro"] as const)("%s: the picture and the code are one click away and say what is attached", async view => {
    await open(view, [mcq("q1"), mcq("q2", { image: IMAGE, codeStimulus: { language: "csharp", source: "int x;" } })], "q1");
    await click(button("q1", "إرفاق كود"));
    expect((document.activeElement as HTMLElement).textContent).toContain("إضافة كود مرفق للقراءة");
    await click(document.activeElement!);
    expect(qs()[0].codeStimulus).toBeTruthy(); expect((document.activeElement as HTMLTextAreaElement).value).toBe("print(1)\n");
    if (view === "simple") await click(within(screen.getByRole("dialog", { name: "لوحة الخصائص" })).getByRole("button", { name: "إغلاق" }));
    await click(card("q2").querySelector(".st-card-cover")!);
    expect(button("q2", "صورة مرفقة")).toBeTruthy();
    await click(button("q2", /كود مرفق: C#/));
    expect((document.activeElement as HTMLTextAreaElement).value).toBe("int x;");
  });
  it("a question opened with an error shows it beside its field; a new one only after the field is left", async () => {
    await open("simple", [mcq("q1", { text: "" })], "q1");
    const error = (id: string) => card(id).querySelector(".eb-field-error")?.textContent ?? null;
    expect(error("q1")).toContain("اكتب نص السؤال");
    await click(button("q1", "سؤال جديد من نفس النوع"));
    const id = ids()[1];
    expect(error(id)).toBeNull();
    await act(async () => { fireEvent.change(within(card(id)).getByPlaceholderText("الخيار 1"), { target: { value: "أ" } }); });
    expect(error(id)).toBeNull();                                            // writing elsewhere in a new question does not turn its text red
    await act(async () => { fireEvent.blur(within(card(id)).getByRole("textbox", { name: "نص السؤال" })); });
    expect(error(id)).toContain("اكتب نص السؤال");
  });
  it("leaving an empty text by pressing another control: the error waits for the click, so the control does not move away", async () => {
    await open("simple", [mcq("q0"), { ...newQuestion("multipleChoice"), examQuestionId: "q1" }], "q1");
    const text = within(card("q1")).getByRole("textbox", { name: "نص السؤال" }), target = button("q1", "إرفاق كود"), error = () => card("q1").querySelector(".eb-field-error");
    await act(async () => { fireEvent.mouseDown(target); fireEvent.blur(text); }); await settle();
    expect(error()).toBeNull();
    await act(async () => { fireEvent.mouseUp(target); }); await settle();
    expect(error()?.textContent).toContain("اكتب نص السؤال");
  });
  it("moving and deleting options keeps the correct answer on its option", async () => {
    await open("simple", [mcq("q1")], "q1");
    const right = () => { const q = qs()[0]; return (q.options as { text: string }[])[(q.answer as { correctOptionIndex: number }).correctOptionIndex].text; };
    await click(button("q1", "نقل الخيار 2 للأعلى")); expect(qs()[0].options!.map(o => o.text)).toEqual(["ب", "أ", "ج"]); expect(right()).toBe("ب");
    await click(button("q1", "نقل الخيار 2 للأسفل")); expect(right()).toBe("ب");
    await click(button("q1", "حذف الخيار 3")); expect(right()).toBe("ب");
  });
});

describe("ES4 — a change of type says what is lost", () => {
  it("names the written options and the key, what stays, and that it can be undone; cancel keeps all; one undo restores all", async () => {
    await open("simple", [mcq("q1", { codeStimulus: { language: "csharp", source: "x" } })], "q1");
    const before = qs()[0];
    await changeType("q1", "shortAnswer");
    const text = dialog()!.textContent!;
    for (const part of ["3 خيارات مكتوبة", "الإجابة الصحيحة المحددة", "الكود المرفق", "يمكنك التراجع"]) expect(text).toContain(part);
    expect(text).not.toContain("الصورة");                                     // this question has none
    await click(within(dialog()!).getByRole("button", { name: "إلغاء" }));
    expect(qs()[0]).toEqual(before);
    await changeType("q1", "shortAnswer");
    await click(within(dialog()!).getByRole("button", { name: "تغيير النوع" }));
    expect(qs()[0].presentationType).toBe("shortAnswer"); expect(qs()[0].options).toBeUndefined();
    await act(async () => { hist.current!.undo(); });
    expect(qs()[0]).toEqual(before);
  });
  const coding = newQuestion("coding");
  it.each([
    ["a true / false key set to «خطأ»", { presentationType: "trueFalse", options: undefined, answer: { correct: false } }, "«خطأ»"],
    ["the chosen programming language", { ...coding, options: undefined, coding: { ...coding.coding, allowedLanguages: ["csharp"], defaultLanguage: "csharp" } }, "لغة البرمجة المختارة (C#)"],
    ["the chosen simulation", { presentationType: "simulation", options: undefined, simulation: { packageId: "p", packageVersion: 1, packageHash: "h", runtimeVersion: 1 }, answer: {} }, "المحاكاة المختارة"]
  ])("%s is not lost silently", async (_, x, words) => {
    await open("simple", [mcq("q1", { ...x, examQuestionId: "q1", text: "نص" })], "q1");
    await changeType("q1", "multipleChoice");
    expect(dialog()?.textContent).toContain(words);
  });
  it("nothing written or chosen: no question is asked", async () => {
    await open("simple", [{ ...newQuestion("trueFalse"), examQuestionId: "q1", text: "نص" }], "q1");
    await changeType("q1", "multipleChoice");
    expect(dialog()).toBeNull(); expect(qs()[0].presentationType).toBe("multipleChoice");
  });
});
