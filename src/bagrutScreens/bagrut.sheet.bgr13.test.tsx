// @vitest-environment happy-dom
/// <reference types="node" />
// BGR13 — «بجروتي+»: the homeroom teacher types the grades of the WHOLE class in the overview itself (owner request 2026-12-07, design
// record §27). The pure helpers, and the REAL page against the REAL handlers on the in-memory store (synthetic names and data only):
//   • «إدخال العلامات في الجدول» opens every subject of the class into its components, for every student at once;
//   • a subject built on a lower level (a level whose rule reads the final of another) shows the lower level's questionnaires too, so
//     every component of the grade has a cell; the lower level's final is read, never typed (BGR14: Computer Science 5 is no longer built
//     on Computer Science 3 — it weighs 899371 + 899373 + 899271 itself — so the built-on case is a synthetic rule here);
//   • a subject a student does not learn is a grey cell, not an input; Enter goes down to the next student who has the cell;
//   • ONE save sends every student, each with his revision; a status word is a status; an invalid cell stops the save; nothing is a zero.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { compileRuleSet } from "../bagrut/engine";
import { SEED_RULE_SET } from "../bagrut/seedRuleSet";
import BagrutPage from "./BagrutPage";
import { entryTakes, sheetColumns, studentTakes } from "./bagrutView";
import type { BagrutRecord } from "./bagrutApi";
import { fx, request, routeFetch, storedRecord, type Call, type Json, type Platform } from "./testing/bagrutServer";

const SEED = compileRuleSet(SEED_RULE_SET);
/** Synthetic: «csb» is built on Computer Science 3 — 60 % of its final + 40 % of 899271 (the way BGR12 had Computer Science 5). */
const BUILT = compileRuleSet({ ...SEED_RULE_SET, subjects: [...SEED_RULE_SET.subjects, { subjectId: "csb", labels: { he: "מדעי המחשב בנוי" }, units: 5, components: [{ fromSubject: "cs", weightPermille: 600 }, { questionnaire: "cs.ext5", weightPermille: 400 }] }] });

