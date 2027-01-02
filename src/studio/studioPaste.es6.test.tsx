// @vitest-environment happy-dom
//
// ES6 — «لصق أسئلة من نص»: the reader (never a guessed key, every line accounted for) and the dialog on the REAL builder with the REAL history.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useRef } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import { validateStructuredExam } from "../examQuality";
import { draftMarks, draftProblems, draftQuestion, readPastedQuestions } from "./pastedQuestions";
import type { BuilderQuestion, StructuredExam } from "../examTypes";

const SAMPLE = "ما وظيفة الراوتر؟\n- توصيل جهاز بالطاقة\n* ربط الشبكات المختلفة\n- حفظ الملفات\n- طباعة المستندات\nالعلامة: 5";
const read = (...lines: string[]) => readPastedQuestions(lines.join("\n"));
const one = (...lines: string[]) => { const r = read(...lines); expect(r.drafts).toHaveLength(1); return r.drafts[0]; };
const blocking = (d: { notes: { line: number; blocking: boolean }[] }) => d.notes.filter(n => n.blocking).map(n => n.line);

describe("ES6 — the reader", () => {
  it("reads the example of the brief", () => {
    const d = one(SAMPLE);
    expect(d).toMatchObject({ line: 1, text: "ما وظيفة الراوتر؟", marks: "5", notes: [] }); expect(draftProblems(d, "1")).toEqual([]);
    const q = draftQuestion(d, "1");
    expect(q).toMatchObject({ presentationType: "multipleChoice", marks: 5, answer: { correctOptionIndex: 1 } }); expect(q.options!.map(o => o.text)).toEqual(["توصيل جهاز بالطاقة", "ربط الشبكات المختلفة", "حفظ الملفات", "طباعة المستندات"]);
    expect(validateStructuredExam({ examId: "x", title: "ا", status: "draft", sections: [{ id: "a", title: "ا", gradingPolicy: "all", stimuli: {}, questions: [q] }] } as unknown as StructuredExam).filter(i => i.severity === "error")).toEqual([]);
  });
  it("separates questions by an empty line, by the marks line, by a number after the options, and by a line of dashes", () => {
    expect(read("س1", "- أ", "* ب", "", "س2", "- أ", "* ب").drafts.map(d => d.text)).toEqual(["س1", "س2"]);
    expect(read("الأول", "- أ", "* ب", "العلامة: 2", "الثاني", "- أ", "* ب").drafts.map(d => [d.text, d.marks])).toEqual([["الأول", "2"], ["الثاني", ""]]);
    expect(read("1. الأول", "- أ", "* ب", "٢) الثاني", "- أ", "* ب").drafts.map(d => d.text)).toEqual(["الأول", "الثاني"]);
    expect(read("الأول", "- أ", "* ب", "---", "الثاني").drafts.map(d => [d.text, d.line])).toEqual([["الأول", 1], ["الثاني", 5]]);
  });
  it("never guesses a key: no star, and two stars, leave it unset and hold the question back", () => {
    const none = one("س", "- أ", "- ب"), two = one("س", "* أ", "- ب", "* ج");
    expect(none.correct).toBeNull(); expect(draftProblems(none, "1")).toEqual(["اختر الإجابة الصحيحة."]);
    expect(two.correct).toBeNull(); expect(two.notes[0].message).toContain("2، 4"); expect(draftProblems(two, "1")).toEqual(["اختر الإجابة الصحيحة."]);
  });
  it("code and device output between ``` stay as written: their stars and dashes are not options", () => {
    const code = one("ماذا يطبع البرنامج؟", "```csharp", "/*", " * note", " */", "- x", "", "    int a = 2 * 3;", "```", "- 5", "* 6");
    expect(code.code).toEqual({ language: "csharp", source: "/*\n * note\n */\n- x\n\n    int a = 2 * 3;" }); expect(code.options.map(o => o.text)).toEqual(["5", "6"]); expect(code.text).toBe("ماذا يطبع البرنامج؟");
    expect(draftQuestion(code, "1").codeStimulus).toEqual(code.code);
    const cli = one("أي مسار افتراضي؟", "```", "S* 0.0.0.0/0", "* 10.0.0.1", "- down", "العلامة: 9", "```", "* الأول", "- الثاني");
    expect(cli).toMatchObject({ text: "أي مسار افتراضي؟\nS* 0.0.0.0/0\n* 10.0.0.1\n- down\nالعلامة: 9", code: null, marks: "" }); expect(cli.options).toHaveLength(2);
    expect(one("```", "  1. indented", "```", "نص").text).toBe("  1. indented\nنص");
  });
  it("a sign inside a line, a sign of code, or one written with a backslash is text", () => {
    expect(one("ما ناتج 2 * 3 - 1؟", "- a * b", "* *p", "- --no-shutdown").options.map(o => o.text)).toEqual(["a * b", "*p", "--no-shutdown"]);
    expect(one("نص", "\\* ليس بديلًا", "\\- ولا هذا")).toMatchObject({ text: "نص\n* ليس بديلًا\n- ولا هذا", options: [] });
    const near = one("نص", "-Xmx512", "    * مزاح"); expect(near.options).toEqual([]); expect(near.notes.map(n => [n.line, n.blocking])).toEqual([[2, false], [3, false]]);
    expect(one("نص", "*صحيح", "-خطأ")).toMatchObject({ options: [{ text: "صحيح" }, { text: "خطأ" }] }); expect(one("*مهم* نص").text).toBe("*مهم* نص");
  });
  it("a line it cannot place is reported with its number and words, and holds the question back", () => {
    const d = one("س", "- أ", "* ب", "تابع للبديل", "- ج");
    expect(d.notes).toMatchObject([{ line: 4, text: "تابع للبديل", blocking: true }]); expect(d.options).toHaveLength(3); expect(draftProblems(d, "1")).toEqual(["سطر لم يُقرأ: انقله إلى مكانه أو تجاهله."]);
    expect(read("العلامة: 3", "س").notes).toMatchObject([{ line: 1, blocking: true }]);
    expect(blocking(one("س", "- أ", "* ب", "العلامة: 3", "- ج"))).toEqual([5]); expect(blocking(one("س", "العلامة: 3", "العلامة: 4"))).toEqual([3]); expect(blocking(one("س", "العلامة:"))).toEqual([2]);
    const open = one("س", "```java", "int a;", "- أ"); expect(open.notes).toMatchObject([{ line: 2, text: "```java\nint a;\n- أ", blocking: true }]);
    expect(blocking(one("س", "- أ", "* ب", "```java", "int a;", "```"))).toEqual([4]); expect(blocking(one("س", "```java", "a", "```", "```java", "b", "```"))).toEqual([5]);
    expect(one("س", "أ) واحد", "ب) اثنان").notes[0].message).toContain("بحروف"); expect(one("1. س", "2. ص").notes).toMatchObject([{ line: 2, blocking: false }]);
  });
  it("no word of the text is lost: it is in the question or in a note", () => {
    const text = "w1\nw2 w3\n- w4\n* w5\nw6\nالعلامة: w7\n- w8\nالعلامة: w9\n\n```zz\nw10\n```\n* w11\n* w12\n```java\nw13", seen = JSON.stringify(readPastedQuestions(text));
    for (let i = 1; i <= 13; i += 1) expect(seen, "w" + i).toMatch(new RegExp("w" + i + "\\b"));
  });
  it("checks the options and the marks", () => {
    expect(draftProblems(one("س", "- أ", "*", "- أ"), "1")).toEqual(["البديل 2 فارغ.", "البديل 3 مكرر."]); expect(draftProblems(one("س", "* أ"), "1")[0]).toContain("بديل واحد");
    expect(draftProblems(one("س", "- Show", "* show"), "1")).toEqual([]);                          // a command is not its other spelling
    expect(draftProblems(one("- أ", "* ب"), "1")).toEqual(["اكتب نص السؤال."]);
    for (const [raw, n] of [["٥", 5], ["2.5", 2.5], ["٢٫٥", 2.5], ["5 علامات", 5], ["0", null], ["-3", null], ["خمسة", null], ["1,000", null]] as const) expect(draftMarks(raw, "1"), raw).toBe(n);
    expect(draftProblems(one("س", "العلامة: خمسة"), "1")[0]).toContain("خمسة"); expect(draftMarks("", "3")).toBe(3); expect(draftProblems(one("س"), "0")).toHaveLength(1);
    expect(draftQuestion(one("اشرح"), "3")).toMatchObject({ presentationType: "shortAnswer", marks: 3, text: "اشرح" });
  });
  it("reads a text from Word: bullets, non-breaking spaces, direction marks and Windows line ends", () => {
    expect(one("\u200fس\r\n•\tأ\r\n\u200f*\u00a0ب\r\nالعلامه : ٣\r\n")).toMatchObject({ text: "س", options: [{ text: "أ" }, { text: "ب" }], marks: "٣" });
  });
});

