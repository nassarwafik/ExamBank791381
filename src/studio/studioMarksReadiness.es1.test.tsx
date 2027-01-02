// @vitest-environment happy-dom
//
// ES1 — one official total and an honest readiness in the Exam Studio, through the REAL builder + history hook.
//   Marks: the outline, the review and the student preview show the SAME official total (the authority computeTotalMarks applies the
//   section caps and the part marks); the weights before the cap are named as what they are, never shown as the exam's total.
//   Readiness: «حالة الأسئلة» and «جاهزية الامتحان للاعتماد» are two statements; a blocker outside the questions is never read as 100%
//   ready, its count is stated, and «إصلاح أول مشكلة» leads to it and back. The decision itself is evaluateExamFinalization's.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { useEffect, useRef } from "react";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import StructuredExamBuilder from "../StructuredExamBuilder";
import { useStructuredExamHistory } from "../useStructuredExamHistory";
import { examSaveState } from "../examHistory";
import { computeTotalMarks } from "../examBuilderState";
import { evaluateExamFinalization } from "../examFinalization";
import type { StructuredExam } from "../examTypes";

const tf = (id: string, marks: number, extra: Record<string, unknown> = {}) => ({ examQuestionId: id, presentationType: "trueFalse", marks, text: "عبارة " + id, answer: { correct: true }, ...extra });
const many = (prefix: string, n: number, marks: number) => Array.from({ length: n }, (_, i) => tf(prefix + (i + 1), marks));
const section = (id: string, questions: unknown[], extra: Record<string, unknown> = {}) => ({ id, title: "قسم " + id, gradingPolicy: "all", stimuli: {}, questions, ...extra });
const examOf = (sections: unknown[], extra: Record<string, unknown> = {}) => ({ examId: "E-ES1", title: "امتحان", status: "draft", sections, ...extra }) as unknown as StructuredExam;

/** 7 × 10 capped at 60, and 4 × 10 in full: 100 official marks, 110 before the cap. */
const capped = () => examOf([section("a", many("a", 7, 10), { gradingPolicy: "capScore", maxMarks: 60 }), section("b", many("b", 4, 10))]);
const plain = () => examOf([section("a", many("a", 10, 10))]);
/** Ten questions, one with a warning (a stale shared-stimulus reference). */
const tenWithWarning = (extra: Record<string, unknown> = {}) => examOf([section("a", [...many("a", 9, 10), tf("w", 10, { groupId: "gone" })])], extra);
/** The same, with a blocker that belongs to no question: an unreadable presentation. */
const examLevelBlocked = () => tenWithWarning({ presentation: { version: 99 } });

const hist: { current: ReturnType<typeof useStructuredExamHistory> | null } = { current: null };
function Host({ start, onSave }: { start: StructuredExam; onSave: (mode: string) => void }) {
  const h = useStructuredExamHistory();
  const booted = useRef(false);
  useEffect(() => { if (!booted.current) { booted.current = true; h.open(start, "saved"); } }, [h, start]);
  useEffect(() => { hist.current = h; });
  if (!h.present) return null;
  return <StructuredExamBuilder exam={h.present} onChange={h.update} onUndo={h.undo} onRedo={h.redo} canUndo={h.canUndo} canRedo={h.canRedo} layout="studio" saveState={examSaveState(h.history, false)} onSave={onSave} />;
}
beforeEach(() => { window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, onchange: null, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia; });
afterEach(() => cleanup());

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 20)); });
async function open(start: StructuredExam, onSave: (mode: string) => void = () => {}) {
  render(<Host start={start} onSave={onSave} />);
  await screen.findByRole("tree", { name: "الأقسام والأسئلة" });
  await settle();
}
const HEADINGS = { setup: "إعداد الامتحان", review: "مراجعة الامتحان", publish: "النشر" } as const;
async function goTo(step: keyof typeof HEADINGS) {
  await act(async () => { fireEvent.click(document.querySelector('.st-topbar [data-step="' + step + '"]')!); });
  await screen.findByRole("heading", { name: HEADINGS[step] });
  await settle();
}
const click = async (el: Element) => { await act(async () => { fireEvent.click(el); }); await settle(); await settle(); };
const currentStep = () => document.querySelector('.st-topbar [aria-current="step"]')?.getAttribute("data-step");
const outline = () => screen.getByRole("complementary", { name: "هيكل الامتحان" });
const outlineTotals = () => within(outline()).getByLabelText("ملخص الامتحان").textContent ?? "";
const kv = (term: string) => Array.from(document.querySelectorAll(".st-review dt")).find(dt => dt.textContent === term)?.nextElementSibling?.textContent ?? null;
const reviewTotal = () => kv("المجموع المعتمد") ?? kv("مجموع العلامات");