describe("BGR13 the columns of a grade entry", () => {
  it("Computer Science 5 is its own three questionnaires (BGR14); a level built on another shows that one's questionnaires (via it) and its final", () => {
    const columns = (C: typeof SEED, id: string) => sheetColumns(C, id).map(c => [c.kind === "questionnaire" ? c.key : "final:" + c.subjectId, c.weightPermille, c.via ?? null]);
    expect(columns(SEED, "cs5")).toEqual([["cs.ext", 300, null], ["cs.alt", 300, null], ["cs.ext5", 400, null]]);
    expect(columns(BUILT, "csb")).toEqual([["cs.ext", 700, "cs"], ["cs.alt", 300, "cs"], ["final:cs", 600, null], ["cs.ext5", 400, null]]);
    expect(sheetColumns(SEED, "history").map(c => c.kind === "questionnaire" && c.key)).toEqual(["history.ext1", "history.ext2", "history.alt"]);
  });

  it("a student's cells are open for the subjects he learns or holds a grade in — every subject while none is chosen", () => {
    const rec = (subjects: string[], grades: BagrutRecord["grades"] = {}) => ({ rev: 0, plan: { trackId: null, subjects, schoolItemsDone: [] }, grades } as unknown as BagrutRecord);
    expect(entryTakes(SEED, rec([]), "cs5")).toBe(true);
    expect(entryTakes(SEED, rec(["history"]), "cs5")).toBe(false);
    expect(entryTakes(SEED, rec(["history"], { "cs.ext5": [{ attemptId: "a", status: "graded", exam: 70 }] } as unknown as BagrutRecord["grades"]), "cs5")).toBe(true);
  });

  it("a level built two steps down: its questionnaires are under the subject learnt, and its grades never make it a subject of its own", () => {
    // synthetic: a subject built on «csb», itself built on Computer Science 3
    const C = compileRuleSet({ ...BUILT.rules, subjects: [...BUILT.rules.subjects, { subjectId: "csx", labels: { he: "מדעי המחשב מורחב" }, units: 5, components: [{ fromSubject: "csb", weightPermille: 1000 }] }] });
    expect(sheetColumns(C, "csx").map(c => (c.kind === "questionnaire" ? c.key : "final:" + c.subjectId) + "@" + (c.via ?? ""))).toEqual(["cs.ext@cs", "cs.alt@cs", "final:cs@csb", "cs.ext5@csb", "final:csb@"]);
    const rec = { rev: 0, plan: { trackId: null, subjects: ["csx"], schoolItemsDone: [] }, grades: { "cs.ext": [{ attemptId: "a", status: "graded", exam: 80 }] } } as unknown as BagrutRecord;
    expect([studentTakes(C, rec, "cs"), studentTakes(C, rec, "csb"), studentTakes(C, rec, "csx")]).toEqual([false, false, true]);
  });

  it("BGR14 — a grade of a questionnaire a planned level already waits for never adds another level of it", () => {
    const rec = (subjects: string[], key: string) => ({ rev: 0, plan: { trackId: null, subjects, schoolItemsDone: [] }, grades: { [key]: [{ attemptId: "a", status: "graded", exam: 80 }] } } as unknown as BagrutRecord);
    // 899371 belongs to Computer Science 3 AND 5: the student of 5 keeps 5 alone; of 3, 3 alone
    expect([studentTakes(SEED, rec(["cs5"], "cs.ext"), "cs"), studentTakes(SEED, rec(["cs5"], "cs.ext"), "cs5")]).toEqual([false, true]);
    expect([studentTakes(SEED, rec(["cs"], "cs.alt"), "cs5"), studentTakes(SEED, rec(["cs"], "cs.alt"), "cs")]).toEqual([false, true]);
    // English C is in English 3, 4 and 5 alike
    expect(["english3", "english4", "english5"].map(id => studentTakes(SEED, rec(["english3"], "english.c"), id))).toEqual([true, false, false]);
    // a grade no planned subject explains still shows its subject (899271 for a student of Computer Science 3), and with no plan, every one
    expect(studentTakes(SEED, rec(["cs"], "cs.ext5"), "cs5")).toBe(true);
    expect([studentTakes(SEED, rec([], "cs.ext"), "cs"), studentTakes(SEED, rec([], "cs.ext"), "cs5")]).toEqual([true, true]);
  });
});

