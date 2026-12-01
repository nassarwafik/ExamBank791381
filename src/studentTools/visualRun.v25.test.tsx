// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { readLabTrace } from "./labTrace";
import LabTraceView from "./LabTraceView";
import type { DsTrace } from "../learning/activities/ds";
import { callLabel, callTreeOf } from "./callTree";
import { specFor, traceTableText, traceTableWith } from "./traceInsights";
import { readTraceTableSpec } from "./traceTableSpec";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";

// Visual lab V25 (docs/enterprise-csharp-trace-table-columns.md §9) — recursion, read from the recorded steps only:
//   • R1 «النزول والصعود»: a called method's table with a row when each call begins (↓, its parameters) and one when it returns (↑, its
//     value), in the order they happen, indented by depth;
//   • R2 «ينتظر»: a waiting call in the tree says what it waits on — «3 * Fact(2)» when its line holds exactly one call of the method
//     (the recorder's call table agrees), else just the call it waits for;
//   • R3 «×N»: a call made again with the same plain arguments (Fib(1) in Fib(3)).

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const v = (s: string) => ({ t: "v", s });
const FACT = [
  "class Program", "{", "    static int Fact(int n)", "    {", "        if (n <= 1) return 1;", "        return n * Fact(n - 1);", "    }",
  "    static void Main()", "    {", "        int f = Fact(3);", "        Console.WriteLine(f);", "    }", "}",
].join("\n");
const main = (vars: unknown[] = []) => ({ name: "Main", call: 1, from: 0, vars });
const fact = (call: number, n: string, from: number) => ({ name: "Fact", call, from, vars: [["n", v(n)]] });
const F3 = fact(2, "3", 10), F2 = fact(3, "2", 6), F1 = fact(4, "1", 6);
const FACT_STEPS = [
  { line: 8, note: "تبدأ العملية `Main`.", frames: [main()], objs: [], out: "" },
  { line: 3, note: "تبدأ العملية `Fact`.", frames: [main(), F3], objs: [], out: "" },
  { line: 5, note: "الشرط `n <= 1` غير صحيح.", frames: [main(), F3], objs: [], out: "" },
  { line: 3, note: "تبدأ العملية `Fact`.", frames: [main(), F3, F2], objs: [], out: "" },
  { line: 5, note: "الشرط `n <= 1` غير صحيح.", frames: [main(), F3, F2], objs: [], out: "" },
  { line: 3, note: "تبدأ العملية `Fact`.", frames: [main(), F3, F2, F1], objs: [], out: "" },
  { line: 5, note: "الشرط `n <= 1` صحيح.", frames: [main(), F3, F2, F1], objs: [], out: "" },
  { line: 5, note: "العملية تُعيد `1`.", frames: [main(), F3, F2, F1], objs: [], out: "", ret: "1" },
  { line: 6, note: "العملية تُعيد `2`.", frames: [main(), F3, F2], objs: [], out: "", ret: "2" },
  { line: 6, note: "العملية تُعيد `6`.", frames: [main(), F3], objs: [], out: "", ret: "6" },
  { line: 10, note: "", frames: [main([["f", v("6")]])], objs: [], out: "" },
  { line: 11, note: "", frames: [main([["f", v("6")]])], objs: [], out: "6\n" },
];
const site = (line: number, name: string, arg: string) => [line, line, name, [["n", "value", arg, null]]];
const FACT_TRACE = readLabTrace({ status: "success", stdout: "6\n", stderr: "", steps: FACT_STEPS, calls: [site(10, "Fact", "3"), site(6, "Fact", "n - 1")] }, FACT, "").trace as DsTrace;

