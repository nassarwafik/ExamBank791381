// @vitest-environment happy-dom
//
// ES2 — the simple and the professional view of the REAL builder with the REAL history hook: who starts in which, what each shows, and that
// switching changes the presentation only (the open card, its live fields, the selection, the history and every stored field stay).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useRef, useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import StudioExamsHome from "./StudioExamsHome";
import type { HomeExam } from "./studioHome";
import { STUDIO_EXPERIMENTAL_KEY, STUDIO_LAYOUT_KEY, STUDIO_VIEW_KEY, readStudioView, writeStudioView } from "./studioPreference";
import type { StructuredExam } from "../examTypes";

const tf = (id: string, marks: number, x: object = {}) => ({ examQuestionId: id, presentationType: "trueFalse", marks, text: "عبارة " + id, answer: { correct: true }, ...x });
// what an earlier, professional session left on a question: none of it has a field in the simple view
const ADVANCED = { displayNumber: "3ب", groupId: "g1", assessmentMeta: { cognitiveLevel: "تطبيق", topicIds: ["t1"] }, code: { language: "csharp", text: "int x = 1;" }, activity: { type: "custom", version: 7 }, fromTheFuture: { keep: [1, 2] } };
const exam = (): StructuredExam => ({ examId: "E2", title: "شبكات", status: "draft", sections: [
  { id: "a", title: "أساسيات", gradingPolicy: "capScore", maxMarks: 60, stimuli: {}, questions: Array.from({ length: 7 }, (_, i) => tf("a" + (i + 1), 10)) },
  { id: "b", title: "البنى", gradingPolicy: "all", stimuli: { g1: { title: "نص", text: "مادة" } }, questions: [tf("b1", 10), tf("b2", 10), tf("b3", 10, ADVANCED), tf("b4", 10)] }
] } as unknown as StructuredExam);

const hist: { current: ReturnType<typeof useStructuredExamHistory> | null } = { current: null };
function Host() {
  const h = useStructuredExamHistory();
  const [layout, setLayout] = useState<"studio" | "classic">("studio");
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(exam(), "saved"); } }, [h]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return (
    <div className="structured-builder-overlay" role="dialog" aria-modal="true" aria-labelledby="sb-builder-title">
      <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout={layout} onLayoutChange={setLayout} onSave={() => {}} saveState="saved" />
    </div>
  );
}
const forget = () => [STUDIO_VIEW_KEY, STUDIO_LAYOUT_KEY, STUDIO_EXPERIMENTAL_KEY].forEach(k => localStorage.removeItem(k));
beforeEach(() => {
  forget();
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); forget(); });

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 20)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const open = async (view?: "simple" | "pro") => { if (view) writeStudioView(view); render(<Host />); await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle(); };
const card = (id: string) => document.getElementById("sb-q-" + id) as HTMLElement;
const edit = (id: string) => click(card(id).querySelector(".st-card-cover")!);
const more = () => click(screen.getByRole("button", { name: /أدوات الامتحان$/ }));
const switchView = async () => { await more(); await click(document.querySelector('.eb-menu-panel [data-action="view"]')!); };
const ids = () => hist.current!.present!.sections!.map(s => s.questions.map(q => q.examQuestionId));
const tree = () => screen.queryByRole("tree", { name: "الأقسام والأسئلة" });
const panel = () => document.querySelector(".st-body .st-inspector");

