// @vitest-environment happy-dom
//
// ES5 — the types of the subject, the starred ones and the last used ones above «جميع الأنواع», on the REAL builder with the REAL catalog.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useRef } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import { newQuestion } from "../examBuilderState";
import { listQuestionTypes } from "../questionTypeCatalog";
import { SHELF_KEY, SHELF_RECENT_MAX, SHELF_STARS_MAX, SHELF_SUBJECTS, readShelf, shelfEntry, shelfQuestion, shelfRows, subjectOfBlueprint, withStar, withUsed, writeShelf } from "./typeShelf";
import type { BuilderQuestion, StructuredExam } from "../examTypes";

const exam = (x: object = {}): StructuredExam => ({ examId: "E5", title: "امتحان", status: "draft", sections: [{ id: "a", title: "الأول", gradingPolicy: "all", stimuli: {}, questions: ["q1", "q2"].map(id => ({ examQuestionId: id, presentationType: "multipleChoice", marks: 5, text: id, options: [{ text: "أ" }, { text: "ب" }], answer: { correctOptionIndex: 0 } })) }], ...x } as unknown as StructuredExam);
const hist: { current: ReturnType<typeof useStructuredExamHistory> | null } = { current: null };
function Host({ initial, layout }: { initial: StructuredExam; layout: "studio" | "classic" }) {
  const h = useStructuredExamHistory();
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(initial, "saved", null); } }, [h, initial]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout={layout} onLayoutChange={() => {}} onSave={() => {}} saveState={examSaveState(h.history, false)} backupStorage={null} />;
}
beforeAll(async () => { await Promise.all([import("./StudioWorkspace"), import("../questionTypes/QuestionTypePalette")]); });
beforeEach(() => {
  localStorage.removeItem(SHELF_KEY);
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.removeItem(SHELF_KEY); });

const settle = (ms = 20) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); };
const mount = async (x: object = {}) => { render(<Host initial={exam(x)} layout="studio" />); await screen.findByRole("navigation", { name: "خطوات العمل" }); await settle(); };
const palette = async () => { await click(document.querySelector("[data-add-question]")!); return screen.findByRole("dialog", { name: "إضافة سؤال" }); };
const row = (d: HTMLElement, title: string) => { const g = within(d).queryByRole("group", { name: title }); return g ? [...g.querySelectorAll("[data-entry]")].map(e => e.getAttribute("data-entry")) : null; };
const entry = (d: HTMLElement, id: string) => d.querySelector(`[data-entry="${id}"]`)!;
const subject = async (d: HTMLElement, key: string) => { await act(async () => { fireEvent.change(within(d).getByRole("combobox", { name: "المادة التي تُعرض أنواعها أولًا" }), { target: { value: key } }); }); };
const search = async (d: HTMLElement, value: string) => { await act(async () => { fireEvent.change(within(d).getByRole("searchbox", { name: "ابحث عن نوع سؤال" }), { target: { value } }); }); return within(d).queryAllByTestId("qt-card").map(c => c.getAttribute("data-type-key")!); };
const qs = () => hist.current!.present!.sections![0].questions as unknown as BuilderQuestion[];
const without = (q: BuilderQuestion) => ({ ...q, examQuestionId: "" });

