// @vitest-environment happy-dom
/// <reference types="node" />
// BGR29 — «بجروتي+»: «ماذا لو؟» on the student's card (design record §43), the real page in front of the real handlers. An assumption
// is computed on the device: no request is sent and no byte of storage changes; the card's real status stays as it was.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import BagrutWhatIf from "./BagrutWhatIf";
import type { BagrutRecord } from "./bagrutApi";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import { fx, routeFetch, type Call, type Platform } from "./testing/bagrutServer";

const printer = vi.hoisted(() => ({ ok: true, sheets: [] as { title: string }[] }));
vi.mock("../reports/printReport", () => ({ printReport: (sheet: { title: string }) => { printer.sheets.push(sheet); return printer.ok; } }));
const { ALIA } = fx;
let p: Platform, cohortId: string;
let calls: Call[] = [];

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
});
afterEach(() => { cleanup(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("BGR29 what if — on the device only", () => {
  it("an assumed grade shows the engine's answer with it; nothing is sent and nothing is stored", async () => {
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table/student/s101");
    render(<BagrutPage token={p.token[ALIA]} />);
    const fold = (await screen.findByRole("heading", { name: "ماذا لو؟" })).closest("details") as HTMLDetailsElement;
    expect(within(fold).getByText(/لا يُحفظ شيء ولا يُرسل/)).toBeTruthy();
    expect(within(fold).queryByRole("form")).toBeNull();                                    // folded: no form until the teacher opens it
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    const before = fx.snapshot(p.mem);
    const sent = calls.length;
    const form = within(fold).getByRole("form", { name: "افتراض علامة" });
    fireEvent.change(within(form).getByLabelText("الاستمارة"), { target: { value: "history.ext1" } });
    fireEvent.change(within(form).getByLabelText("علامة افتراضية"), { target: { value: "120" } });
    fireEvent.click(within(form).getByRole("button", { name: "أضف الافتراض" }));
    expect(within(form).getByRole("alert").textContent).toContain("من 0 إلى 100");      // never a grade, never a zero
    fireEvent.change(within(form).getByLabelText("علامة افتراضية"), { target: { value: "85" } });
    fireEvent.click(within(form).getByRole("button", { name: "أضف الافتراض" }));
    const result = within(fold).getByRole("status", { name: "نتيجة الافتراض" });
    expect(result.textContent).toContain("مع الافتراضات");
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).textContent).toContain("85");
    fireEvent.click(within(fold).getByRole("button", { name: /^إزالة افتراض/ }));
    expect(within(fold).queryByRole("status", { name: "نتيجة الافتراض" })).toBeNull();
    expect(calls.length).toBe(sent);                                                        // no request at all
    expect(fx.snapshot(p.mem)).toBe(before);                                                // not one byte stored
  });
  // BGR51 (§66)
  async function openFold() {
    history.replaceState(null, "", "/#/bagrut/" + cohortId + "/class/cA/table/student/s101");
    render(<BagrutPage token={p.token[ALIA]} />);
    const fold = (await screen.findByRole("heading", { name: "ماذا لو؟" })).closest("details") as HTMLDetailsElement;
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    return fold;
  }
  const assume = (fold: HTMLElement, key: string, grade: string) => {
    const form = within(fold).getByRole("form", { name: "افتراض علامة" });
    fireEvent.change(within(form).getByLabelText("الاستمارة"), { target: { value: key } });
    fireEvent.change(within(form).getByLabelText("علامة افتراضية"), { target: { value: grade } });
    fireEvent.click(within(form).getByRole("button", { name: "أضف الافتراض" }));
  };
  const press = (fold: HTMLElement, name: string | RegExp) => fireEvent.click(within(fold).getByRole("button", { name }));
  const line = (fold: HTMLElement, head: string | RegExp) => [...(within(fold).getByRole("rowheader", { name: head }).closest("tr") as HTMLElement).querySelectorAll("td")].map(td => td.textContent);

  it("BGR51: up to three scenarios, each its own grades and plan, compared side by side; removed one by one; nothing sent or stored", async () => {
    const fold = await openFold(), before = fx.snapshot(p.mem), sent = calls.length;
    expect(within(fold).queryByRole("button", { name: "سيناريو جديد للمقارنة" })).toBeNull();     // nothing to compare yet
    assume(fold, "history.ext1", "85");
    press(fold, "سيناريو جديد للمقارنة");
    expect(document.activeElement?.textContent).toBe("سيناريو ب");
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).textContent).toContain("85");
    assume(fold, "history.ext1", "60");                                                              // scenario ب starts as a copy of أ
    const plan = within(fold).getByRole("group", { name: "خطة السيناريو" });
    const papers = () => [...(within(fold).getByLabelText("الاستمارة") as HTMLSelectElement).options].map(o => o.value);
    expect(papers()).toContain("math.35183");                                                        // no subject is chosen for the student: every one
    fireEvent.change(within(plan).getByLabelText(/מתמטיקה/), { target: { value: "math3" } });
    fireEvent.change(within(plan).getByLabelText(/מתמטיקה/), { target: { value: "math5" } });
    expect(within(fold).queryByRole("rowheader", { name: /מתמטיקה 3/ })).toBeNull();               // one level of a subject
    expect(papers()).toEqual(expect.arrayContaining(["math.35581"]));
    expect(papers()).not.toContain("math.35183");
    expect(line(fold, /מתמטיקה 5/)[1]).toBe("ليست في الخطة");
    expect(line(fold, /מתמטיקה 5/)[2]).toBe("لم يكتمل");
    press(fold, "سيناريو أ");
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).textContent).toContain("85");
    press(fold, "سيناريو جديد للمقارنة");
    expect(within(fold).getAllByRole("columnheader").map(x => x.textContent)).toEqual(["البند", "الآن", "سيناريو أ", "سيناريو ب", "سيناريو ج"]);
    expect(within(fold).queryByRole("button", { name: "سيناريو جديد للمقارنة" })).toBeNull();
    press(fold, "حذف سيناريو ج");
    expect(document.activeElement?.textContent).toBe("سيناريو ب");
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).textContent).toContain("60");
    press(fold, "حذف سيناريو ب");
    expect(document.activeElement?.tagName).toBe("SUMMARY");
    expect(within(fold).queryByRole("region", { name: "مقارنة السيناريوهات" })).toBeNull();
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).textContent).toContain("85");
    expect([calls.length, fx.snapshot(p.mem)]).toEqual([sent, before]);
  });

  it("BGR51: the shortest route is asked for, says what no exam solves, and its grades can be tried", async () => {
    const fold = await openFold();
    fireEvent.change(within(within(fold).getByRole("group", { name: "خطة السيناريو" })).getByLabelText("المسار"), { target: { value: "ict" } });
    fireEvent.click(within(fold).getByRole("checkbox", { name: "היסטוריה" }));
    expect(within(fold).queryByRole("region", { name: "أقصر طريق إلى الشهادة" })).toBeNull();
    press(fold, "أقصر طريق إلى الشهادة");
    const route = within(fold).getByRole("region", { name: "أقصر طريق إلى الشهادة" });
    expect(within(route).getByRole("list", { name: "امتحانات الطريق" }).textContent).toContain("55 على الأقل");
    expect(within(route).getByRole("list", { name: "ما لا يحلّه امتحان" }).textContent).toContain("لا مادة في خطة الطالب لهذا المطلب");
    press(route, /^جرّب هذه العلامات/);
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).children).toHaveLength(3);
    expect(within(fold).getByRole("status", { name: "نتيجة الافتراض" }).textContent).toMatch(/היסטוריה: بلا علامة نهائية ← 55/);
    expect(within(fold).getByRole("region", { name: "أقصر طريق إلى الشهادة" }).textContent).toContain("ما ينقصه الآن ليس امتحانًا");   // it follows the scenario
    fireEvent.click(within(fold).getByRole("checkbox", { name: "אזרחות" }));
    expect(within(fold).getByRole("region", { name: "أقصر طريق إلى الشهادة" }).textContent).toContain("وليس توصية");
    fireEvent.click(within(fold).getByRole("checkbox", { name: "היסטוריה" }));
    expect(within(fold).getByText(/فلا أثر لها/).textContent).toContain("היסטוריה");
    press(fold, "العودة إلى خطة الطالب");
    expect(within(fold).queryByRole("button", { name: "العودة إلى خطة الطالب" })).toBeNull();
  });

  it("BGR51: the route's grades past the bound of assumptions are not dropped in silence", async () => {
    const fold = await openFold();
    const keys = ["history.ext1", "history.ext2", "history.alt", "civics.ext1", "civics.ext2", "civics.ext", "civics.alt", "heritage.alt", "hebrew.alt", "arabic.alt", "english.b", "english.d"];
    for (const key of keys) assume(fold, key, "60");
    fireEvent.click(within(fold).getByRole("checkbox", { name: "ביולוגיה" }));
    press(fold, "أقصر طريق إلى الشهادة");
    press(fold, /^جرّب هذه العلامات/);
    expect(within(fold).getByRole("alert").textContent).toContain("أكثر من الحدّ (12)");
    expect(within(fold).getByRole("list", { name: "الافتراضات" }).children).toHaveLength(12);
  });

  it("BGR51: the card read again while a scenario with another plan is open: what was recorded meanwhile counts in it", () => {
    const compiled = compileRuleSet(SEED_RULE_SET);
    const record = (schoolItemsDone: string[]) => ({ rev: 1, plan: { trackId: "main", subjects: ["math4"], schoolItemsDone }, grades: {}, estimate: null, staffNote: "" }) as BagrutRecord;
    const view = render(<BagrutWhatIf compiled={compiled} record={record([])} studentName="x" />);
    const fold = document.querySelector("details.eb-bg-whatif") as HTMLDetailsElement;
    fold.open = true;
    fireEvent(fold, new Event("toggle"));
    fireEvent.change(within(within(fold).getByRole("group", { name: "خطة السيناريو" })).getByLabelText(/מתמטיקה/), { target: { value: "math5" } });
    press(fold, "أقصر طريق إلى الشهادة");
    const left = () => within(fold).getByRole("list", { name: "ما لا يحلّه امتحان" }).textContent;
    expect(left()).toContain("تقييم مدرسي لم يُنجَز");
    view.rerender(<BagrutWhatIf compiled={compiled} record={record(["socialInvolvement"])} studentName="x" />);
    expect(left()).not.toContain("تقييم مدرسي لم يُنجَز");
    expect((within(fold).getByLabelText(/מתמטיקה/) as HTMLSelectElement).value).toBe("math5");   // the scenario's plan is still its own
  });

  it("BGR51: the sheet is printed with the student's name; a browser that cannot print is said so", async () => {
    const fold = await openFold();
    expect(within(fold).queryByRole("button", { name: "طباعة ورقة للجلسة" })).toBeNull();
    assume(fold, "history.ext1", "85");
    printer.ok = false;
    press(fold, "طباعة ورقة للجلسة");
    expect(within(fold).getByRole("alert").textContent).toContain("تعذّرت الطباعة");
    printer.ok = true;
    press(fold, "طباعة ورقة للجلسة");
    expect(within(fold).queryByRole("alert")).toBeNull();
    expect(printer.sheets.at(-1)?.title).toBe("محاكاة البجروت — طالب تجريبي 101");
  });
});