describe("ES2 — who starts in which view", () => {
  const saved = [{ blobName: "b", examId: "x", title: "محفوظ", savedAt: "2026-01-01", questionCount: 1, totalMarks: 1, kind: "structured", status: "draft" }] as unknown as HomeExam[];
  const START: HomeExam[] = [];
  const Home = ({ exams, loading }: { exams: HomeExam[]; loading: boolean }) => <StudioExamsHome exams={exams} loading={loading} onRefresh={() => {}} onOpen={() => {}} onDelete={() => {}} onCreateBlank={() => {}} />;
  const load = (result: HomeExam[]) => {
    const before = readStudioView();
    const v = render(<Home exams={START} loading={false} />);
    v.rerender(<Home exams={START} loading />);
    expect(readStudioView()).toBe(before);                                // still loading: nothing is decided
    v.rerender(<Home exams={result} loading={false} />);
  };
  it("a teacher whose list arrived empty starts simple, and stays so once they have exams", () => {
    load([]);
    expect(readStudioView()).toBe("simple");
    cleanup(); load(saved);
    expect(readStudioView()).toBe("simple");
  });
  it("a teacher with saved exams is not moved", () => { load(saved); expect(readStudioView()).toBeNull(); });
  it("a list that failed to load proves nothing", () => { load(START); expect(readStudioView()).toBeNull(); });
  it.each([[STUDIO_LAYOUT_KEY, "studio"], [STUDIO_LAYOUT_KEY, "classic"], [STUDIO_EXPERIMENTAL_KEY, "1"], [STUDIO_VIEW_KEY, "pro"]])("an earlier choice is respected (%s = %s)", (key, value) => {
    localStorage.setItem(key, value);
    load([]);
    expect(readStudioView()).toBe(key === STUDIO_VIEW_KEY ? "pro" : null);
  });
  it("where nothing was chosen the professional view stands, with an offer that either answer ends for good", async () => {
    await open();
    expect(tree()).not.toBeNull(); expect(panel()).not.toBeNull();
    await click(screen.getByRole("button", { name: "إبقاء العرض الحالي" }));
    expect(readStudioView()).toBe("pro");
    expect(document.querySelector("[data-view-offer]")).toBeNull(); expect(tree()).not.toBeNull();
    cleanup(); forget(); await open();
    await click(screen.getByRole("button", { name: "جرّب العرض المبسّط" }));
    expect(readStudioView()).toBe("simple"); expect(document.querySelector("[data-view-offer]")).toBeNull(); expect(tree()).toBeNull();
    cleanup(); await open();
    expect(tree()).toBeNull(); expect(document.querySelector("[data-view-offer]")).toBeNull();
  });
  it("a browser that refuses to store still switches, for this visit", async () => {
    const denied = () => { throw new Error("denied"); };
    vi.stubGlobal("localStorage", { getItem: denied, setItem: denied, removeItem: denied, key: denied, length: 0 });
    await open();
    await click(screen.getByRole("button", { name: "جرّب العرض المبسّط" }));
    expect(tree()).toBeNull(); expect(readStudioView()).toBe("simple");
    cleanup(); await open();                                              // the builder opened again in the same visit
    expect(tree()).toBeNull();
    vi.unstubAllGlobals();
    expect(localStorage.getItem(STUDIO_VIEW_KEY)).toBeNull();
    writeStudioView("pro");
  });
});

describe("ES2 — what the simple view shows", () => {
  it("the official total, the save state, add, preview and the next step; no outline or properties beside the sheet", async () => {
    await open("simple");
    expect(document.querySelector("[data-official-total]")!.textContent).toBe("المجموع المعتمد: 100");
    expect(document.querySelector(".st-crumb .st-save")).not.toBeNull();
    for (const name of ["إضافة سؤال", "معاينة الامتحان كما يراه الطالب", "متابعة إلى المراجعة", "حفظ مسودة", "تراجع"]) expect(screen.getByRole("button", { name })).toBeTruthy();
    for (const name of ["إعادة", "إضافة أسئلة", "الأوامر (Ctrl+K)"]) expect(screen.queryByRole("button", { name })).toBeNull();
    expect(tree()).toBeNull(); expect(panel()).toBeNull();
  });
  it("the outline and the properties open on demand: from the bar, from the open card, from a section", async () => {
    await open("simple");
    await click(screen.getByRole("button", { name: "هيكل الامتحان" }));
    await click(within(screen.getByRole("dialog", { name: "هيكل الامتحان" })).getByRole("treeitem", { name: /عبارة b3/ }));
    expect(screen.queryByRole("dialog", { name: "هيكل الامتحان" })).toBeNull();
    expect(card("b3").getAttribute("data-active")).toBe("true");
    await click(within(card("b3")).getByRole("button", { name: "خصائص السؤال" }));
    const props = screen.getByRole("dialog", { name: "لوحة الخصائص" });
    expect((within(props).getByLabelText("الرقم الظاهر") as HTMLInputElement).value).toBe("3ب");
    await click(within(props).getByRole("button", { name: /إغلاق/ }));
    await click(screen.getByRole("button", { name: "إعدادات القسم 1" }));
    expect(within(screen.getByRole("dialog", { name: "لوحة الخصائص" })).getByText("إعدادات القسم 1")).toBeTruthy();
  });
  it("«المزيد» holds the rest: the professional view, redo, the commands, every tool and the classic layout", async () => {
    await open("simple");
    const tools = async () => { await more(); const keys = [...document.querySelectorAll(".eb-menu-panel [data-action]")].map(b => b.getAttribute("data-action")); await more(); return keys; };
    const inSimple = await tools();
    expect(inSimple.slice(0, 4)).toEqual(["view", "redo", "commands", "properties"]);
    await switchView();
    const inPro = await tools();
    expect(inSimple.filter(k => !["redo", "commands", "properties"].includes(k!))).toEqual(["view", ...inPro.slice(0, -1)]);
    expect(inPro.at(-1)).toBe("view");                                    // every existing item keeps its place
    await switchView(); await more();
    await click(document.querySelector('.eb-menu-panel [data-action="layout"]')!);
    expect(document.querySelector(".sb-builder:not(.st-studio)")).not.toBeNull();
  });
  it("«إضافة سؤال» adds after the open question, else at the end of the exam, and focus follows", async () => {
    await open("simple");
    await click(screen.getByRole("button", { name: "إضافة سؤال" }));
    expect(document.activeElement?.textContent).toBe("اختيار من متعدد");
    await click(screen.getByRole("button", { name: "صح أو خطأ" }));
    expect(ids()[1]).toHaveLength(5); expect(ids()[1].slice(0, 4)).toEqual(["b1", "b2", "b3", "b4"]);
    expect(card(ids()[1][4]).contains(document.activeElement)).toBe(true);
    await edit("a3");
    await click(screen.getByRole("button", { name: "إضافة سؤال" }));
    await click(screen.getByRole("button", { name: "إجابة قصيرة" }));
    expect(ids()[0]).toHaveLength(8); expect(ids()[0].indexOf("a3")).toBe(2); expect(ids()[0][4]).toBe("a4");
    expect(hist.current!.present!.sections![0].questions[3].presentationType).toBe("shortAnswer");
  });
  it("with a section being set up, the question joins that section", async () => {
    await open("simple");
    await click(screen.getByRole("button", { name: "إعدادات القسم 1" }));
    await click(within(screen.getByRole("dialog", { name: "لوحة الخصائص" })).getByRole("button", { name: /إغلاق/ }));
    await click(screen.getByRole("button", { name: "إضافة سؤال" }));
    await click(screen.getByRole("button", { name: "صح أو خطأ" }));
    expect(ids().map(q => q.length)).toEqual([8, 4]);
  });
});