const { ALIA } = fx;
const HOMEROOM = { scope: "homeroom", classId: "cA" };
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102";
let p: Platform, cohortId: string, calls: Call[] = [];
type Stored = Json & { rev: number; grades: Record<string, { status: string; exam: number | null; magen: number | null }[]> };
const record = (studentId: string) => storedRecord(p, cohortId, studentId) as Stored;
const setPlan = (studentId: string, expectedRev: number, subjects: string[]) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId, expectedRev, ops: [{ kind: "plan.set", trackId: null, subjects, schoolItemsDone: [] }] }] });
// BGR15: the class opens on the sheet itself
const openSheet = async () => {
  render(<BagrutPage token={p.token[ALIA]} />);
  return screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
};
// BGR15: «عرض النهائيات فقط» goes back to the read-only overview
const openOverview = async () => {
  render(<BagrutPage token={p.token[ALIA]} />);
  fireEvent.click(await screen.findByRole("button", { name: "عرض النهائيات فقط" }));
  return screen.findByRole("region", { name: /^نظرة عامة: / });
};
const cell = (sheet: HTMLElement, student: string, questionnaire: string) => within(sheet).getByLabelText("علامة " + student + " في «" + questionnaire + "»") as HTMLInputElement;
const typeIn = (input: HTMLInputElement, value: string) => fireEvent.change(input, { target: { value } });
const H1 = "היסטוריה (הערכה חיצונית) 1", H2 = "היסטוריה (הערכה חיצונית) 2", HA = "היסטוריה (הערכה חלופית)";
const CSE = "מדעי המחשב (הערכה חיצונית)", CSA = "מדעי המחשב (הערכה חלופית)", CS5 = "מדעי המחשב 5 יח\"ל (הערכה חיצונית)";

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
  await setPlan("s101", 0, ["history", "cs5"]);
  await setPlan("s102", 0, ["history"]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR13 «إدخال العلامات في الجدول»: the whole class in the overview", () => {
  it("every component of every subject, for every student; the finals after the save; ONE save for the class", async () => {
    const sheet = await openSheet();
    // the subjects are groups of columns; Computer Science 5 is 899371 30 % + 899373 30 % + 899271 40 % (BGR14), then its final
    expect(within(sheet).getByRole("columnheader", { name: /^היסטוריה\s*23250$/ }).getAttribute("colspan")).toBe("4");
    expect(within(sheet).getByRole("columnheader", { name: /^מדעי המחשב 5 יח"ל\s*899580$/ }).getAttribute("colspan")).toBe("4");
    expect(within(sheet).getByRole("columnheader", { name: /^מדעי המחשב \(הערכה חיצונית\)\s*899371.*30%/ })).toBeTruthy();
    expect(within(sheet).queryByRole("columnheader", { name: /من מדעי המחשב 3 יח"ל/ })).toBeNull();
    // s102 does not learn Computer Science: a grey cell, no input
    expect(within(sheet).queryByLabelText("علامة " + S102 + " في «" + CSE + "»")).toBeNull();
    expect(within(sheet).getByLabelText("لا يتعلّم «מדעי המחשב 5 יח\"ל»")).toBeTruthy();

    typeIn(cell(sheet, S101, H1), "80"); typeIn(cell(sheet, S101, H2), "70"); typeIn(cell(sheet, S101, HA), "90");
    typeIn(cell(sheet, S101, CSE), "80"); typeIn(cell(sheet, S101, CSA), "90"); typeIn(cell(sheet, S101, CS5), "70");
    fireEvent.click(screen.getByLabelText("إظهار خانات المجين"));                             // BGR15: the magen cells are hidden until asked for
    typeIn(within(sheet).getByLabelText("مجين " + S101 + " في «" + CS5 + "»") as HTMLInputElement, "85");
    typeIn(cell(sheet, S102, H1), "غائب"); typeIn(cell(sheet, S102, HA), "abc");
    // an invalid cell stops the save, and says so
    const bar = screen.getByRole("region", { name: "حفظ العلامات" });
    expect(bar.textContent).toContain("1 خانة غير صالحة");
    expect((within(bar).getByRole("button", { name: /^حفظ العلامات/ }) as HTMLButtonElement).disabled).toBe(true);
    typeIn(cell(sheet, S102, HA), "95");
    // the finals as they will stand: history 28 + 24.5 + 27 = 79.5 → 80; CS 5 = 0.3·80 + 0.3·90 + 0.4·(0.6·70 + 0.4·85 = 76) = 81.4 → 81
    const s101Row = cell(sheet, S101, H1).closest("tr") as HTMLElement;
    expect(Array.from(s101Row.querySelectorAll("td.is-final")).map(td => td.textContent)).toEqual(["ناقصبعد الحفظ: 80", "ناقصبعد الحفظ: 81"]);
    // leaving the sheet keeps what was typed
    fireEvent.click(screen.getByRole("button", { name: "عرض النهائيات فقط" }));
    fireEvent.click(screen.getByRole("button", { name: "إدخال العلامات في الجدول" }));

    const before = calls.filter(c => c.method === "POST" && c.path === "/api/bagrut-records/save").length;
    // 8 cells: the exam and the magen of one questionnaire are one change
    fireEvent.click(within(bar).getByRole("button", { name: "حفظ العلامات (8)" }));
    expect(await screen.findByText("حُفظت علامات 2 طلاب.")).toBeTruthy();
    expect(calls.filter(c => c.method === "POST" && c.path === "/api/bagrut-records/save").length - before).toBe(1);
    const exam = (studentId: string, key: string) => record(studentId).grades[key].map(a => [a.status, a.exam, a.magen]);
    expect(exam("s101", "history.ext1")).toEqual([["graded", 80, null]]);
    expect(exam("s101", "cs.alt")).toEqual([["graded", 90, null]]);
    expect(exam("s101", "cs.ext5")).toEqual([["graded", 70, 85]]);
    expect(exam("s102", "history.ext1")).toEqual([["absent", null, null]]);          // a status, never a zero
    expect(exam("s102", "history.alt")).toEqual([["graded", 95, null]]);
    expect(record("s102").grades["history.ext2"]).toBeUndefined();                     // an empty cell writes nothing
    // the stored grades are on screen, the finals are the engine's
    const again = await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / });
    expect(cell(again, S101, CS5).value).toBe("70");
    expect(Array.from((cell(again, S101, H1).closest("tr") as HTMLElement).querySelectorAll("td.is-final")).map(td => td.textContent)).toEqual(["80", "81"]);
  });

  it("Enter goes down to the next student who has the cell, Shift+Enter back up; a student without the subject is skipped", async () => {
    const sheet = await openSheet();
    cell(sheet, S101, H1).focus();
    fireEvent.keyDown(cell(sheet, S101, H1), { key: "Enter" });
    expect(document.activeElement).toBe(cell(sheet, S102, H1));
    fireEvent.keyDown(cell(sheet, S102, H1), { key: "Enter", shiftKey: true });
    expect(document.activeElement).toBe(cell(sheet, S101, H1));
    cell(sheet, S101, CSE).focus();
    fireEvent.keyDown(cell(sheet, S101, CSE), { key: "Enter" });                          // s102 has no Computer Science: stays
    expect(document.activeElement).toBe(cell(sheet, S101, CSE));
  });

  it("a subject's own entry of Computer Science 5 has its three questionnaires", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.change(await screen.findByLabelText("العرض"), { target: { value: "cs5" } });
    const entry = await screen.findByRole("region", { name: /^إدخال علامات מדעי המחשב 5 יח"ל: / });
    typeIn(cell(entry, S101, CSE), "80"); typeIn(cell(entry, S101, CSA), "90"); typeIn(cell(entry, S101, CS5), "70");
    fireEvent.click(screen.getByRole("button", { name: "حفظ العلامات (3)" }));
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    expect(record("s101").grades["cs.ext"].map(a => a.exam)).toEqual([80]);
  });

  it("a grade of the 3-unit questionnaires does not make Computer Science 3 a subject of a Computer Science 5 student; his card holds them", async () => {
    await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId: "s101", expectedRev: 1, ops: [{ kind: "grade.set", questionnaire: "cs.ext", status: "graded", exam: 80, magen: null, sessionId: null }] }] });
    const overview = await openOverview();
    expect(within(overview).getAllByRole("columnheader").map(th => th.textContent)).toEqual(["الطالب", "الشهادة", "היסטוריה23250", "מדעי המחשב 5 יח\"ל899580"]);
    fireEvent.click(within(overview).getByRole("button", { name: S101 }));
    const card = await screen.findByRole("article");
    const row = within(card).getByRole("rowheader", { name: CSE }).closest("tr") as HTMLElement;
    expect(row.textContent).toContain("30%");                                                   // of Computer Science 5 itself (BGR14)
    expect(row.textContent).not.toContain("מדעי המחשב 3 יח\"ל");
    expect(row.textContent).toContain("80");
    expect(within(card).getByRole("button", { name: "إضافة محاولة في «" + CSA + "»" })).toBeTruthy();
  });

  it("the card of a level built on another (Arabic 5 on Arabic 3) holds the lower level's questionnaires, each with its weight there", async () => {
    await setPlan("s101", 1, ["history", "arabic5"]);
    await request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, ...HOMEROOM, students: [{ studentId: "s101", expectedRev: 2, ops: [{ kind: "grade.set", questionnaire: "arabic.grammar", status: "graded", exam: 75, magen: null, sessionId: null }] }] });
    const overview = await openOverview();
    fireEvent.click(within(overview).getByRole("button", { name: S101 }));
    const card = await screen.findByRole("article");
    const row = within(card).getByRole("rowheader", { name: "ערבית דקדוק (הערכה חיצונית)" }).closest("tr") as HTMLElement;
    expect(row.textContent).toContain("50% من ערבית 3 יח\"ל");
    expect(row.textContent).toContain("75");
  });
});