describe("ES1 marks — the official total", () => {
  it("7 × 10 capped at 60 plus 4 × 10: the outline shows 100 official marks, not 110", async () => {
    await open(capped());
    expect(outlineTotals()).toContain("100 علامة");
    expect(outlineTotals()).not.toContain("110 علامة");
  });

  it("names both numbers and says why they differ, in the outline and in the review", async () => {
    await open(capped());
    const why = /القسم 1.*60.*70/;
    expect(outlineTotals()).toContain("المجموع المعتمد: 100 علامة");
    expect(outline().textContent).toContain("مجموع علامات الأسئلة قبل تطبيق سقف القسم: 110");
    expect(outline().textContent).toMatch(why);
    await goTo("review");
    expect(kv("المجموع المعتمد")).toBe("100");
    expect(kv("مجموع علامات الأسئلة قبل تطبيق سقف القسم")).toBe("110");
    expect(document.querySelector(".st-review [data-marks-note]")?.textContent).toMatch(why);
  });

  it("the student preview shows the same official total", async () => {
    await open({ ...capped(), coverPage: { enabled: true, showTotalMarks: true, showMarksDistribution: true } } as unknown as StructuredExam);
    await click(screen.getByRole("button", { name: "معاينة الامتحان كما يراه الطالب" }));
    const total = await screen.findByText("100 علامة", { selector: ".iex-cover-marks-total span" });
    expect(total.closest(".iex-cover-marks-total")!.parentElement!.textContent).toContain("60 علامة");
  });

  it("a plain 10 × 10 exam shows 100 and no second number", async () => {
    await open(plain());
    expect(outlineTotals()).toContain("100 علامة");
    expect(outline().querySelector("[data-marks-note]")).toBeNull();
    await goTo("review");
    expect(reviewTotal()).toBe("100");
    expect(document.querySelector(".st-review [data-marks-note]")).toBeNull();
  });

  it("firstNAnswered: the official total is the section's maximum, and the note says how many answers count", async () => {
    await open(examOf([section("f", many("f", 5, 10), { gradingPolicy: "firstNAnswered", requiredAnswers: 3, answerUnit: "question", maxMarks: 30 })]));
    expect(outlineTotals()).toContain("30 علامة");
    expect(outline().querySelector("[data-marks-note]")?.textContent).toMatch(/أول 3 أسئلة.*30.*50/);
  });

  it("a compound question counts by its part marks (the official question maximum), not by its own stale marks field", async () => {
    const compound = { examQuestionId: "c1", presentationType: "compound", marks: 10, text: "سؤال مركّب", parts: [
      { label: "أ", type: "trueFalse", text: "بند أ", marks: 6, answer: { correct: true } }, { label: "ب", type: "trueFalse", text: "بند ب", marks: 8, answer: { correct: false } }] };
    const exam = examOf([section("c", [compound, tf("t", 6)])]);
    expect(computeTotalMarks(exam)).toBe(20);
    await open(exam);
    expect(outlineTotals()).toContain("20 علامة");
    expect(outline().querySelector("[data-marks-note]")).toBeNull();      // no cap: the same part marks are on both sides
  });

  it("changing the cap, undo and redo move the official total everywhere at once", async () => {
    await open(capped());
    await act(async () => { hist.current!.update(prev => ({ ...prev, sections: prev.sections.map(s => (s.id === "a" ? { ...s, maxMarks: 50 } : s)) })); });
    expect(outlineTotals()).toContain("90 علامة");
    await act(async () => { hist.current!.undo(); });
    expect(outlineTotals()).toContain("100 علامة");
    await act(async () => { hist.current!.redo(); });
    expect(outlineTotals()).toContain("90 علامة");
    await goTo("review");
    expect(reviewTotal()).toBe("90");
  });
});

