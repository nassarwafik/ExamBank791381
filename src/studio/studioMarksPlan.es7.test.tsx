// @vitest-environment happy-dom
//
// ES7 — «توزيع العلامات»: the plan (exact, never above or below what was asked, never against a section's or a part's rule), the dialog on the REAL
// builder with the REAL history, the group mark on questions whose marks come from their parts, and the ready ways to start.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useRef } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import MarksPlanDialog from "./MarksPlanDialog";
import StudioExamsHome from "./StudioExamsHome";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import { computeTotalMarks, newQuestion, SECTION_PRESETS } from "../examBuilderState";
import { validateStructuredExam } from "../examQuality";
import { bulkSetMarks } from "../structuredExamProductivity";
import { applyMarks, currentMarks, firstScope, planMarks, type MarksRequest } from "./marksPlan";
import type { BuilderQuestion, BuilderSection, StructuredExam } from "../examTypes";

const q = (id: string, marks = 5, x: object = {}) => ({ examQuestionId: id, presentationType: "multipleChoice", marks, text: "نص " + id, options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 }, ...x }) as unknown as BuilderQuestion;
const short = (id: string, marks = 5) => q(id, marks, { presentationType: "shortAnswer", options: undefined, answer: {} });
const parts = (id: string, marks: (number | undefined)[], own = marks.reduce<number>((a, m) => a + (m ?? 0), 0)) => q(id, own, { presentationType: "compound", options: undefined, answer: undefined, parts: marks.map((m, i) => ({ id: id + "-" + i, type: "shortAnswer", text: "بند", marks: m, answer: {} })) });
const sec = (id: string, questions: BuilderQuestion[], x: object = {}) => ({ id, title: "قسم " + id, gradingPolicy: "all", maxMarks: null, requiredAnswers: null, answerUnit: "question", stimuli: {}, questions, ...x }) as unknown as BuilderSection;
const ex = (...sections: BuilderSection[]) => ({ examId: "E7", title: "امتحان", status: "draft", sections }) as unknown as StructuredExam;
const ask = (x: Partial<MarksRequest> = {}): MarksRequest => ({ scope: "", total: 100, mode: "equal", shares: {}, pinned: new Set(), step: 0.5, ...x });
const many = (n: number, p = "q") => Array.from({ length: n }, (_, i) => q(p + i));
const after = (e: StructuredExam, r: MarksRequest) => { const p = planMarks(e, r); return { p, marks: p.rows.map(x => x.after), total: computeTotalMarks({ ...e, sections: applyMarks(e.sections, p.changes) }) }; };

