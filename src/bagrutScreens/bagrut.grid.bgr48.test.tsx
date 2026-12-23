// @vitest-environment happy-dom
/// <reference types="node" />
// BGR48 — «بجروتي+»: the grade table used like a sheet (owner request 2026-12-23, design record §60). The REAL page against the REAL
// handlers on the in-memory store (synthetic names and data only): a pasted block fills unsaved cells and reaches the server only by the
// one save; a paste that does not fit changes nothing; undo and redo; the arrows; the order; «الناقص فقط».
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import BagrutPage from "./BagrutPage";
import { fx, request, routeFetch, storedRecord, type Call, type Json, type Platform } from "./testing/bagrutServer";

const { ALIA } = fx;
const S101 = "طالب تجريبي 101", S102 = "طالب تجريبي 102";
const H1 = "היסטוריה (הערכה חיצונית) 1", H2 = "היסטוריה (הערכה חיצונית) 2", HA = "היסטוריה (הערכה חלופית)", CSE = "מדעי המחשב (הערכה חיצונית)";
let p: Platform, cohortId: string, calls: Call[] = [];
const grades = (id: string) => (storedRecord(p, cohortId, id) as Json & { grades: Record<string, { status: string; exam: number | null }[]> }).grades;
const save = (studentId: string, expectedRev: number, ops: Json[]) =>
  request(p, p.token[ALIA], "/api/bagrut-records/save", { cohortId, scope: "homeroom", classId: "cA", students: [{ studentId, expectedRev, ops }] });
const plan = (subjects: string[]) => ({ kind: "plan.set", trackId: null, subjects, schoolItemsDone: [] });
const grade = (questionnaire: string, exam: number) => ({ kind: "grade.set", questionnaire, status: "graded", exam, magen: null, sessionId: null });
const openSheet = async () => { render(<BagrutPage token={p.token[ALIA]} />); await screen.findByRole("region", { name: /^إدخال علامات كل المواد: / }); };
const cell = (student: string, q: string) => screen.getByLabelText("علامة " + student + " في «" + q + "»") as HTMLInputElement;
const type = (input: HTMLInputElement, value: string) => fireEvent.change(input, { target: { value } });
const paste = (input: HTMLInputElement, text: string) => fireEvent.paste(input, { clipboardData: { getData: () => text } });
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const names = () => screen.getAllByRole("rowheader").map(th => th.textContent);
const saves = () => calls.filter(c => c.method === "POST" && c.path === "/api/bagrut-records/save").length;