describe("ES2 — switching changes the presentation only", () => {
  it("keeps the open card, its live field and caret, the selection, the exam object and the history, both ways", async () => {
    await open("pro");
    await edit("b3");
    await click(card("a1").querySelector(".st-select-box")!);
    const text = within(card("b3")).getByLabelText("نص السؤال") as HTMLTextAreaElement;
    await act(async () => { fireEvent.change(text, { target: { value: "نص جديد 192.168.1.1" } }); });
    await settle();
    const before = hist.current!.present, selected = document.querySelectorAll(".st-card.is-selected").length;
    expect(selected).toBe(1);
    expect(hist.current!.canUndo).toBe(true);
    for (const inSimple of [true, false]) {
      await switchView();
      expect(tree() === null).toBe(inSimple);
      expect(within(card("b3")).getByLabelText("نص السؤال")).toBe(text);  // the same live element, not a new editor
      expect(text.value).toBe("نص جديد 192.168.1.1");
      expect(hist.current!.present).toBe(before);
      expect(document.querySelectorAll(".st-card.is-selected")).toHaveLength(selected);
    }
    expect(JSON.stringify(before)).not.toMatch(/"(view|simple|pro)"/);
    await switchView();
    await click(screen.getByRole("button", { name: "تراجع" }));
    expect(hist.current!.present!.sections![1].questions[2].text).toBe("عبارة b3");
    await more(); await click(document.querySelector('.eb-menu-panel [data-action="redo"]')!);
    expect(hist.current!.present!.sections![1].questions[2].text).toBe("نص جديد 192.168.1.1");
  });
  it("the card in view keeps its place on the screen when the sheet reflows", async () => {
    await open("pro"); await edit("b3");
    const scroller = document.querySelector<HTMLElement>("[data-studio-scroller]")!;
    scroller.scrollTop = 500;
    const real = card("b3").getBoundingClientRect.bind(card("b3"));
    card("b3").getBoundingClientRect = () => ({ ...real(), top: tree() ? 300 : 180 }) as DOMRect;
    await switchView();
    expect(scroller.scrollTop).toBe(380);
  });
  it("an advanced question edited in the simple view loses no field", async () => {
    await open("simple"); await edit("b3");
    const text = within(card("b3")).getByLabelText("نص السؤال");
    await act(async () => { fireEvent.change(text, { target: { value: "محرَّر" } }); });
    await act(async () => { fireEvent.change(within(card("b3")).getByLabelText("العلامة"), { target: { value: "12" } }); });
    await settle();
    expect(hist.current!.present!.sections![1].questions[2]).toEqual({ ...tf("b3", 12, ADVANCED), text: "محرَّر" });
  });
});
