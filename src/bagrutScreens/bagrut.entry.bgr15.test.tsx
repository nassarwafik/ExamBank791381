// @vitest-environment happy-dom
/// <reference types="node" />
// BGR15 — «بجروتي+»: grade entry made simple (owner request 2026-12-07: «سهلة وبدون تعقيدات», design record §29). The REAL page against
// the REAL handlers on the in-memory store (synthetic names and data only):
//   • the class opens on the sheet itself; «عرض النهائيات فقط» goes back to the read-only overview;
//   • a column's head is a short word (خارجي 1 / خارجي 2 / بديل …); its full name, number and weight are its title and what a screen
//     reader hears;
//   • the magen cells are hidden until «إظهار خانات المجين»; a stored or typed magen is never dropped while hidden — it shows as a note
//     and is saved; an invalid typed magen keeps its cell open;
//   • the subject buttons show one subject at a time; what was typed in a subject that is not shown stays and is saved.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { fx, request, routeFetch, storedRecord, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102";
const H1 = "היסטוריה (הערכה חיצונית) 1", HA = "היסטוריה (הערכה חלופית)";
const CSE = "מדעי המחשב (הערכה חיצונית)", CS5 = "מדעי המחשב 5 יח\"ל (הערכה חיצונית)";
let p: Platform, cohortId: string;
type Stored = Json & { rev: number; grades: Record<string, { status: string; exam: number | null; magen: number | null }[]> };
const record = (studentId: string) => storedRecord(p, cohortId, studentId) as Stored;
const save = (studentId: string, expectedRev: number, ops: Json[]) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops }] });
const plan = (subjects: string[]) => ({ kind: "plan.set", trackId: null, subjects, schoolItemsDone: [] });
const openSheet = async () => {
  render(<BagrutPage token={p.token[ALIA]} />);
  return screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
};
const cell = (sheet: HTMLElement, student: string, questionnaire: string) => within(sheet).getByLabelText("علامة " + student + " في «" + questionnaire + "»") as HTMLInputElement;
const magenOf = (sheet: HTMLElement, student: string, questionnaire: string) => within(sheet).queryByLabelText("مجين " + student + " في «" + questionnaire + "»") as HTMLInputElement | null;
const typeIn = (input: HTMLInputElement, value: string) => fireEvent.change(input, { target: { value } });
/** What a sighted user reads in a column head (the short word), not what a screen reader hears. */
const seen = (th: HTMLElement) => (th.querySelector("[aria-hidden='true']") as HTMLElement).textContent;

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  routeFetch(() => p);
  await save("s101", 0, [plan(["history", "cs5"])]);
  await save("s102", 0, [plan(["history"])]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR15 simpler grade entry", () => {
  it("the class opens on the sheet; «عرض النهائيات فقط» shows the finals, and back", async () => {
    const sheet = await openSheet();
    expect(cell(sheet, S101, H1)).toBeTruthy();
    const toggle = screen.getByRole("button", { name: "عرض النهائيات فقط" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);
    const overview = await screen.findByRole("region", { name: /^نظرة عامة: / });
    expect(within(overview).queryAllByRole("textbox")).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "إدخال العلامات في الجدول" }));
    expect(await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / })).toBeTruthy();
  });

  it("a column's head is a short word, numbered when a subject has two of a kind; the full name, number and weight are its title", async () => {
    const sheet = await openSheet();
    const h1 = within(sheet).getByRole("columnheader", { name: /^היסטוריה \(הערכה חיצונית\) 1/ });
    const h2 = within(sheet).getByRole("columnheader", { name: /^היסטוריה \(הערכה חיצונית\) 2/ });
    const ha = within(sheet).getByRole("columnheader", { name: /^היסטוריה \(הערכה חלופית\)/ });
    expect([seen(h1), seen(h2), seen(ha)]).toEqual(["خارجي 1", "خارجي 2", "بديل"]);
    expect(ha.getAttribute("title")).toBe(HA + " · 23283 · 30%");
    expect(h1.getAttribute("title")).toBe(H1 + " · 35%");                                           // no number in the rules: none shown
    const cs = within(sheet).getAllByRole("columnheader").filter(th => /מדעי המחשב.*\(הערכה/.test(th.getAttribute("title") || ""));
    expect(cs.map(seen)).toEqual(["خارجي 1", "بديل", "خارجي 2"]);
    expect(cs.map(th => th.getAttribute("title"))).toEqual([CSE + " · 899371 · 30%", "מדעי המחשב (הערכה חלופית) · 899373 · 30%", CS5 + " · 899271 · 40%"]);
    // the subject's own entry has the same short heads
    fireEvent.change(screen.getByLabelText("العرض"), { target: { value: "history" } });
    const entry = await screen.findByRole("region", { name: /^إدخال علامات היסטוריה: / });
    expect(within(entry).getAllByRole("columnheader").map(th => (th.querySelector("[aria-hidden='true']") ? seen(th) : th.textContent))).toEqual(["الطالب", "خارجي 1", "خارجي 2", "بديل", "النهائي", "المطلوب"]);
  });

  it("the magen cells are hidden until asked for; a stored or typed magen is never dropped while hidden", async () => {
    await save("s101", 1, [{ kind: "grade.set", questionnaire: "cs.ext5", status: "graded", exam: 70, magen: 85, sessionId: null }]);
    const sheet = await openSheet();
    expect(magenOf(sheet, S101, CS5)).toBeNull();
    expect((cell(sheet, S101, CS5).closest("td") as HTMLElement).textContent).toContain("مجين 85");         // stored: shown as a note
    const show = screen.getByLabelText("إظهار خانات المجين") as HTMLInputElement;
    expect(show.checked).toBe(false);
    fireEvent.click(show);
    expect((magenOf(sheet, S101, CS5) as HTMLInputElement).value).toBe("85");
    typeIn(magenOf(sheet, S101, CS5) as HTMLInputElement, "90");
    typeIn(magenOf(sheet, S101, CSE) as HTMLInputElement, "x");
    fireEvent.click(show);                                                                         // hidden again
    expect(magenOf(sheet, S101, CS5)).toBeNull();
    expect((cell(sheet, S101, CS5).closest("td") as HTMLElement).textContent).toContain("مجين 90");         // typed: still there
    expect(magenOf(sheet, S101, CSE)).toBeTruthy();                                                // invalid: its cell stays open
    typeIn(magenOf(sheet, S101, CSE) as HTMLInputElement, "");
    expect(magenOf(sheet, S101, CSE)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (1)" }));
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    expect(record("s101").grades["cs.ext5"].map(a => [a.exam, a.magen])).toEqual([[70, 90]]);
  });

  it("no magen in the class's subjects: no magen switch", async () => {
    await save("s101", 1, [plan(["history"])]);
    await openSheet();
    expect(screen.queryByLabelText("إظهار خانات المجين")).toBeNull();
  });

  it("the subject buttons show one subject at a time; what was typed in a subject not shown stays, and is saved", async () => {
    const sheet = await openSheet();
    const pick = screen.getByRole("group", { name: "المواضيع المعروضة" });
    expect(within(pick).getAllByRole("button").map(b => [b.textContent, b.getAttribute("aria-pressed")])).toEqual([["كل المواضيع", "true"], ["היסטוריה", "false"], ["מדעי המחשב 5 יח\"ל", "false"]]);
    typeIn(cell(sheet, S101, CSE), "80");
    fireEvent.click(within(pick).getByRole("button", { name: "היסטוריה" }));
    expect(within(pick).getByRole("button", { name: "היסטוריה" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(sheet).queryByLabelText("علامة " + S101 + " في «" + CSE + "»")).toBeNull();
    expect(within(sheet).queryByLabelText("لا يتعلّم «מדעי המחשב 5 יח\"ל»")).toBeNull();
    expect(within(sheet).getAllByRole("columnheader", { name: /^היסטוריה\s*23250$/ })).toHaveLength(1);
    typeIn(cell(sheet, S102, H1), "75");
    // one subject on screen: Enter still goes down its column
    cell(sheet, S101, H1).focus();
    fireEvent.keyDown(cell(sheet, S101, H1), { key: "Enter" });
    expect(document.activeElement).toBe(cell(sheet, S102, H1));
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (2)" }));
    expect(await screen.findByText("حُفظت علامات 2 طلاب.")).toBeTruthy();
    expect([record("s101").grades["cs.ext"][0].exam, record("s102").grades["history.ext1"][0].exam]).toEqual([80, 75]);
    const again = await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
    expect(within(again).queryByLabelText("علامة " + S101 + " في «" + CSE + "»")).toBeNull();     // still one subject
    fireEvent.click(within(screen.getByRole("group", { name: "المواضيع المعروضة" })).getByRole("button", { name: "كل المواضيع" }));
    expect(cell(again, S101, CSE).value).toBe("80");
  });

  it("one subject in the class: no subject buttons", async () => {
    await save("s101", 1, [plan(["history"])]);
    await openSheet();
    expect(screen.queryByRole("group", { name: "المواضيع المعروضة" })).toBeNull();
  });
});