const exam = (): StructuredExam => ({ examId: "E6", title: "امتحان", status: "draft", sections: ["a", "b"].map(id => ({ id, title: "قسم " + id, gradingPolicy: "all", stimuli: {}, questions: ["1", "2"].map(n => ({ examQuestionId: id + n, presentationType: "multipleChoice", marks: 5, text: id + n, options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 } })) })) } as unknown as StructuredExam);
const hist: { current: ReturnType<typeof useStructuredExamHistory> | null } = { current: null };
function Host({ initial, layout }: { initial: StructuredExam; layout: "studio" | "classic" }) {
  const h = useStructuredExamHistory();
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(initial, "saved", null); } }, [h, initial]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout={layout} onLayoutChange={() => {}} onSave={() => {}} saveState={examSaveState(h.history, false)} backupStorage={null} />;
}
beforeAll(async () => { await Promise.all([import("./StudioWorkspace"), import("./PasteQuestionsDialog")]); });
beforeEach(() => { window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const settle = (ms = 20) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const type = (el: Element, value: string) => act(async () => { fireEvent.change(el, { target: { value } }); });
const ids = (s = 0) => (hist.current!.present!.sections![s].questions as unknown as BuilderQuestion[]).map(q => q.text);
const card = (id: string) => document.getElementById("sb-q-" + id) as HTMLElement;
const mount = async () => { render(<Host initial={exam()} layout="studio" />); await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle(); await click(card("a1").querySelector(".st-card-cover")!); };
const dialog = () => screen.findByRole("dialog", { name: "لصق أسئلة من نص" });
const openFromMenu = async () => { await click(screen.getByRole("button", { name: "إضافة أسئلة" })); await click(await screen.findByRole("button", { name: /لصق أسئلة من نص/ })); return dialog(); };
const preview = async (d: HTMLElement, text: string) => { await type(within(d).getByRole("textbox", { name: "نص الأسئلة" }), text); await click(within(d).getByRole("button", { name: "معاينة الأسئلة" })); };
const addButton = (d: HTMLElement) => within(d).getByRole("button", { name: /^إضافة(?! بديل)/ }) as HTMLButtonElement;
const TWO = SAMPLE + "\n\nاشرح عمل المبدّل.\nالعلامة: 3";

describe("ES6 — the dialog in the builder", () => {
  it("adds the whole group after the open question in one step, opens the last one, and one «تراجع» removes it; nothing leaves the browser", async () => {
    const fetched = vi.fn(); vi.stubGlobal("fetch", fetched);
    await mount(); const before = hist.current!.present, d = await openFromMenu();
    await preview(d, TWO);
    expect(hist.current!.present).toBe(before); expect(addButton(d).textContent).toBe("إضافة سؤالين");
    await click(addButton(d));
    expect(screen.queryByRole("dialog")).toBeNull(); expect(ids()).toEqual(["a1", "ما وظيفة الراوتر؟", "اشرح عمل المبدّل.", "a2"]);
    expect(document.querySelector(".st-card.is-active")!.id).toBe("sb-q-" + (hist.current!.present!.sections![0].questions[2] as unknown as BuilderQuestion).examQuestionId);
    act(() => hist.current!.undo()); expect(hist.current!.present).toEqual(before); expect(hist.current!.canUndo).toBe(false);
    expect(fetched).not.toHaveBeenCalled();
  });
  it("the section and its place are shown, and another section can be chosen", async () => {
    await mount(); const d = await openFromMenu(); await preview(d, TWO);
    const where = () => d.querySelector("[data-insert-destination]")!.textContent!;
    const first = where(); expect(first).toMatch(/^ستُضاف الأسئلة /);
    await type(within(d).getByRole("combobox", { name: "القسم" }), "b"); expect(where()).not.toBe(first);
    await click(addButton(d)); expect(ids(0)).toEqual(["a1", "a2"]); expect(ids(1)).toEqual(["b1", "b2", "ما وظيفة الراوتر؟", "اشرح عمل المبدّل."]);
  });
  it("a question with a problem holds the insertion until it is corrected in the preview", async () => {
    await mount(); const d = await openFromMenu(); await preview(d, "س\n- أ\n- أ\nسطر\nالعلامة: كثير");
    expect(addButton(d).disabled).toBe(true); expect(d.querySelectorAll(".pq-problems li")).toHaveLength(4);
    await type(within(d).getByRole("textbox", { name: "البديل 2 في السؤال 1" }), "ب"); await click(within(d).getByRole("radio", { name: "البديل 2 هو الصحيح في السؤال 1" }));
    await type(within(d).getByRole("textbox", { name: "علامة السؤال 1" }), "٤"); expect(addButton(d).disabled).toBe(true);
    await click(within(d).getByRole("button", { name: "تجاهل السطر 4" })); expect(addButton(d).disabled).toBe(false);
    await click(addButton(d)); expect((hist.current!.present!.sections![0].questions as unknown as BuilderQuestion[])[1]).toMatchObject({ text: "س", marks: 4, options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 1 } });
  });
  it("removing the correct option unsets the key; a question can be left out; a line before every question is dealt with first", async () => {
    await mount(); const d = await openFromMenu(); await preview(d, "العلامة: 1\n" + TWO);
    expect(addButton(d).disabled).toBe(true); await click(within(d).getByRole("button", { name: "تجاهل السطر 1" })); expect(addButton(d).disabled).toBe(false);
    await click(within(d).getByRole("button", { name: "حذف البديل 2 من السؤال 1" })); expect(d.textContent).toContain("اختر الإجابة الصحيحة."); expect(addButton(d).disabled).toBe(true);
    await click(within(d).getByRole("checkbox", { name: "السؤال 1" })); await click(addButton(d)); expect(ids()).toEqual(["a1", "اشرح عمل المبدّل.", "a2"]);
  });
  it("closing adds nothing; once the preview was edited it asks first, and the text is kept when going back", async () => {
    await mount(); const before = hist.current!.present; let d = await openFromMenu(); await preview(d, TWO);
    await click(within(d).getByRole("button", { name: "العودة إلى النص" })); expect((within(d).getByRole("textbox", { name: "نص الأسئلة" }) as HTMLTextAreaElement).value).toBe(TWO);
    await click(within(d).getByRole("button", { name: "إلغاء" })); expect(screen.queryByRole("dialog")).toBeNull();
    d = await openFromMenu(); await preview(d, TWO); await type(within(d).getByRole("textbox", { name: "نص السؤال 1" }), "غيره");
    await click(within(d).getByRole("button", { name: "إلغاء" })); await click(await screen.findByRole("button", { name: "متابعة التعديل" })); expect((within(d).getByRole("textbox", { name: "نص السؤال 1" }) as HTMLTextAreaElement).value).toBe("غيره");
    await click(within(d).getByRole("button", { name: "إلغاء" })); await click(await screen.findByRole("button", { name: "إغلاق" })); expect(screen.queryByRole("dialog")).toBeNull();
    expect(hist.current!.present).toBe(before); expect(hist.current!.canUndo).toBe(false);
  });
  it("the place being deleted meanwhile refuses the group and keeps the preview", async () => {
    await mount(); const d = await openFromMenu(); await preview(d, TWO);
    const stale = hist.current!; await act(async () => { stale.update(p => ({ ...p, sections: p.sections!.map(s => ({ ...s, questions: [] })) } as StructuredExam)); fireEvent.click(addButton(d)); }); await settle();
    expect(ids()).toEqual([]); expect(within(d).getByRole("alert").textContent).toContain("لم يعد في مكانه"); expect(addButton(d)).toBeTruthy();
  });
  it("«+» between two questions offers it and the group goes exactly there", async () => {
    await mount(); await click(screen.getByRole("button", { name: "إضافة سؤال في الموضع 2 من القسم 2" }));
    await click(within(document.querySelector<HTMLElement>('[data-insert="b:1"]')!).getByRole("button", { name: /لصق أسئلة من نص/ }));
    const d = await dialog(); await preview(d, TWO); await click(addButton(d));
    expect(ids(0)).toEqual(["a1", "a2"]); expect(ids(1)).toEqual(["b1", "ما وظيفة الراوتر؟", "اشرح عمل المبدّل.", "b2"]);
  });
  it("too long a text, and more questions than one group may hold, are refused in words", async () => {
    await mount(); const d = await openFromMenu(); await preview(d, "س".repeat(100_001)); expect(within(d).getByRole("alert").textContent).toContain("أطول من الحد"); expect(d.querySelector(".pq-list")).toBeNull();
    await preview(d, Array.from({ length: 51 }, (_, i) => "اشرح " + i).join("\n\n")); expect(addButton(d).disabled).toBe(true); expect(d.querySelector(".pq-state")!.textContent).toContain("الحد الأقصى 50");
    await click(within(d).getByRole("checkbox", { name: "السؤال 51" })); expect(addButton(d).disabled).toBe(false);
  });
  it("the classic layout does not offer it", async () => {
    render(<Host initial={exam()} layout="classic" />); await settle(50);
    for (const b of screen.queryAllByRole("button", { name: /إضافة أسئلة/ })) await click(b);
    expect(screen.queryByText("لصق أسئلة من نص")).toBeNull();
  });
});