describe("ES5 — the shelf", () => {
  it("whatever the subject, every type of the catalog stays below, in its own order", async () => {
    await mount();
    const d = await palette(), all = listQuestionTypes().map(t => t.key);
    for (const s of SHELF_SUBJECTS) {
      await subject(d, s.key);
      expect(within(d).getAllByTestId("qt-card").map(c => c.getAttribute("data-type-key"))).toEqual(all);
      expect(within(d).getAllByTestId("qt-preset-card")).toHaveLength(6);
    }
  });
  it.each([
    ["networks", ["type:cliFill", "type:networkCli", "type:smartSim"]],
    ["computing", ["type:coding:csharp", "preset:completeCode:csharp", "preset:traceExecution:csharp"]],
    ["automata", ["type:automatonDesign", "type:machineDesign", "type:machineTrace"]]
  ])("%s: its own types come first, then the common ones; the choice is kept in this browser and not in the exam", async (key, first) => {
    await mount();
    const before = JSON.stringify(hist.current!.present), d = await palette();
    expect(row(d, "الشائع")![0]).toBe("type:multipleChoice");
    await subject(d, key);
    expect(row(d, "الشائع")!.slice(0, 3)).toEqual(first); expect(row(d, "الشائع")).toContain("type:multipleChoice");
    expect(readShelf().subject).toBe(key); expect(JSON.stringify(hist.current!.present)).toBe(before);
  });
  it("every entry offered exists and creates the type and the language it names", async () => {
    await mount(); let d = await palette();
    await subject(d, "computing"); await click(entry(d, "type:coding:csharp"));
    const added = qs().at(-1)!;
    expect(added.coding).toMatchObject({ allowedLanguages: ["csharp"], defaultLanguage: "csharp", publicTests: [] }); expect(added.answer).toEqual(newQuestion("coding").answer); expect(added.text).toBe(newQuestion("coding").text);
    for (const id of ["preset:completeCode:csharp", "preset:traceExecution:csharp"]) { d = await palette(); await click(entry(d, id)); }
    expect(qs().at(-2)!.coding?.allowedLanguages).toEqual(["csharp"]); expect(qs().at(-1)).toMatchObject({ presentationType: "tableFill", codeStimulus: { language: "csharp" } });
    for (const s of SHELF_SUBJECTS) for (const id of s.first) expect(shelfEntry(id), id).not.toBeNull();
    for (const s of SHELF_SUBJECTS) for (const e of shelfRows({ subject: null, stars: [], recent: [] }, s.key).common) if (!e.preset) expect(shelfQuestion(e.id)!.presentationType).toBe(e.typeKey);
  });
  it("a star adds the type to the favourites and a second press removes it; the last used come after, newest first", async () => {
    await mount(); let d = await palette();
    await click(within(d).getByRole("button", { name: "المفضلة: ترتيب" }));
    expect(row(d, "المفضلة")).toEqual(["type:ordering"]); expect(within(d).getByRole("button", { name: "المفضلة: ترتيب" }).getAttribute("aria-pressed")).toBe("true");
    for (const key of ["matrix", "categorization", "ordering"]) { await click(within(d).getAllByTestId("qt-card").find(c => c.getAttribute("data-type-key") === key)!); d = await palette(); }
    expect(row(d, "المستخدم مؤخرًا")).toEqual(["type:categorization", "type:matrix"]);            // the starred one is not repeated
    await click(within(d).getByRole("button", { name: "المفضلة: ترتيب" }));
    expect(row(d, "المفضلة")).toEqual([]); expect(row(d, "المستخدم مؤخرًا")![0]).toBe("type:ordering");
  });
  it("a coding pattern can be starred with its language", async () => {
    await mount(); const d = await palette();
    await click(within(d).getByRole("button", { name: "المفضلة: إصلاح خطأ Python" }));
    await click(entry(d, "preset:fixBug:python"));
    expect(qs().at(-1)!.coding?.allowedLanguages).toEqual(["python"]); expect(readShelf()).toMatchObject({ stars: ["preset:fixBug:python"], recent: ["preset:fixBug:python"] });
  });
  it("«+» between two cards offers the subject's own types and puts them at that place", async () => {
    writeShelf({ subject: "networks", stars: [], recent: [] }); await mount();
    await click(screen.getByRole("button", { name: "إضافة سؤال في الموضع 2 من القسم 1" }));
    const menu = document.querySelector(".st-insert-menu") as HTMLElement;
    expect([...menu.querySelectorAll("button")].slice(0, 4).map(b => b.textContent)).toEqual([...["cliFill", "networkCli", "smartSim"].map(k => listQuestionTypes().find(t => t.key === k)!.label), "اختيار من متعدد"]);
    await click(within(menu).getByRole("button", { name: "أوامر CLI" }));
    expect(qs().map(q => q.presentationType)).toEqual(["multipleChoice", "cliFill", "multipleChoice"]); expect(without(qs()[1])).toEqual(without(newQuestion("cliFill")));
    expect(readShelf().recent).toEqual(["type:cliFill"]);
  });
  it("the subject of the exam's blueprint decides only until the teacher chooses", async () => {
    await mount({ blueprint: { schemaVersion: 1, subject: { id: "x", label: "شبكات الحاسوب" }, topics: [], objectives: [], constraints: [] } });
    const d = await palette();
    expect(row(d, "الشائع")![0]).toBe("type:cliFill"); expect(readShelf().subject).toBeNull();
    await subject(d, "general"); expect(row(d, "الشائع")![0]).toBe("type:multipleChoice");
    expect([subjectOfBlueprint("علوم الحاسوب"), subjectOfBlueprint("الأوتومات"), subjectOfBlueprint("الكيمياء"), subjectOfBlueprint(undefined)]).toEqual(["computing", "automata", "general", "general"]);
  });
  it("the classic layout's palette is as before", async () => {
    render(<Host initial={exam()} layout="classic" />); await settle();
    await click(screen.getByRole("button", { name: "+ إضافة سؤال" }));
    const d = await screen.findByRole("dialog", { name: "إضافة سؤال" });
    expect(within(d).queryByTestId("qt-shelf")).toBeNull(); expect(d.querySelector(".qt-star, .qt-star-item")).toBeNull();
  });
});

