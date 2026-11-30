// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { readLabTrace, type LabTraceOptions } from "./labTrace";
import LabTraceView from "./LabTraceView";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner } from "./csharpToolRun";
import type { DsTrace } from "../learning/activities/ds";
import { specFor, traceTableText, traceTableWith } from "./traceInsights";
import { readLabColumns, readTraceTableSpec, watchOf, type LabColumnsResult, type TraceTableSpec } from "./traceTableSpec";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";

// Visual lab V24 (docs/enterprise-csharp-trace-table-columns.md §10) — EXPRESSION COLUMNS: an expression the user writes, evaluated by
// the recorder in C# at every step (tools/csharp-lab/Watch.cs; proven in Chromium by golden.mjs, its guards by a mutation campaign).
// Here, the page: each step's values (`w`) and the run's `watch` read strictly; the column shows C#'s value or «⚠ the exception»; only
// a planted expression is a column of the table; «أضف عمودًا» in the panel, said accepted / refused / to be computed by a new recording;
// the expressions sent with the visual run, and checked by the compiler before it.

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const SOURCE = ["class Program", "{", "    static void Main()", "    {", "        int n = 12, sum = 0, count = 0;", "        while (n > 0) { sum += n % 10; n /= 10; count++; }",
  "        Console.WriteLine(sum / count);", "    }", "}"].join("\n");
const v = (s: string) => ({ t: "v", s });
const frame = (n: string, sum: string, count: string, w: unknown[]) => [{ name: "Main", call: 1, vars: [["n", v(n)], ["sum", v(sum)], ["count", v(count)]], w }];
const STEPS = [
  { line: 3, note: "تبدأ العملية `Main`.", frames: [{ name: "Main", call: 1, vars: [] }], objs: [], out: "" },
  { line: 5, note: "", frames: frame("12", "0", "0", [[0, v("2")], [1, { e: "DivideByZeroException" }]]), objs: [], out: "" },
  { line: 6, note: "الشرط `n > 0` صحيح.", frames: frame("12", "0", "0", [[0, v("2")], [1, { e: "DivideByZeroException" }]]), objs: [], out: "" },
  { line: 6, note: "", frames: frame("1", "2", "1", [[0, v("1")], [1, v("2")]]), objs: [], out: "" },
  { line: 6, note: "الشرط `n > 0` صحيح.", frames: frame("1", "2", "1", [[0, v("1")], [1, v("2")]]), objs: [], out: "" },
  { line: 6, note: "", frames: frame("0", "3", "2", [[0, v("0")], [1, v("1")]]), objs: [], out: "" },
  { line: 7, note: "", frames: frame("0", "3", "2", [[0, v("0")], [1, v("1")]]), objs: [], out: "1\n" },
];
const WATCH = [{ method: "Main", text: "n % 10", ok: true, reason: null }, { method: "Main", text: "sum / count", ok: true, reason: null },
  { method: "Main", text: "count++", ok: false, reason: "يغيّر قيمة (++ أو --): العمود يقرأ فقط." }];
const LAB = { status: "success", stdout: "1\n", stderr: "", steps: STEPS, watch: WATCH };
const TRACE = readLabTrace(LAB, SOURCE, "").trace as DsTrace;
const last = TRACE.steps.length - 1;
const withExprs = (...texts: string[]): TraceTableSpec => {
  const base = specFor(TRACE, "Main").spec;
  return { ...base, columns: [...base.columns.filter(c => !c.expr), ...texts.map(text => ({ method: "Main", text, on: true, expr: true as const }))] };
};