const FIB = [
  "class Program", "{", "    static int Fib(int n)", "    {", "        if (n < 2) return n;", "        return Fib(n - 1) + Fib(n - 2);", "    }",
  "    static void Main()", "    {", "        Console.WriteLine(Fib(3));", "    }", "}",
].join("\n");
const fib = (call: number, n: string) => ({ name: "Fib", call, from: call === 2 ? 10 : 6, vars: [["n", v(n)]] });
const enter = (fr: unknown[]) => ({ line: 3, note: "", frames: [main(), ...fr], objs: [], out: "" });
const leave = (fr: unknown[], r: string) => ({ line: 5, note: "العملية تُعيد `" + r + "`.", frames: [main(), ...fr], objs: [], out: "", ret: r });
const [B3, B2, B1a, B0, B1b] = [fib(2, "3"), fib(3, "2"), fib(4, "1"), fib(5, "0"), fib(6, "1")];
const FIB_STEPS = [
  { line: 8, note: "تبدأ العملية `Main`.", frames: [main()], objs: [], out: "" },
  enter([B3]), enter([B3, B2]), enter([B3, B2, B1a]), leave([B3, B2, B1a], "1"), enter([B3, B2, B0]), leave([B3, B2, B0], "0"),
  { ...leave([B3, B2], "1"), line: 6 }, enter([B3, B1b]), leave([B3, B1b], "1"), { ...leave([B3], "2"), line: 6 },
  { line: 10, note: "", frames: [main()], objs: [], out: "2\n" },
];
const FIB_TRACE = readLabTrace({ status: "success", stdout: "2\n", stderr: "", steps: FIB_STEPS,
  calls: [site(10, "Fib", "3"), site(6, "Fib", "n - 1"), site(6, "Fib", "n - 2")] }, FIB, "").trace as DsTrace;

describe("V25 R1 — «النزول والصعود»", () => {
  it("a row when each call begins and one when it returns, in order; the depth and the value it returns", () => {
    expect(FACT_TRACE).not.toBeNull();
    const spec = { ...specFor(FACT_TRACE, "Fact").spec, rows: "descent" as const };
    const t = traceTableWith(FACT_TRACE, FACT_TRACE.steps.length - 1, spec);
    expect(t.rows.map(r => [r.phase, r.call, r.depth, r.cells[0], r.ret])).toEqual([
      ["enter", 1, 1, "3", null], ["enter", 2, 2, "2", null], ["enter", 3, 3, "1", null],
      ["return", 3, 3, "1", "1"], ["return", 2, 2, "2", "2"], ["return", 1, 1, "3", "6"],
    ]);
    expect(traceTableWith(FACT_TRACE, 6, spec).rows.map(r => r.phase)).toEqual(["enter", "enter", "enter"]);   // built up to the step shown
    expect(traceTableText(t).split("\n")[6]).toBe("10\t6\t1\t1\t3\t\t6\t");
    expect(readTraceTableSpec({ ...spec })).toEqual(spec);   // kept on the device like any other mode
  });

  it("the player offers it for a called method only; ↓ and ↑ mark the rows", () => {
    render(<LabTraceView trace={FACT_TRACE} epoch={1} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    fireEvent.keyDown(document.body, { key: "End" });
    fireEvent.click(screen.getByTestId("lab-tt-columns-toggle"));
    const modes = () => [...(within(screen.getByTestId("lab-tt-columns")).getByTestId("lab-tt-rows") as HTMLSelectElement).options].map(o => o.value);
    expect(modes()).toEqual(["change", "step", "loop"]);                       // Main: no descent
    fireEvent.change(screen.getByTestId("lab-trace-table-method"), { target: { value: "Fact" } });
    expect(modes()).toEqual(["change", "step", "loop", "descent"]);
    fireEvent.change(within(screen.getByTestId("lab-tt-columns")).getByTestId("lab-tt-rows"), { target: { value: "descent" } });
    const rows = within(screen.getByTestId("lab-trace-table")).getAllByRole("row").slice(1);
    expect(rows.map(r => r.querySelector(".lab-tt-phase")?.textContent)).toEqual(["↓", "↓", "↓", "↑", "↑", "↑"]);
  });
});

describe("V25 R2 — what a waiting call waits on", () => {
  it("«3 * Fact(2)»: the line's expression with the waiting call's values and the awaited call in place", () => {
    const tree = callTreeOf(FACT_TRACE, 6)!;   // Fact(1) runs
    const byLabel = new Map([...tree.nodes.values()].map(n => [callLabel(n), n]));
    expect(byLabel.get("Fact(3)")!.waits).toEqual({ on: "Fact(2)", expr: "3 * Fact(2)" });
    expect(byLabel.get("Fact(2)")!.waits).toEqual({ on: "Fact(1)", expr: "2 * Fact(1)" });
    expect(byLabel.get("Main()")!.waits).toEqual({ on: "Fact(3)", expr: null });   // `int f = Fact(3);` adds nothing to the call
    expect(byLabel.get("Fact(1)")!.waits).toBeUndefined();                         // running, not waiting
    expect([...callTreeOf(FACT_TRACE, 10)!.nodes.values()].some(n => n.waits)).toBe(false);   // all returned
  });

  it("never a guess: two calls of the method on the line, or the call table disagreeing, say only the call awaited", () => {
    const tree = callTreeOf(FIB_TRACE, 3)!;   // Fib(1) runs, under Fib(2), under Fib(3)
    const fib3 = [...tree.nodes.values()].find(n => callLabel(n) === "Fib(3)")!;
    expect(fib3.waits).toEqual({ on: "Fib(2)", expr: null });
    const noTable = readLabTrace({ status: "success", stdout: "6\n", stderr: "", steps: FACT_STEPS }, FACT, "").trace as DsTrace;
    expect([...callTreeOf(noTable, 6)!.nodes.values()].find(n => callLabel(n) === "Fact(3)")!.waits).toEqual({ on: "Fact(2)", expr: null });
  });

  it("drawn under the waiting call, and said to a screen reader", () => {
    render(<LabTraceView trace={FACT_TRACE} epoch={1} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "شجرة الاستدعاءات" }));
    for (let i = 0; i < 6; i++) fireEvent.click(screen.getByRole("button", { name: "الخطوة التالية" }));
    expect(screen.getAllByTestId("lab-call-waits").map(t => t.textContent)).toEqual(["⏳ Fact(3)", "⏳ 3 * Fact(2)", "⏳ 2 * Fact(1)"]);
    expect(within(screen.getByTestId("lab-call-tree")).getByRole("img").getAttribute("aria-label")).toContain("Fact(3) ينتظر 3 * Fact(2)");
  });
});