describe("ES1 readiness — the questions and the exam are two statements", () => {
  it("nine clean questions, one warning and an exam-level blocker: every question is free of errors, the exam is NOT ready", async () => {
    const exam = examLevelBlocked(), decision = evaluateExamFinalization(exam);
    expect(decision.canFinalize).toBe(false);
    await open(exam);
    // the outline: no bare «100%» next to a refused finalization
    expect(outline().querySelector(".st-ready")?.textContent).not.toContain("100%");
    expect(outline().querySelector("[data-exam-readiness]")?.getAttribute("data-exam-readiness")).toBe("blocked");
    expect(outline().querySelector("[data-exam-readiness]")?.textContent).toMatch(/غير جاهز للاعتماد.*عائق/);
    await goTo("review");
    const ready = screen.getByRole("region", { name: "جاهزية الامتحان للاعتماد" }), questions = screen.getByRole("region", { name: "حالة الأسئلة" });
    expect(ready.textContent).toContain("غير جاهز للاعتماد");
    expect(ready.textContent).not.toContain("%");
    expect(ready.querySelector("[data-blocker-count]")?.getAttribute("data-blocker-count")).toBe(String(decision.blockers.length));
    expect(ready.textContent).toContain("لا يوجد خطأ مانع داخل أي سؤال");
    expect(within(questions).getByRole("img", { name: "أسئلة بلا أخطاء مانعة 10 من 10 (100%)" }).className).not.toContain("is-blocked");
    expect([kv("بلا ملاحظات"), kv("بتنبيهات"), kv("بأخطاء مانعة")]).toEqual(["9", "1", "0"]);
  });

  it("warnings only: may be finalized, called warnings, never blockers, and no «إصلاح أول مشكلة»", async () => {
    await open(tenWithWarning());
    expect(outline().querySelector("[data-exam-readiness]")?.getAttribute("data-exam-readiness")).toBe("review");
    await goTo("review");
    const ready = screen.getByRole("region", { name: "جاهزية الامتحان للاعتماد" });
    expect(ready.textContent).toContain("جاهز للاعتماد، مع تنبيه واحد");
    expect(ready.textContent).not.toMatch(/عائق|خطأ/);
    expect(screen.queryByRole("button", { name: "إصلاح أول مشكلة" })).toBeNull();
  });

  it("ready: no blocker and no warning", async () => {
    await open(plain());
    expect(outline().querySelector("[data-exam-readiness]")?.getAttribute("data-exam-readiness")).toBe("ready");
    await goTo("review");
    expect(document.querySelector("[data-readiness]")?.getAttribute("data-readiness")).toBe("ready");
    expect(screen.queryByRole("button", { name: "إصلاح أول مشكلة" })).toBeNull();
  });

  it("empty: neither the outline nor the publish step calls an exam without questions ready; the review leads to the content", async () => {
    await open(examOf([section("a", [])]));
    expect(outline().querySelector("[data-exam-readiness]")?.getAttribute("data-exam-readiness")).toBe("empty");
    expect(outline().textContent).not.toContain("جاهز للاعتماد");
    await goTo("publish");
    expect(screen.getByRole("region", { name: "الاعتماد النهائي" }).textContent).toContain("لا توجد أسئلة في الامتحان بعد");
    await goTo("review");
    expect(document.querySelector("[data-readiness]")?.getAttribute("data-readiness")).toBe("empty");
    await click(within(screen.getByRole("region", { name: "جاهزية الامتحان للاعتماد" })).getByRole("button", { name: "إضافة أسئلة" }));
    expect(currentStep()).toBe("content");
  });
});