describe("ES7 — the plan", () => {
  it("shares the total equally; what does not divide goes to the first questions and is explained", () => {
    expect(after(ex(sec("a", many(4))), ask()).marks).toEqual([25, 25, 25, 25]);
    const r = after(ex(sec("a", many(7))), ask());
    expect(r.marks).toEqual([14.5, 14.5, 14.5, 14.5, 14, 14, 14]); expect(r.total).toBe(100); expect(r.p.remaining).toBe(0);
    expect(r.p.notes[0]).toContain("لا ينقسم 100 بالتساوي على 7 أسئلة"); expect(r.p.notes[0]).toContain("(4) 14.5"); expect(r.p.problems).toEqual([]);
  });
  it("is exact for every size, step and total: the official total is what was asked, every question gets a whole step", () => {
    for (const step of [1, 0.5, 0.25] as const) for (let n = 1; n <= 23; n += 1) for (const total of [30, 45.5, 60.25, 73]) {
      const r = after(ex(sec("a", many(n))), ask({ step, total }));
      if (Number.isInteger(total / step) && total / step >= n) { expect(r.p.problems).toEqual([]); expect(r.total).toBe(total); expect(r.marks.every(m => m > 0 && Number.isInteger(m / step))).toBe(true); expect(Math.max(...r.marks) - Math.min(...r.marks)).toBeLessThanOrEqual(step); }
      else expect(r.p.problems.length, n + "/" + total + "/" + step).toBe(1);
    }
  });
  it("starts from what the exam is worth, never from 100", () => { const e = ex(sec("a", many(3)), sec("b", many(20, "b"), { gradingPolicy: "capScore", maxMarks: 40 })); expect(currentMarks(e, "")).toBe(55); expect(currentMarks(e, "b")).toBe(100); expect(firstScope(e)).toBe("");
    const capped = ex(sec("a", []), sec("b", many(2), { gradingPolicy: "capScore", maxMarks: 40 })); expect(firstScope(capped)).toBe("b"); expect(currentMarks(capped, "b")).toBe(40); });
  it("a pinned question keeps its marks and the others take the rest", () => {
    const r = after(ex(sec("a", [q("x", 7), ...many(3)])), ask({ total: 40, pinned: new Set(["x"]), step: 1 }));
    expect(r.marks).toEqual([7, 11, 11, 11]); expect(r.total).toBe(40); expect(r.p.fixed).toBe(7); expect(r.p.changes.has("x")).toBe(false);
    expect(planMarks(ex(sec("a", [q("x", 7), q("y", 7)])), ask({ total: 15, pinned: new Set(["x", "y"]) })).problems[0]).toContain("بمقدار 1");
    expect(planMarks(ex(sec("a", [q("x", 0), q("y")])), ask({ pinned: new Set(["x"]) })).problems[0]).toContain("ليست أكبر من صفر");
  });
  it("refuses a total that cannot be shared out, in words, and changes nothing silently", () => {
    const e = ex(sec("a", many(5)));
    expect(planMarks(e, ask({ total: 2 })).problems[0]).toContain("لا يكفي"); expect(planMarks(e, ask({ total: 10.25 })).problems[0]).toContain("بأجزاء 0.5");
    for (const total of [null, 0, -3, Number.NaN, 10.0005]) expect(planMarks(e, ask({ total })).problems.length, String(total)).toBeGreaterThan(0);
    expect(planMarks(e, ask({ total: 10.0004 })).problems).toEqual(["اكتب المجموع المطلوب رقمًا أكبر من صفر."]); expect(after(e, ask({ total: 2.5 })).marks).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]);
    expect(planMarks(ex(sec("a", [])), ask()).problems[0]).toContain("لا توجد أسئلة");
  });
  it("by section and by type: a written share is the group's own total, the empty ones take the rest", () => {
    const e = ex(sec("a", [q("x", 5), short("y")]), sec("b", [q("z"), short("w"), short("v")]));
    const s = after(e, ask({ mode: "section", shares: { a: 40 } })); expect(s.marks).toEqual([20, 20, 20, 20, 20]); expect(s.p.groups.map(g => g.total)).toEqual([40, 60]);
    const t = after(e, ask({ mode: "type", shares: { shortAnswer: 60 } })); expect(t.marks).toEqual([20, 20, 20, 20, 20]);
    expect(after(e, ask({ mode: "type", shares: { multipleChoice: 10 }, pinned: new Set(["x"]) })).marks).toEqual([5, 30, 5, 30, 30]);      // the share holds its pinned question
    const over = planMarks(e, ask({ mode: "section", shares: { a: 40, b: 50 } })); expect(over.remaining).toBe(10); expect(over.problems[0]).toContain("بقي 10"); expect(planMarks(e, ask({ mode: "section", shares: { a: 60, b: 50 } })).problems[0]).toContain("أكثر من المطلوب بمقدار 10");
    expect(after(e, ask({ mode: "section", shares: { a: 40, b: 60 } })).total).toBe(100); expect(planMarks(e, ask({ mode: "section", shares: { a: null } })).problems[0]).toContain("رقمًا أكبر من صفر");
  });
  it("a section with a maximum counts as it is and its questions are left alone", () => {
    const e = ex(sec("a", many(4)), sec("b", many(20, "b"), { gradingPolicy: "capScore", maxMarks: 60 })), r = after(e, ask());
    expect(r.marks).toEqual([10, 10, 10, 10]); expect(r.total).toBe(100); expect([...r.p.changes.keys()].every(k => k.startsWith("q"))).toBe(true); expect(r.p.capped).toEqual([{ index: 1, title: "قسم b", max: 60 }]);
    expect(planMarks(e, ask({ total: 60 })).problems[0]).toContain("تأخذ 60"); expect(planMarks(ex(sec("a", many(2)), sec("b", many(2, "b"), { gradingPolicy: "capScore" })), ask()).problems[0]).toContain("العلامة القصوى للقسم أولًا");
  });
  it("inside a section with a maximum: below it is refused, above it is said", () => {
    const e = ex(sec("b", many(4), { gradingPolicy: "capScore", maxMarks: 60 }));
    expect(planMarks(e, ask({ scope: "b", total: 50 })).problems[0]).toContain("سقف القسم 60"); const exactly = after(e, ask({ scope: "b", total: 60 })); expect(exactly.marks).toEqual([15, 15, 15, 15]); expect(exactly.p.notes).toEqual([]);
    const over = after(e, ask({ scope: "b", total: 80 })); expect(over.p.problems).toEqual([]); expect(over.p.notes.at(-1)).toContain("أكثر من 60"); expect(over.total).toBe(60);
  });
  it("optional questions: every answer carries maximum ÷ required, or the plan is refused", () => {
    const e = (x: object, qs = many(6)) => ex(sec("o", qs, { gradingPolicy: "firstNAnswered", requiredAnswers: 4, maxMarks: 40, ...x })), plan = (x: object, r: Partial<MarksRequest> = {}, qs?: BuilderQuestion[]) => planMarks(e(x, qs), ask({ scope: "o", ...r }));
    expect(plan({}).rows.map(x => x.after)).toEqual([10, 10, 10, 10, 10, 10]); expect(plan({}).notes[0]).toContain("40 ÷ 4 = 10"); expect(plan({}).after).toBe(40);
    expect(plan({ requiredAnswers: 3 }).problems[0]).toContain("لا تنقسم"); expect(plan({ requiredAnswers: 7 }).problems[0]).toContain("وفيه 6 فقط"); expect(plan({ requiredAnswers: null }).problems[0]).toContain("عدد الإجابات"); expect(plan({ maxMarks: 9, requiredAnswers: 4 }).problems[0]).toContain("بأجزاء 0.5"); expect(plan({ maxMarks: 9 }, { step: 0.25 }).problems).toEqual([]); expect(plan({ maxMarks: 10.001 }).problems[0]).toContain("لا تنقسم");
    expect(plan({}, { pinned: new Set(["q0"]) }).problems[0]).toContain("مثبّت على 5");
    const byPart = plan({ answerUnit: "part" }, {}, [parts("c", [undefined, undefined], 3), parts("d", [10, 10]), q("e")]); expect(byPart.problems).toEqual([]); expect(byPart.rows.map(x => x.after)).toEqual([20, 20, 10]);
    expect(plan({ answerUnit: "part" }, {}, [parts("d", [10, 5]), q("e"), q("f"), q("g")]).problems[0]).toContain("علاماته من أجزائه");
  });
  it("marks that come from parts are never changed; a compound question without them is", () => {
    const composite = { ...newQuestion("composite"), examQuestionId: "k", marks: 10 } as BuilderQuestion, e = ex(sec("a", [parts("c", [4, 6]), parts("m", [4, undefined], 10), composite, parts("u", [undefined, undefined], 3), q("z")]));
    const r = planMarks(e, ask()); expect(r.rows.map(x => x.fixed)).toEqual(["parts", "parts", "parts", "", ""]); expect([...r.changes.keys()]).toEqual(["u", "z"]); expect(r.after).toBe(100);
  });
});