describe("V25 R3 — a call made again with the same arguments", () => {
  it("Fib(1) twice in Fib(3): «×2» on both, counted as the calls come; never for arguments that are not plain values", () => {
    expect(callTreeOf(FIB_TRACE, 7)!.nodes.size).toBe(5);
    expect([...callTreeOf(FIB_TRACE, 7)!.nodes.values()].filter(n => n.same).length).toBe(0);   // only one Fib(1) so far
    const tree = callTreeOf(FIB_TRACE, FIB_TRACE.steps.length - 1)!;
    expect([...tree.nodes.values()].filter(n => n.same).map(n => callLabel(n) + " ×" + n.same)).toEqual(["Fib(1) ×2", "Fib(1) ×2"]);
    const refs = readLabTrace({ status: "success", stdout: "", stderr: "", steps: [
      { line: 8, note: "", frames: [main()], objs: [{ id: 1, k: "array", type: "int[]", items: ["1"] }], out: "" },
      { line: 3, note: "", frames: [main(), { name: "Fib", call: 2, vars: [["a", { t: "ref", id: 1 }]] }], objs: [{ id: 1, k: "array", type: "int[]", items: ["1"] }], out: "" },
      { line: 3, note: "", frames: [main(), { name: "Fib", call: 3, vars: [["a", { t: "ref", id: 1 }]] }], objs: [{ id: 1, k: "array", type: "int[]", items: ["2"] }], out: "" },
    ] }, FIB, "").trace as DsTrace;
    expect([...callTreeOf(refs, 2)!.nodes.values()].some(n => n.same)).toBe(false);   // the same array, other contents: not «the same call»
  });

  it("drawn as «×2», and said to a screen reader", () => {
    render(<LabTraceView trace={FIB_TRACE} epoch={1} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "شجرة الاستدعاءات" }));
    fireEvent.keyDown(document.body, { key: "End" });
    expect(screen.getAllByTestId("lab-call-same").map(t => t.textContent)).toEqual(["×2", "×2"]);
    expect(within(screen.getByTestId("lab-call-tree")).getByRole("img").getAttribute("aria-label")).toContain("استدعاءات تكرّرت بالوسائط نفسها: Fib(1) 2 مرات");
  });
});