describe("V24 — read strictly", () => {
  it("each step's values and the run's watch; anything malformed makes the trace unreadable", () => {
    expect(TRACE).not.toBeNull();
    expect(TRACE.steps[1].frames[0].w).toEqual([{ k: 0, s: "2" }, { k: 1, s: null, e: "DivideByZeroException" }]);
    expect(TRACE.watch).toEqual(WATCH);
    const bad = (w: unknown) => readLabTrace({ ...LAB, steps: [STEPS[0], { ...STEPS[1], frames: [{ ...STEPS[1].frames[0], w }] }] }, SOURCE, "").trace;
    expect(bad([[0, v("1")]])).not.toBeNull();
    for (const w of [[[12, v("1")]], [[0, v("1")], [0, v("2")]], [[0, { t: "ref", id: 1 }]], [[0, { e: "not a name!" }]], [[0, { e: "X", s: "1" }]], "x", Array.from({ length: 13 }, (_, k) => [k % 12, v("1")])])
      expect(bad(w)).toBeNull();
    expect(readLabTrace({ ...LAB, watch: [{ method: "Main", text: "x".repeat(121), ok: true }] }, SOURCE, "").trace).toBeNull();
    expect(readLabTrace({ ...LAB, watch: [{ method: "Main", text: "n", ok: "yes" }] }, SOURCE, "").trace).toBeNull();
  });

  it("an expression column in a spec kept on the device: its text as written (not a variable's shape), at most 12, no control character", () => {
    const spec = withExprs("n % 10", "a[i] > max && s.Length < 3");
    expect(readTraceTableSpec(JSON.parse(JSON.stringify(spec)))).toEqual(spec);
    expect(readTraceTableSpec({ ...spec, columns: [{ method: "Main", text: "n % 10", on: true }] })).toBeNull();          // not a variable
    expect(readTraceTableSpec({ ...spec, columns: [{ method: "Main", text: "n\u0000", on: true, expr: true }] })).toBeNull();
    expect(readTraceTableSpec({ ...spec, columns: [{ method: "Main", text: "n", on: true, expr: "yes" }] })).toBeNull();
    expect(readTraceTableSpec({ ...spec, columns: Array.from({ length: 13 }, (_, i) => ({ method: "Main", text: "n + " + i, on: true, expr: true })) })).toBeNull();
    expect(watchOf({ Main: spec, Other: { ...spec, method: "Other", columns: [{ method: "Other", text: "x", on: false, expr: true }] } }))
      .toEqual([{ method: "Main", text: "n % 10" }, { method: "Main", text: "a[i] > max && s.Length < 3" }]);   // switched on only
  });
});

