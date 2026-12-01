// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { readLabTrace } from "./labTrace";
import LabTraceView from "./LabTraceView";
import type { DsTrace } from "../learning/activities/ds";
import { sameAnswer } from "./traceInsights";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";

// Visual lab V26 (docs/enterprise-csharp-trace-table-columns.md §11) — «املأ الجدول بنفسك»: the learner writes the NEXT row of the trace
// table before seeing it; «تحقّق» compares each cell with the recording, as a learner writes a value; «اكشف وانتقل» goes to its step.
// Practice only: no mark, nothing kept or sent.

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const SOURCE = ["class Program", "{", "    static void Main()", "    {", "        int i = 0, sum = 0;", "        string s = \"a\";",
  "        while (i < 2) { sum += i * 3; i++; }", "        Console.WriteLine(sum);", "    }", "}"].join("\n");
const v = (x: string) => ({ t: "v", s: x });
const f = (i: string, sum: string) => [{ name: "Main", call: 1, vars: [["i", v(i)], ["sum", v(sum)], ["s", v("\"a\"")]] }];
const STEPS = [
  { line: 3, note: "تبدأ العملية `Main`.", frames: [{ name: "Main", call: 1, vars: [] }], objs: [], out: "" },
  { line: 6, note: "", frames: f("0", "0"), objs: [], out: "" },
  { line: 7, note: "الشرط `i < 2` صحيح.", frames: f("0", "0"), objs: [], out: "" },
  { line: 7, note: "", frames: f("1", "0"), objs: [], out: "" },
  { line: 7, note: "الشرط `i < 2` صحيح.", frames: f("1", "0"), objs: [], out: "" },
  { line: 7, note: "", frames: f("2", "3"), objs: [], out: "" },
  { line: 8, note: "", frames: f("2", "3"), objs: [], out: "3\n" },
];
const TRACE = readLabTrace({ status: "success", stdout: "3\n", stderr: "", steps: STEPS }, SOURCE, "").trace as DsTrace;

describe("V26 — a cell as a learner writes it", () => {
  it("quotes optional, true / True alike, the same number however written, an empty cell empty — anything else as shown", () => {
    expect(sameAnswer("3", " 3 ")).toBe(true);
    expect(sameAnswer("3", "3.0")).toBe(true);
    expect(sameAnswer("3", "4")).toBe(false);
    expect(sameAnswer("\"a\"", "a")).toBe(true);
    expect(sameAnswer("\"a\"", "\"a\"")).toBe(true);
    expect(sameAnswer("'c'", "c")).toBe(true);
    expect(sameAnswer("True", "true")).toBe(true);
    expect(sameAnswer("False", "true")).toBe(false);
    expect(sameAnswer(null, "")).toBe(true);
    expect(sameAnswer(null, "0")).toBe(false);
    expect(sameAnswer("0", "")).toBe(false);
    expect(sameAnswer("null", "null")).toBe(true);
    expect(sameAnswer("\"ab\"", "a b")).toBe(false);
  });
});

describe("V26 — «املأ الجدول بنفسك» in the player", () => {
  const open = () => {
    render(<LabTraceView trace={TRACE} epoch={1} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "املأ الجدول بنفسك" }));
    return () => screen.getByTestId("lab-tt-practice");
  };
  const counter = () => within(screen.getByTestId("lab-trace-nav")).getByText(/\d+ \/ 7/).textContent;

  it("the next row's cells to write; «تحقّق» marks each, says the right value beside a wrong one, and counts", () => {
    const practice = open();
    expect(practice().textContent).toContain("الخطوة 2، السطر 6");
    const box = (name: string) => within(practice()).getByRole("textbox", { name: "قيمة " + name + " في الخطوة 2" });
    fireEvent.change(box("i"), { target: { value: "0" } });
    fireEvent.change(box("sum"), { target: { value: "1" } });
    fireEvent.change(box("s"), { target: { value: "a" } });
    fireEvent.click(within(practice()).getByRole("button", { name: "تحقّق" }));
    expect(screen.getByTestId("lab-tt-practice-result").textContent).toBe("صحيح 2 من 3. القيمة الصحيحة بجانب كل خطأ.");
    expect(screen.getAllByTestId("lab-tt-practice-expected").map(e => e.textContent)).toEqual(["0"]);
    fireEvent.change(box("sum"), { target: { value: "0" } });                       // a change clears the check
    expect(screen.getByTestId("lab-tt-practice-result").textContent).toBe("");
    fireEvent.click(within(practice()).getByRole("button", { name: "تحقّق" }));
    expect(screen.getByTestId("lab-tt-practice-result").textContent).toBe("أحسنت: كل القيم صحيحة (3 من 3).");
  });

  it("«اكشف وانتقل إليه» goes to its step: the row is in the table now, and the next one is asked; at the end, it says so", () => {
    const practice = open();
    fireEvent.click(within(practice()).getByRole("button", { name: "اكشف وانتقل إليه" }));
    expect(counter()).toBe("2 / 7");
    expect(within(screen.getByTestId("lab-trace-table")).getAllByRole("row")).toHaveLength(1 + 1);
    expect(practice().textContent).toContain("الخطوة 3، السطر 7");
    expect((within(practice()).getByRole("textbox", { name: "قيمة i في الخطوة 3" }) as HTMLInputElement).value).toBe("");   // a fresh row
    fireEvent.keyDown(document.body, { key: "End" });
    expect(screen.getByTestId("lab-tt-practice-done").textContent).toBe("لا سطر بعد هذا في الجدول: اكتمل.");
  });

  it("titles name the cells; the chosen columns only", () => {
    const practice = open();
    fireEvent.click(screen.getByTestId("lab-tt-columns-toggle"));
    const panel = screen.getByTestId("lab-tt-columns");
    fireEvent.click(within(panel).getByRole("checkbox", { name: "s" }));
    fireEvent.change(within(panel).getByRole("textbox", { name: "عنوان العمود sum" }), { target: { value: "المجموع" } });
    expect(within(practice()).getAllByRole("textbox").map(t => t.getAttribute("aria-label"))).toEqual(["قيمة i في الخطوة 2", "قيمة المجموع في الخطوة 2"]);
  });
});