describe("ES5 — search in Arabic", () => {
  it("finds a type by any usual spelling, by words in any order, and by the names teachers use", async () => {
    await mount(); const d = await palette();
    for (const [words, key] of [["اختيار من متعدد", "multipleChoice"], ["إختيار متعدّد", "multipleChoice"], ["اجابة قصيره", "shortAnswer"], ["المطابقة", "matching"], ["متعدد صح", "multiTrueFalse"], ["سي شارب", "coding"], ["C#", "coding"], ["راوتر", "smartSim"], ["سمارت سيم", "smartSim"], ["أوتوماتا", "automatonDesign"], ["تورنج", "machineDesign"], ["cli", "cliFill"]] as const)
      expect(await search(d, words), words).toContain(key);
    expect(await search(d, "راوتر")).not.toContain("coding"); expect(await search(d, "لا شيء zzz")).toEqual([]);
  });
  it("while searching, the answer comes first: the shelf steps aside and comes back", async () => {
    await mount(); const d = await palette();
    await search(d, "جدول"); expect(within(d).queryByTestId("qt-shelf")).toBeNull();
    await search(d, ""); expect(within(d).getByTestId("qt-shelf")).toBeTruthy();
  });
});

describe("ES5 — the stored preference", () => {
  const empty = { subject: null, stars: [], recent: [] };
  it("a damaged preference, an unknown subject and a type that is gone are ignored", () => {
    for (const bad of ["{", "5", "null", JSON.stringify({ subject: "x", stars: 3, recent: [7] })]) { localStorage.setItem(SHELF_KEY, bad); expect(readShelf()).toEqual(empty); }
    localStorage.setItem(SHELF_KEY, JSON.stringify({ subject: "networks", stars: 3, recent: ["type:matrix"] })); expect(readShelf()).toEqual({ subject: "networks", stars: [], recent: ["type:matrix"] });   // the sound parts are kept
    for (const id of ["type:gone", "type:coding:cobol", "type:matching:csharp", "preset:gone:csharp", "preset:fixBug:cobol", "preset:fixBug", "preset:fixBug:csharp:shortAnswer", "preset:toString:csharp", "other", "type:matching:a:b:c"]) expect(shelfEntry(id), id).toBeNull();
    expect(shelfRows({ ...empty, stars: ["type:gone", "type:matrix"] }, "general").stars.map(e => e.id)).toEqual(["type:matrix"]);
  });
  it("limits: recent keeps the newest; a full favourites list changes nothing silently", () => {
    let s = { ...empty } as ReturnType<typeof readShelf>;
    for (let i = 0; i < 9; i++) s = withUsed(s, "type:t" + i);
    expect(s.recent).toHaveLength(SHELF_RECENT_MAX); expect(s.recent[0]).toBe("type:t8"); expect(withUsed(s, "type:t7").recent.slice(0, 2)).toEqual(["type:t7", "type:t8"]);
    for (let i = 0; i < SHELF_STARS_MAX; i++) s = withStar(s, "type:s" + i);
    expect(withStar(s, "type:more")).toBe(s); expect(withStar(s, "type:s0").stars).toHaveLength(SHELF_STARS_MAX - 1);
  });
  it("without storage the choice lasts for the visit", () => {
    const store = localStorage;
    vi.stubGlobal("localStorage", { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } });
    try { writeShelf({ subject: "automata", stars: ["type:matrix"], recent: [] }); expect(readShelf()).toEqual({ subject: "automata", stars: ["type:matrix"], recent: [] }); }
    finally { vi.stubGlobal("localStorage", store); writeShelf(empty); vi.unstubAllGlobals(); }
  });
});