describe("ES7 — one mark for the selected questions", () => {
  it("leaves a composite question alone: a mark of its own would contradict its parts and block finalization", () => {
    const composite = newQuestion("composite"), e = ex(sec("a", [composite, parts("c", [4, 6]), q("z")])), errors = (x: StructuredExam) => validateStructuredExam(x).filter(i => /MARKS/.test(i.code)).length;
    const next = { ...e, sections: bulkSetMarks(e.sections, [composite.examQuestionId, "c", "z"], 3) };
    expect(errors(next)).toBe(errors(e)); expect(next.sections[0].questions[0]).toBe(composite); expect(next.sections[0].questions.map(x => x.marks).slice(1)).toEqual([10, 3]);
  });
});

const hist: { current: ReturnType<typeof useStructuredExamHistory> | null } = { current: null };
function Host({ initial, layout }: { initial: StructuredExam; layout: "studio" | "classic" }) {
  const h = useStructuredExamHistory();
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(initial, "saved", null); } }, [h, initial]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout={layout} onLayoutChange={() => {}} onSave={() => {}} saveState={examSaveState(h.history, false)} backupStorage={null} />;
}
beforeAll(async () => { await Promise.all([import("./StudioWorkspace"), import("./MarksPlanDialog")]); });
beforeEach(() => { window.matchMedia = ((m: string) => ({ matches: false, media: m, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const settle = (ms = 20) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const type = (el: Element, value: string) => act(async () => { fireEvent.change(el, { target: { value } }); });
const marks = () => hist.current!.present!.sections!.flatMap(s => s.questions.map(x => x.marks));
const mount = async (e: StructuredExam) => { render(<Host initial={e} layout="studio" />); await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle(); };
const open = async () => { await click(screen.getAllByRole("button", { name: "توزيع العلامات" })[0]); return screen.findByRole("dialog", { name: "توزيع العلامات" }); };
const applyButton = (d: HTMLElement) => within(d).getByRole("button", { name: /^تطبيق/ }) as HTMLButtonElement;
const row = (d: HTMLElement, id: string) => [...d.querySelectorAll(`[data-marks-row="${id}"] td`)].slice(0, 2).map(x => x.textContent);

describe("ES7 — the dialog in the builder", () => {
  it("shows before and after, changes nothing until it is applied, and one «تراجع» brings every mark back", async () => {
    await mount(ex(sec("a", many(3)))); const before = hist.current!.present, d = await open();
    expect((within(d).getByRole("textbox", { name: "المجموع المطلوب" }) as HTMLInputElement).value).toBe("15"); expect(applyButton(d).disabled).toBe(true);
    await type(within(d).getByRole("textbox", { name: "المجموع المطلوب" }), "٣١"); await click(within(d).getByRole("checkbox", { name: "تثبيت علامة السؤال 1" }));
    expect(row(d, "q0")).toEqual(["5", "5"]); expect(row(d, "q1")).toEqual(["5", "13"]); expect(hist.current!.present).toBe(before); expect(d.textContent).toContain("15 ← 31");
    await click(applyButton(d)); expect(screen.queryByRole("dialog")).toBeNull(); expect(marks()).toEqual([5, 13, 13]);
    act(() => hist.current!.undo()); expect(hist.current!.present).toEqual(before); expect(hist.current!.canUndo).toBe(false);
  });
  it("an impossible plan shows no «بعد» and cannot be applied; closing changes nothing", async () => {
    await mount(ex(sec("a", many(3)))); const before = hist.current!.present, d = await open();
    await type(within(d).getByRole("textbox", { name: "المجموع المطلوب" }), "1"); expect(row(d, "q0")).toEqual(["5", "—"]); expect(applyButton(d).disabled).toBe(true); expect(within(d).getByRole("alert").textContent).toContain("لا يكفي");
    await click(within(d).getByRole("button", { name: "إلغاء" })); expect(hist.current!.present).toBe(before);
  });
  it("one section, by type, with a share", async () => {
    await mount(ex(sec("a", [q("x"), short("y"), short("z")]), sec("b", many(2, "b")))); const d = await open();
    await type(within(d).getByRole("combobox", { name: "ما يُوزَّع" }), "a"); await type(within(d).getByRole("textbox", { name: "المجموع المطلوب" }), "50"); expect(within(d).queryByRole("radio", { name: "حسب القسم" })).toBeNull();
    await click(within(d).getByRole("radio", { name: "حسب نوع السؤال" })); await type(within(d).getByRole("textbox", { name: /^اختيار من متعدد/ }), "10"); await click(applyButton(d)); expect(marks()).toEqual([10, 20, 20, 5, 5]);
  });
  it("a plan that is impossible in one group is not applied for the others", async () => {
    await mount(ex(sec("a", many(2)), sec("b", many(3, "b")))); const d = await open(); await click(within(d).getByRole("radio", { name: "حسب القسم" }));
    await type(within(d).getByRole("textbox", { name: /^قسم a/ }), "24.5"); expect(within(d).getByRole("alert").textContent).toContain("لا يكفي"); expect(applyButton(d).disabled).toBe(true);
  });
  it("a refused plan keeps the dialog open and says that nothing was applied", async () => {
    const onClose = vi.fn(), onApply = vi.fn(() => "stale" as const); render(<MarksPlanDialog exam={ex(sec("a", many(2)))} onClose={onClose} onApply={onApply} />); const d = screen.getByRole("dialog");
    await type(within(d).getByRole("textbox", { name: "المجموع المطلوب" }), "30"); await click(applyButton(d)); expect(onApply).toHaveBeenCalledTimes(1); expect(onClose).not.toHaveBeenCalled(); expect(within(d).getByRole("alert").textContent).toContain("لم يُطبَّق شيء".replace("لم", "ولم"));
  });
  it("questions changed in the same moment: nothing is applied", async () => {
    await mount(ex(sec("a", many(2)))); const d = await open(); await type(within(d).getByRole("textbox", { name: "المجموع المطلوب" }), "30");
    const h = hist.current!; await act(async () => { h.update(p => ({ ...p, sections: p.sections!.map(s => ({ ...s, questions: s.questions.slice(1) })) } as StructuredExam)); fireEvent.click(applyButton(d)); }); await settle();
    expect(marks()).toEqual([5]);
  });
  it("«تحديد كل الأسئلة» brings the group bar; its mark skips a question made of parts and says so", async () => {
    await mount(ex(sec("a", [q("x"), parts("c", [4, 6])]))); await click(screen.getAllByRole("button", { name: "تحديد كل الأسئلة" })[0]);
    const bar = screen.getByRole("region", { name: "إجراءات الأسئلة المحددة" }); expect(bar.textContent).toContain("2 أسئلة محددة");
    await type(within(bar).getByLabelText("العلامة الجديدة"), "8"); await click(within(bar).getByRole("button", { name: "تعيين العلامة" })); expect(marks()).toEqual([8, 10]); expect(document.querySelector(".eb-toast")!.textContent).toContain("مجموع علامات أجزائه");
  });
  it("an exam without questions offers neither", async () => { await mount(ex(sec("a", []))); expect(document.querySelector(".st-marks-tools")).toBeNull(); });
});

describe("ES7 — ready ways to start", () => {
  it("each makes a new empty draft with its sections; the networks one takes the existing 2026 rules as they are", async () => {
    const made: StructuredExam[] = []; render(<StudioExamsHome exams={[]} loading={false} onRefresh={() => {}} onOpen={() => {}} onDelete={() => {}} onCreateBlank={() => {}} onQuickStart={x => made.push(x)} />);
    for (const b of within(screen.getByRole("group", { name: "بدايات جاهزة" })).getAllByRole("button")) await click(b);
    expect(made.map(x => [x.title, x.status, x.sections.length, x.sections.flatMap(s => s.questions).length])).toEqual([["امتحان قصير", "draft", 1, 0], ["امتحان شبكات", "draft", 2, 0], ["امتحان C#", "draft", 2, 0], ["تدريب", "draft", 2, 0]]);
    expect(new Set([...made.map(x => x.examId), ...made.flatMap(x => x.sections.map(s => s.id))]).size).toBe(11);
    expect(made[1].sections.map((s, i) => ({ ...s, ...SECTION_PRESETS[i].apply() }))).toEqual(made[1].sections); expect(made[1].sections.map(s => s.maxMarks)).toEqual([60, 40]);
  });
});