beforeEach(async () => {
  p = fx.platform();
  ({ cohortId } = await fx.cohortWithCoordinator(p));
  await fx.activateSeedRules(p, cohortId);
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
  calls = routeFetch(() => p);
  await save("s101", 0, [plan(["history", "cs5"])]);
  await save("s102", 0, [plan(["history"])]);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("BGR48 a block pasted from Excel", () => {
  it("fills the cells, says who and what, and is stored only by «حفظ العلامات»; nothing is left to undo after it", async () => {
    await openSheet();
    const before = saves();
    expect(paste(cell(S101, H1), "80\t70\t90\r\n60\tغائب\t\r\n")).toBe(false);              // the browser's own paste is stopped
    expect([cell(S101, H1).value, cell(S101, H2).value, cell(S101, HA).value, cell(S102, H1).value, cell(S102, H2).value, cell(S102, HA).value]).toEqual(["80", "70", "90", "60", "غائب", ""]);
    const report = screen.getByRole("region", { name: "نتيجة اللصق" });
    expect(report.textContent).toContain("لُصق في الجدول ولم يُحفظ بعد: الخانات 5، الطلاب 2");
    expect(report.textContent).toContain("من " + S101 + " إلى " + S102);
    expect(saves()).toBe(before);
    expect(grades("s101")["history.ext1"]).toBeUndefined();
    fireEvent.click(button("حفظ العلامات (5)"));
    expect(await screen.findByText("حُفظت علامات 2 طلاب.")).toBeTruthy();
    expect([grades("s101")["history.alt"][0].exam, grades("s102")["history.ext2"][0].status, grades("s102")["history.alt"]]).toEqual([90, "absent", undefined]);
    expect(screen.queryByRole("region", { name: "نتيجة اللصق" })).toBeNull();
    expect(button("تراجع").disabled).toBe(true);
  });
  it("a paste that does not fit changes no cell and says why; a single typed value is left to the browser", async () => {
    await openSheet();
    type(cell(S101, H1), "55");
    paste(cell(S101, H1), "خارجي\n80\n");
    expect(screen.getByRole("alert").textContent).toContain("لم يُلصق شيء");
    expect([cell(S101, H1).value, cell(S102, H1).value]).toEqual(["55", ""]);
    paste(cell(S102, H1), "80\n70\n");                                                       // one row past the last student
    expect(cell(S102, H1).value).toBe("");
    fireEvent.click(button("إخفاء"));
    expect(paste(cell(S101, H1), "80")).toBe(true);
    expect(screen.queryByRole("region", { name: "نتيجة اللصق" })).toBeNull();
  });
  it("follows the names, and the order on the screen", async () => {
    await save("s102", 1, [grade("history.ext1", 50), grade("history.ext2", 50), grade("history.alt", 50)]);
    await openSheet();
    paste(cell(S101, H1), S102 + "\t61\n" + S101 + "\t81\nغريب\t10\n");
    expect([cell(S101, H1).value, cell(S102, H1).value]).toEqual(["81", "61"]);
    expect(screen.getByRole("region", { name: "نتيجة اللصق" }).textContent).toMatch(/تحلّ محلّ محفوظ: 1.*بحسب أسماء الطلاب.*غريب/);
    fireEvent.click(button("היסטוריה"));
    fireEvent.change(screen.getByLabelText("الترتيب"), { target: { value: "low" } });
    expect(names()).toEqual([S102, S101]);
    paste(cell(S102, H2), "62\n82\n");
    expect([cell(S102, H2).value, cell(S101, H2).value]).toEqual(["62", "82"]);
  });
  it("in a subject's own entry, a student who does not learn it takes a pasted grade only when the whole class is shown", async () => {
    render(<BagrutPage token={p.token[ALIA]} />);
    fireEvent.change(await screen.findByLabelText("العرض"), { target: { value: "cs5" } });
    paste(cell(S101, CSE), "\n70\n");                                                         // the class has a student who is not shown
    expect(screen.getByRole("region", { name: "نتيجة اللصق" }).textContent).toContain("لا يعرض من لا يتعلّم الموضوع");
    paste(cell(S101, CSE), S102 + "\t70\n" + S101 + "\t80\n");
    expect(screen.getByRole("region", { name: "نتيجة اللصق" }).textContent).toContain(S102 + ": لا يتعلّم هذا الموضوع");
    expect(cell(S101, CSE).value).toBe("80");
    fireEvent.click(screen.getByLabelText(/^كل طلاب الصف/));
    expect(screen.getByRole("region", { name: "نتيجة اللصق" }).textContent).not.toContain("انزاحت");   // that one went by the names
    paste(cell(S101, CSE), "81\n71\n");
    expect([cell(S101, CSE).value, cell(S102, CSE).value]).toEqual(["81", "71"]);
  });
});

describe("BGR48 undo and redo", () => {
  it("names the cell it changed, on the screen or not; another class starts anew; nothing while a save runs", async () => {
    await openSheet();
    type(cell(S101, H1), "80");
    fireEvent.click(button("מדעי המחשב 5 יח\"ל"));
    fireEvent.click(button("تراجع"));
    expect(screen.getByText("تراجع: " + S101 + " · " + H1)).toBeTruthy();
    fireEvent.click(button("إعادة"));
    fireEvent.click(button("كل المواضيع"));
    fireEvent.click(button("حفظ العلامات (1)"));
    fireEvent.keyDown(cell(S101, H1), { key: "z", code: "KeyZ", ctrlKey: true });             // the save is on its way
    expect(cell(S101, H1).value).toBe("80");
    expect(await screen.findByText("حُفظت علامات 1 طالب.")).toBeTruthy();
    expect(cell(S101, H1).value).toBe("80");
  });
  it("the coordinator who opens another class has nothing of the class before to undo; what was typed there stays", async () => {
    render(<BagrutPage token={p.token[fx.CARMEL]} />);
    fireEvent.click(await screen.findByRole("tab", { name: "الصفوف والعلامات" }));
    type(cell(S101, H1), "80");
    const room = screen.getByLabelText("الصف") as HTMLSelectElement;
    fireEvent.change(room, { target: { value: "cB" } });
    expect(button("تراجع").disabled).toBe(true);
    fireEvent.change(room, { target: { value: "cA" } });
    expect(cell(S101, H1).value).toBe("80");
  });
  it("typing in a cell is one step, a paste is one, «تجاهل غير المحفوظ» comes back; by the keyboard too, on an Arabic keyboard", async () => {
    await openSheet();
    fireEvent.focus(cell(S101, H1));
    type(cell(S101, H1), "8"); type(cell(S101, H1), "80");
    paste(cell(S101, H2), "70\n60\n");
    fireEvent.click(button("تراجع"));
    expect([cell(S101, H1).value, cell(S101, H2).value, cell(S102, H2).value]).toEqual(["80", "", ""]);
    expect(screen.queryByRole("region", { name: "نتيجة اللصق" })).toBeNull();
    fireEvent.click(button("إعادة"));
    expect(cell(S102, H2).value).toBe("60");
    fireEvent.click(button("تجاهل غير المحفوظ"));
    expect(cell(S101, H1).value).toBe("");
    fireEvent.click(button("تراجع"));
    expect([cell(S101, H1).value, cell(S102, H2).value]).toEqual(["80", "60"]);
    const input = cell(S101, HA); input.focus();
    fireEvent.keyDown(input, { key: "ئ", code: "KeyZ", ctrlKey: true });
    expect(cell(S102, H2).value).toBe("");
    fireEvent.keyDown(input, { key: "z", code: "KeyZ", ctrlKey: true });
    expect([cell(S101, H1).value, button("تراجع").disabled]).toEqual(["", true]);
    expect(document.activeElement).toBe(cell(S101, H1));                                      // the cell that changed
    fireEvent.keyDown(input, { key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true });
    expect(cell(S101, H1).value).toBe("80");
    fireEvent.keyDown(input, { key: "y", code: "KeyY", ctrlKey: true });
    expect(cell(S102, H2).value).toBe("60");
  });
  it("a value typed, cleared and typed again in a cell is its own step, never joined to the cell before", async () => {
    await openSheet();
    fireEvent.focus(cell(S101, H1)); type(cell(S101, H1), "80");
    fireEvent.focus(cell(S101, H2)); type(cell(S101, H2), "7"); type(cell(S101, H2), ""); type(cell(S101, H2), "9");
    fireEvent.click(button("تراجع"));
    expect([cell(S101, H1).value, cell(S101, H2).value]).toEqual(["80", ""]);
  });
  it("coming back to a cell and typing again is a step of its own; the steps stay when a save fails whole", async () => {
    await openSheet();
    fireEvent.focus(cell(S101, H1)); type(cell(S101, H1), "80");
    fireEvent.focus(cell(S101, H1)); type(cell(S101, H1), "90");
    fireEvent.click(button("تراجع"));
    expect(cell(S101, H1).value).toBe("80");
    await save("s101", 1, [grade("history.alt", 77)]);                                        // moved elsewhere: this student is refused
    fireEvent.click(button("حفظ العلامات (1)"));
    expect(await screen.findByText(/لم يُحفظ: تغيّر سجله/)).toBeTruthy();
    expect([cell(S101, H1).value, button("تراجع").disabled]).toEqual(["80", false]);
  });
});

it("BGR48 the arrows go up, down and along the row; inside a number they move the caret", async () => {
  await openSheet();
  const key = (input: HTMLInputElement, k: string) => { input.focus(); return fireEvent.keyDown(input, { key: k }); };
  key(cell(S101, H1), "ArrowDown"); expect(document.activeElement).toBe(cell(S102, H1));
  key(cell(S102, H1), "ArrowUp"); expect(document.activeElement).toBe(cell(S101, H1));
  key(cell(S101, H1), "ArrowLeft"); expect(document.activeElement).toBe(cell(S101, H2));
  key(cell(S101, HA), "ArrowLeft"); expect(document.activeElement).toBe(cell(S101, CSE));       // over the final, to the next subject
  key(cell(S101, H2), "ArrowRight"); expect(document.activeElement).toBe(cell(S101, H1));
  type(cell(S101, H1), "80"); cell(S101, H1).focus(); cell(S101, H1).setSelectionRange(1, 1);
  expect(key(cell(S101, H1), "ArrowLeft")).toBe(true);
  expect(document.activeElement).toBe(cell(S101, H1));
});

describe("BGR48 the order, and «الناقص فقط»", () => {
  it("the most missing first; the finals only for one subject; «الناقص فقط» counts and hides who has all his grades", async () => {
    await save("s101", 1, [grade("history.ext1", 90), grade("history.ext2", 90), grade("history.alt", 90)]);
    await openSheet();
    const order = () => screen.getByLabelText("الترتيب") as HTMLSelectElement;
    const options = () => Array.from(order().options).map(o => o.value);
    expect(options()).toEqual(["list", "name", "status", "missing"]);
    fireEvent.click(button("היסטוריה"));
    expect(options()).toEqual(["list", "name", "status", "missing", "low", "high"]);
    fireEvent.change(order(), { target: { value: "missing" } });
    expect(names()).toEqual([S102, S101]);
    fireEvent.change(order(), { target: { value: "high" } });
    expect(names()).toEqual([S101, S102]);
    fireEvent.click(button("كل المواضيع"));
    expect(order().value).toBe("list");
    fireEvent.click(button("היסטוריה"));
    fireEvent.click(screen.getByLabelText("الناقص فقط (1)"));
    expect(names()).toEqual([S102]);
    // typing the last grades does not take the row away before the save
    type(cell(S102, H1), "70"); type(cell(S102, H2), "70"); type(cell(S102, HA), "70");
    expect(names()).toEqual([S102]);
    fireEvent.click(button("حفظ العلامات (3)"));
    expect(await screen.findByText("لا علامة ناقصة: كل الخانات المعروضة مكتملة.")).toBeTruthy();
  });
  it("«الناقص فقط» never hides a student with something unsaved", async () => {
    await save("s102", 1, [grade("history.ext1", 90), grade("history.ext2", 90), grade("history.alt", 90)]);
    await openSheet();
    type(cell(S102, H1), "abc");
    fireEvent.click(screen.getByLabelText(/^الناقص فقط/));
    expect(names()).toEqual([S101, S102]);
    fireEvent.click(button("تجاهل غير المحفوظ"));
    expect(names()).toEqual([S101]);
  });
  it("«الناقص فقط» keeps the row being typed in when its cell is emptied, and a student whose save was refused", async () => {
    await save("s102", 1, [grade("history.ext1", 90), grade("history.ext2", 90), grade("history.alt", 90)]);
    await openSheet();
    fireEvent.click(screen.getByLabelText(/^الناقص فقط/));
    expect(names()).toEqual([S101]);
    fireEvent.click(screen.getByLabelText(/^الناقص فقط/));
    type(cell(S102, H1), "95");
    fireEvent.click(screen.getByLabelText(/^الناقص فقط/));
    type(cell(S102, H1), "90");                                                                  // what is stored: nothing unsaved
    expect(names()).toEqual([S101, S102]);
    type(cell(S102, H1), "95");
    await save("s102", 2, [grade("history.ext2", 91)]);                                          // moved elsewhere
    type(cell(S101, H1), "70");
    fireEvent.click(button("حفظ العلامات (2)"));
    expect(await screen.findByText(/لم يُحفظ: تغيّر سجله/)).toBeTruthy();
    type(cell(S102, H1), "90"); fireEvent.click(screen.getByLabelText(/^الناقص فقط/)); fireEvent.click(screen.getByLabelText(/^الناقص فقط/));
    expect(screen.queryAllByRole("rowheader").some(th => (th.textContent || "").includes(S102))).toBe(true);
  });
  it("a status word typed over a stored magen says the magen goes", async () => {
    await save("s101", 1, [{ kind: "grade.set", questionnaire: "cs.ext5", status: "graded", exam: 70, magen: 85, sessionId: null }]);
    await openSheet();
    const input = cell(S101, "מדעי המחשב 5 יח\"ל (הערכה חיצונית)"), td = input.closest("td") as HTMLElement;
    expect(td.textContent).toBe("مجين 85");
    paste(input, "غائب\n");
    expect(td.textContent).toBe("يُمحى المجين 85");
    expect(screen.getByRole("region", { name: "نتيجة اللصق" }).textContent).toContain("تمحو المجين المحفوظ");
    fireEvent.click(screen.getByLabelText("إظهار خانات المجين"));
    expect(td.textContent).toBe("يُمحى المجين 85");
  });
  it("the finals' view keeps an order, and has nothing of the entry", async () => {
    await openSheet();
    fireEvent.click(button("عرض النهائيات فقط"));
    const region = await screen.findByRole("region", { name: /^نظرة عامة: / });
    expect(Array.from((screen.getByLabelText("الترتيب") as HTMLSelectElement).options).map(o => o.value)).toEqual(["list", "name", "status"]);
    expect(screen.queryByLabelText(/^الناقص فقط/)).toBeNull();
    expect(screen.queryByRole("button", { name: "تراجع" })).toBeNull();
    expect(within(region).getAllByRole("rowheader")).toHaveLength(2);
  });
});