describe("ES1 readiness — to the first problem and back", () => {
  it("a blocker in a question: «إصلاح أول مشكلة» opens that card with focus in it, and one click returns to the review", async () => {
    await open(examOf([section("a", [...many("a", 3, 10), tf("bad", 10, { text: "" })])]));
    expect(outline().querySelector("[data-exam-readiness]")?.textContent).toContain("عائق واحد");
    await click(within(outline()).getByRole("button", { name: "عرض العوائق" }));
    expect(currentStep()).toBe("review");
    await click(await screen.findByRole("button", { name: "إصلاح أول مشكلة" }));
    expect(currentStep()).toBe("content");
    const card = document.getElementById("sb-q-bad")!;
    expect(card.classList.contains("is-active")).toBe(true);
    expect(card.contains(document.activeElement)).toBe(true);
    await click(screen.getByRole("button", { name: "العودة إلى المراجعة" }));
    expect(currentStep()).toBe("review");
  });

  it("an exam-level blocker leads to the tool that owns it (the presentation dialog)", async () => {
    await open(examLevelBlocked());
    await goTo("review");
    await click(screen.getByRole("button", { name: "إصلاح أول مشكلة" }));
    expect(await screen.findByRole("dialog", { name: /العرض والتصميم|استوديو العرض|استوديو/ })).toBeTruthy();
  });

  it("an invalid student-tools block leads to its panel in the setup step, where the return is one click too", async () => {
    await open(tenWithWarning({ studentTools: { version: 99 } }));
    await goTo("review");
    await click(screen.getByRole("button", { name: "إصلاح أول مشكلة" }));
    expect(currentStep()).toBe("setup");
    await click(screen.getByRole("button", { name: "العودة إلى المراجعة" }));
    expect(currentStep()).toBe("review");
  });

  it("malformed cover instructions lead to the cover editor in the setup step, with focus on it", async () => {
    await open(tenWithWarning({ coverPage: { enabled: true, instructionsRichContent: { version: 99 } } }));
    await goTo("review");
    await click(screen.getByRole("button", { name: "إصلاح أول مشكلة" }));
    expect(currentStep()).toBe("setup");
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "الغلاف والتعليمات العامة" }));
  });

  it("the offer ends with the visit to the review: leaving it again without a fix is an ordinary step", async () => {
    await open(examOf([section("a", [tf("bad", 10, { text: "" })])]));
    const toContent = () => click(document.querySelector('.st-topbar [data-step="content"]')!);
    await goTo("review");
    await toContent();
    expect(screen.queryByRole("button", { name: "العودة إلى المراجعة" })).toBeNull();
    await goTo("review");
    await click(screen.getByRole("button", { name: "إصلاح أول مشكلة" }));
    await click(screen.getByRole("button", { name: "العودة إلى المراجعة" }));
    await toContent();
    expect(screen.getByRole("button", { name: "متابعة إلى المراجعة" })).toBeTruthy();
  });

  it("without a fix in progress the next-step button keeps its ordinary name", async () => {
    await open(plain());
    expect(screen.getByRole("button", { name: "متابعة إلى المراجعة" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "العودة إلى المراجعة" })).toBeNull();
  });
});

describe("ES1 publish — the reason beside the refused action", () => {
  it("states the blockers next to «اعتماد نهائي», describes both buttons with them, and the refusal is unchanged", async () => {
    const onSave = vi.fn();
    const exam = examLevelBlocked(), first = evaluateExamFinalization(exam).blockers[0].message;
    await open(exam, onSave);
    await goTo("publish");
    const panel = screen.getByRole("region", { name: "الاعتماد النهائي" });
    expect(panel.textContent).toContain(first);
    const buttons = screen.getAllByRole("button", { name: /اعتماد نهائي/ });
    expect(buttons.length).toBe(2);
    for (const b of buttons) {
      expect(b.getAttribute("aria-disabled")).toBe("true");
      const described = (b.getAttribute("aria-describedby") ?? "").split(" ").map(id => document.getElementById(id)?.textContent ?? "").join(" ");
      expect(described).toContain(first);
      await click(b);
    }
    expect(onSave).not.toHaveBeenCalled();
  });

  it("the reasons link leads to the review", async () => {
    await open(examLevelBlocked());
    await goTo("publish");
    await click(within(screen.getByRole("region", { name: "الاعتماد النهائي" })).getByRole("button", { name: "الانتقال إلى العوائق" }));
    expect(currentStep()).toBe("review");
  });

  it("a ready exam still finalizes, with no refusal text", async () => {
    const onSave = vi.fn();
    await open(plain(), onSave);
    await goTo("publish");
    const panel = screen.getByRole("region", { name: "الاعتماد النهائي" });
    expect(panel.querySelector("[data-finalize-reasons]")).toBeNull();
    await click(within(panel).getByRole("button", { name: /اعتماد نهائي/ }));
    expect(onSave).toHaveBeenCalledWith("final");
  });
});