describe("V24 — the table", () => {
  it("C#'s value at each step, «⚠» for an exception; only a planted expression is a column", () => {
    const t = traceTableWith(TRACE, last, withExprs("n % 10", "sum / count", "count++", "never asked"));
    expect(t.columns).toEqual(["n", "sum", "count", "n % 10", "sum / count"]);
    expect(t.rows.map(r => r.cells.slice(3))).toEqual([["2", "⚠ DivideByZeroException"], ["2", "⚠ DivideByZeroException"], ["1", "2"], ["1", "2"], ["0", "1"], ["0", "1"]]);
    expect(traceTableText(t).split("\n")[0]).toBe("الخطوة\tالسطر\tn\tsum\tcount\tn % 10\tsum / count\tالشرط\tالناتج");
    expect(specFor(TRACE, "Main", withExprs("n % 10", "never asked")).missing).toEqual([]);   // an expression column is never «missing»: its note says
  });

  it("the panel: «أضف عمودًا»; each expression said computed, refused (why), or computed by a new recording — with «أعد التشغيل المرئي»", () => {
    const rerun = vi.fn();
    render(<LabTraceView trace={TRACE} epoch={1} onRerun={rerun} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    fireEvent.keyDown(document.body, { key: "End" });
    fireEvent.click(screen.getByTestId("lab-tt-columns-toggle"));
    const panel = screen.getByTestId("lab-tt-columns");
    const add = (text: string) => { fireEvent.change(within(panel).getByTestId("lab-tt-expr-input"), { target: { value: text } }); fireEvent.click(within(panel).getByRole("button", { name: "أضف" })); };
    add("n % 10");
    add("count++");
    add("n * 3");
    // the expressions this recording computed are listed already (n % 10, sum / count): «n % 10» written again adds nothing
    expect(within(panel).getAllByTestId("lab-tt-expr-note").map(n => n.textContent)).toEqual(["✓ يُحسب في كل خطوة.", "✓ يُحسب في كل خطوة.", "لا يُحسب: يغيّر قيمة (++ أو --): العمود يقرأ فقط.", "يُحسب بعد «أعد التشغيل المرئي»."]);
    const heads = within(screen.getByTestId("lab-trace-table")).getAllByRole("columnheader").map(h => h.textContent);
    expect(heads).toEqual(["الخطوة", "السطر", "n", "sum", "count", "n % 10", "sum / count", "الشرط", "الناتج"]);
    fireEvent.click(within(panel).getByRole("button", { name: "أعد التشغيل المرئي" }));
    expect(rerun).toHaveBeenCalledOnce();
    add("n * 3");                                                                    // the same column twice: not added
    expect(within(panel).getAllByTestId("lab-tt-expr-note")).toHaveLength(4);
    fireEvent.click(within(panel).getByRole("button", { name: "احذف العمود count++" }));
    expect(within(panel).getAllByTestId("lab-tt-expr-note")).toHaveLength(3);
  });
});

describe("V24 — the editor: sent with the visual run, checked before it", () => {
  it("the expression written before the run is checked by the compiler, then sent with «تشغيل مرئي»", async () => {
    const traced: LabTraceOptions[] = [];
    const checks: unknown[] = [];
    const proposal = (asked?: { method: string; text: string }[]): LabColumnsResult => readLabColumns({ status: "ok",
      methods: [{ name: "Main", line: 3, columns: [{ text: "n", kind: "var", type: "int", on: true }] }],
      checks: (asked ?? []).map(c => ({ ...c, ok: c.text !== "count++", reason: c.text === "count++" ? "يغيّر قيمة (++ أو --): العمود يقرأ فقط." : null })) });
    const r: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }),
      trace: async (_s, _i, _sig, o) => { traced.push(o ?? {}); return readLabTrace(LAB, SOURCE, ""); },
      columns: async (_s, _sig, c) => { checks.push(c ?? []); return proposal(c); } };
    render(<CSharpEditorTool runner={r} />);
    fireEvent.change(within(screen.getByTestId("csharp-editor-program")).getByRole("textbox"), { target: { value: SOURCE } });
    const toggle = await screen.findByTestId("csharp-table-setup-toggle");
    await waitFor(() => expect((toggle as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(toggle);
    const panel = await screen.findByTestId("csharp-tt-columns");
    fireEvent.change(within(panel).getByTestId("lab-tt-expr-input"), { target: { value: "n % 10" } });
    fireEvent.click(within(panel).getByRole("button", { name: "أضف" }));
    await waitFor(() => expect(within(screen.getByTestId("csharp-tt-columns")).getByTestId("lab-tt-expr-note").textContent).toBe("✓ يُقبل."));
    expect(checks.at(-1)).toEqual([{ method: "Main", text: "n % 10" }]);
    fireEvent.change(within(screen.getByTestId("csharp-tt-columns")).getByTestId("lab-tt-expr-input"), { target: { value: "count++" } });
    fireEvent.click(within(screen.getByTestId("csharp-tt-columns")).getByRole("button", { name: "أضف" }));
    await waitFor(() => expect(within(screen.getByTestId("csharp-tt-columns")).getAllByTestId("lab-tt-expr-note")[1].textContent).toBe("لا يُقبل: يغيّر قيمة (++ أو --): العمود يقرأ فقط."));
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await screen.findByTestId("csharp-trace", {}, { timeout: 5000 });
    expect(traced[0].watch).toEqual([{ method: "Main", text: "n % 10" }, { method: "Main", text: "count++" }]);   // the lab refuses it again, itself
  });
});
