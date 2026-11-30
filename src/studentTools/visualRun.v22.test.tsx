// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import { readLabTrace } from "./labTrace";
import LabTraceView from "./LabTraceView";
import type { DsTrace } from "../learning/activities/ds";
import { columnValue, defaultSpec, specFor, traceTable, traceTableText, traceTableWith } from "./traceInsights";
import { programKey, readTraceTableSpec, readTraceTableStore, storeWith, type TraceTableSpec } from "./traceTableSpec";
import { readDevicePref } from "../ui/devicePrefs";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";

// Visual lab V22 (docs/enterprise-csharp-trace-table-columns.md §3, §5) — «أعمدة جدول التتبّع»:
//   • columnCandidates: today's columns switched on, more offered switched off (a length, a field, a static field, a caller's variable);
//   • the automatic table is the default spec (pinned: traceTable === traceTableWith(defaultSpec));
//   • traceTableWith: the columns switched on in their order, the user's titles, fixed columns hidden, rows by change / step / loop;
//   • specFor: what the user chose, in its order, then what this recording proposes new; a column no longer recorded is «missing»;
//   • strict readers for what is kept on this device; the panel «الأعمدة…» in the player; kept across a re-recording and on the device.

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const SOURCE = [
  "class Program", "{",
  "    static int Sum(int[] a, int n)", "    {", "        if (n == 0) return 0;", "        return a[n - 1] + Sum(a, n - 1);", "    }",
  "    static void Main()", "    {",
  "        int[] arr = { 4, 7 };", "        Person p = new Person();", "        int total = 0;",
  "        for (int i = 0; i < arr.Length; i++)", "        {", "            total += arr[i];", "        }",
  "        int s = Sum(arr, 1);", "    }", "}",
].join("\n");
const v = (s: string) => ({ t: "v", s });
const ref = (id: number) => ({ t: "ref", id });
const ARR = { id: 1, k: "array", type: "int[]", items: ["4", "7"] };
const P = { id: 2, k: "obj", type: "Person", fields: [["Age", v("20")], ["Name", v("\"Ali\"")]] };
const OBJS = [ARR, P];
const STATICS = [{ name: "Counter", vars: [["Made", v("1")]] }];
const main = (vars: unknown[]) => ({ name: "Main", call: 1, vars: [["arr", ref(1)], ["p", ref(2)], ...vars] });
const sum = (call: number, n: string) => ({ name: "Sum", call, vars: [["a", ref(1)], ["n", v(n)]] });
const at = (total: string, i?: string) => [["total", v(total)], ...(i === undefined ? [] : [["i", v(i)]])];
const STEPS = [
  { line: 8, note: "تبدأ العملية `Main`.", frames: [{ name: "Main", call: 1, vars: [] }], objs: [], out: "" },
  { line: 12, note: "", frames: [main(at("0"))], objs: OBJS, out: "", statics: STATICS },
  { line: 13, note: "الشرط `i < arr.Length` صحيح.", frames: [main(at("0", "0"))], objs: OBJS, out: "", statics: STATICS },
  { line: 15, note: "", frames: [main(at("4", "0"))], objs: OBJS, out: "", statics: STATICS },
  { line: 13, note: "الشرط `i < arr.Length` صحيح.", frames: [main(at("4", "1"))], objs: OBJS, out: "", statics: STATICS },
  { line: 15, note: "", frames: [main(at("11", "1"))], objs: OBJS, out: "", statics: STATICS },
  { line: 13, note: "الشرط `i < arr.Length` غير صحيح.", frames: [main(at("11", "2"))], objs: OBJS, out: "", statics: STATICS },
  { line: 3, note: "", frames: [main(at("11")), sum(2, "1")], objs: OBJS, out: "", statics: STATICS },
  { line: 5, note: "الشرط `n == 0` غير صحيح.", frames: [main(at("11")), sum(2, "1")], objs: OBJS, out: "", statics: STATICS },
  { line: 3, note: "", frames: [main(at("11")), sum(2, "1"), sum(3, "0")], objs: OBJS, out: "", statics: STATICS },
  { line: 5, note: "العملية تُعيد `0`.", frames: [main(at("11")), sum(2, "1"), sum(3, "0")], objs: OBJS, out: "", statics: STATICS, ret: "0" },
  { line: 6, note: "العملية تُعيد `4`.", frames: [main(at("11")), sum(2, "1")], objs: OBJS, out: "", statics: STATICS, ret: "4" },
  { line: 17, note: "", frames: [main([...at("11"), ["s", v("4")]])], objs: OBJS, out: "", statics: STATICS },
];
const LAB = { status: "success", stdout: "", stderr: "", steps: STEPS, pointers: [["arr", "i"], ["a", "n-1"]] };
const TRACE = readLabTrace(LAB, SOURCE, "").trace as DsTrace;
const last = TRACE.steps.length - 1;
const cols = (spec: TraceTableSpec) => spec.columns.map(c => (c.method === spec.method ? "" : c.method + ".") + c.text + (c.on ? "" : " (off)"));

describe("V22 — the columns proposed from the recording", () => {
  it("today's columns switched on; a length, a field, a static field, a caller's variable offered switched off", () => {
    expect(TRACE).not.toBeNull();
    expect(cols(defaultSpec(TRACE, "Main"))).toEqual(["total", "i", "s", "arr[i]", "arr.Length (off)", "p.Age (off)", "p.Name (off)", "Counter.Made (off)"]);
    expect(cols(defaultSpec(TRACE, "Sum"))).toEqual(["n", "a[n-1]", "a.Length (off)", "Counter.Made (off)", "Main.total (off)"]);
    // the switched-on ones are exactly the automatic table's (pinned: the automatic table IS the default spec)
    expect(traceTable(TRACE, last, "Sum")).toEqual(traceTableWith(TRACE, last, defaultSpec(TRACE, "Sum")));
    expect(traceTable(TRACE, last).columns).toEqual(["total", "i", "s", "arr[i]"]);
    expect(specFor(TRACE, "Main", null)).toEqual({ spec: defaultSpec(TRACE, "Main"), missing: [] });
  });

  it("each value read from the step, never guessed", () => {
    const s = TRACE.steps[9];   // inside Sum(0), called by Sum(1), called by Main
    expect(columnValue({ method: "Sum", text: "n", on: true }, s, "Sum")).toBe("0");
    expect(columnValue({ method: "Sum", text: "a.Length", on: true }, s, "Sum")).toBe("2");
    expect(columnValue({ method: "Main", text: "total", on: true }, s, "Sum")).toBe("11");       // the nearest caller's frame
    expect(columnValue({ method: "Main", text: "p.Age", on: true }, TRACE.steps[3], "Main")).toBe("20");
    expect(columnValue({ method: "Main", text: "Counter.Made", on: true }, TRACE.steps[3], "Main")).toBe("1");
    expect(columnValue({ method: "Main", text: "p.Missing", on: true }, TRACE.steps[3], "Main")).toBeNull();
    expect(columnValue({ method: "Main", text: "arr.Count", on: true }, TRACE.steps[3], "Main")).toBeNull();   // an array has Length
    expect(columnValue({ method: "Other", text: "x", on: true }, s, "Sum")).toBeNull();
    const clipped = { ...TRACE.steps[3], objs: [{ id: 1, k: "array" as const, type: "int[]", items: ["4", "…"] }, P as never] };
    expect(columnValue({ method: "Main", text: "arr.Length", on: true }, clipped, "Main")).toBeNull();      // clipped: not known
  });
});

describe("V22 — the table of a spec", () => {
  const base = defaultSpec(TRACE, "Main");
  const on = (spec: TraceTableSpec, ...texts: string[]): TraceTableSpec => ({ ...spec, columns: spec.columns.map(c => ({ ...c, on: texts.includes(c.text) })) });

  it("the columns switched on, in the spec's order, under their titles; hidden fixed columns left out of the copy too", () => {
    const spec: TraceTableSpec = { ...on(base, "i", "total", "p.Age"), hide: ["line", "out"] };
    spec.columns = [spec.columns[1], spec.columns[0], ...spec.columns.slice(2)];   // i before total
    spec.columns[1] = { ...spec.columns[1], title: "المجموع" };
    const t = traceTableWith(TRACE, last, spec);
    expect(t.columns).toEqual(["i", "total", "p.Age"]);
    expect(t.titles).toEqual([null, "المجموع", null]);
    expect(t.show).toMatchObject({ step: true, line: false, call: false, depth: false, cond: true, ret: false, out: false });
    const lines = traceTableText(t).split("\n");
    expect(lines[0]).toBe("الخطوة\ti\tالمجموع\tp.Age\tالشرط");
    expect(lines[1]).toBe("2\t\t0\t20\t");
  });

  it("rows «عند تغيّر قيمة» count only the columns shown; «كل خطوة»; «كل دورة» = each test of the loop's condition", () => {
    expect(traceTableWith(TRACE, last, on(base, "total", "i", "s", "arr[i]")).rows.map(r => r.step)).toEqual([1, 2, 3, 4, 5, 6, 12]);
    // only `s` shown: rows where it changed, a condition was tested — no row for total += …
    expect(traceTableWith(TRACE, last, on(base, "s")).rows.map(r => r.step)).toEqual([2, 4, 6, 12]);
    expect(traceTableWith(TRACE, last, { ...base, rows: "step" }).rows.map(r => r.step)).toEqual([0, 1, 2, 3, 4, 5, 6, 12]);
    const loop = traceTableWith(TRACE, last, { ...on(base, "i", "total"), rows: "loop" });
    expect(loop.columns).toEqual(["total", "i"]);   // the spec's order
    expect(loop.rows.map(r => [r.step, ...r.cells])).toEqual([[2, "0", "0"], [4, "4", "1"], [6, "11", "2"]]);
    expect(traceTableWith(TRACE, 4, { ...base, rows: "loop" }).rows.map(r => r.step)).toEqual([2, 4]);   // built up to the step shown
  });

  it("a called method: a caller's variable as a column; every call numbered with its depth and what it returns", () => {
    const spec = specFor(TRACE, "Sum").spec;
    spec.columns = spec.columns.map(c => (c.text === "total" ? { ...c, on: true } : c));
    const t = traceTableWith(TRACE, last, spec);
    expect(t.columns).toEqual(["n", "a[n-1]", "Main.total"]);
    expect(t.rows.map(r => [r.call, r.depth, ...r.cells, r.ret])).toEqual([
      [1, 1, "1", "4", "11", null], [1, 1, "1", "4", "11", null], [2, 2, "0", null, "11", null], [2, 2, "0", null, "11", "0"], [1, 1, "1", "4", "11", "4"],
    ]);
  });
});

describe("V22 — what the user chose, merged with the recording", () => {
  it("kept in its order with its titles; new proposals after it; a column no longer recorded is missing, and left out of the table", () => {
    const saved: TraceTableSpec = { v: 1, method: "Main", hide: ["cond"], rows: "change",
      columns: [{ method: "Main", text: "old", on: true }, { method: "Main", text: "total", on: true, title: "المجموع" }, { method: "Main", text: "i", on: false }] };
    const { spec, missing } = specFor(TRACE, "Main", saved);
    expect(cols(spec)).toEqual(["old", "total", "i (off)", "s", "arr[i]", "arr.Length (off)", "p.Age (off)", "p.Name (off)", "Counter.Made (off)"]);
    expect(spec.columns[1].title).toBe("المجموع");
    expect(missing.map(c => c.text)).toEqual(["old"]);
    expect(traceTableWith(TRACE, last, spec).columns).toEqual(["total", "s", "arr[i]"]);
    expect(specFor(TRACE, "Sum", saved).spec).toEqual(defaultSpec(TRACE, "Sum"));   // another method's spec is not this one's
  });
});

describe("V22 — strict readers (what is kept on this device is data)", () => {
  const good: TraceTableSpec = { v: 1, method: "Main", columns: [{ method: "Main", text: "a[n-1]", on: true, title: "خانة" }, { method: "Main", text: "p.Age", on: false }], hide: ["line"], rows: "loop" };
  it("a good spec is read as it is; anything malformed is refused whole", () => {
    expect(readTraceTableSpec(JSON.parse(JSON.stringify(good)))).toEqual(good);
    const bad: unknown[] = [
      null, [], { ...good, v: 2 }, { ...good, rows: "sometimes" }, { ...good, hide: ["line", "line"] }, { ...good, hide: ["width"] },
      { ...good, method: "" }, { ...good, method: "M\u0000" },
      { ...good, columns: [good.columns[0], good.columns[0]] },                                    // the same column twice
      { ...good, columns: [{ method: "Main", text: "i++", on: true }] },                           // not a column
      { ...good, columns: [{ method: "Main", text: "a; b", on: true }] },
      { ...good, columns: [{ method: "Main", text: "x", on: "yes" }] },
      { ...good, columns: [{ method: "Main", text: "x", on: true, title: "<b>x</b>" }] },          // a title is text, never markup
      { ...good, columns: [{ method: "Main", text: "x", on: true, title: "" }] },
      { ...good, columns: [{ method: "Main", text: "x", on: true, title: "t".repeat(41) }] },
      { ...good, columns: Array.from({ length: 49 }, (_, i) => ({ method: "Main", text: "x" + i, on: true })) },
    ];
    for (const b of bad) expect(readTraceTableSpec(b)).toBeNull();
  });

  it("the store: programs by fingerprint, the latest first, at most 20; a malformed store is refused", () => {
    const k = programKey(TRACE.lines);
    expect(k).toMatch(/^[0-9a-f]{8}$/);
    expect(programKey(TRACE.lines)).toBe(k);
    expect(programKey([...TRACE.lines, "// edited"])).not.toBe(k);
    let store = storeWith(null, k, [good]);
    expect(readTraceTableStore(JSON.parse(JSON.stringify(store)))).toEqual(store);
    for (let i = 0; i < 25; i++) store = storeWith(store, i.toString(16).padStart(8, "0"), [good]);
    expect(store.programs).toHaveLength(20);
    expect(store.programs[0].key).toBe("00000018");
    expect(storeWith(store, "00000018", []).programs).toHaveLength(19);   // nothing chosen: the program is forgotten
    expect(readTraceTableStore({ v: 1, programs: [{ key: "XYZ", specs: [] }] })).toBeNull();
    expect(readTraceTableStore({ v: 1, programs: [{ key: k, specs: [good, good] }] })).toBeNull();
    expect(readTraceTableStore({ v: 1, programs: [{ key: k, specs: [] }, { key: k, specs: [] }] })).toBeNull();
    expect(readTraceTableStore({ v: 1, programs: [{ key: k, specs: [{ ...good, v: 0 }] }] })).toBeNull();
  });
});

describe("V22 — «الأعمدة…» in the player", () => {
  const open = () => {
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    fireEvent.keyDown(document.body, { key: "End" });
    fireEvent.click(screen.getByTestId("lab-tt-columns-toggle"));
    return screen.getByTestId("lab-tt-columns");
  };
  const table = () => screen.getByTestId("lab-trace-table");
  const heads = () => within(table()).getAllByRole("columnheader").map(h => h.textContent);

  it("closed by default: the table as before; the panel switches columns, orders them, titles them, hides fixed ones, sets the rows", () => {
    render(<LabTraceView trace={TRACE} epoch={1} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    fireEvent.keyDown(document.body, { key: "End" });
    expect(screen.queryByTestId("lab-tt-columns")).toBeNull();
    expect(heads()).toEqual(["الخطوة", "السطر", "total", "i", "s", "arr[i]", "الشرط", "الناتج"]);
    fireEvent.click(screen.getByTestId("lab-tt-columns-toggle"));
    const panel = screen.getByTestId("lab-tt-columns");
    fireEvent.click(within(panel).getByRole("checkbox", { name: "s" }));
    fireEvent.click(within(panel).getByRole("checkbox", { name: "arr[i]" }));
    fireEvent.click(within(panel).getByRole("checkbox", { name: "p.Age" }));
    fireEvent.click(within(panel).getByRole("button", { name: "انقل i إلى الأعلى" }));
    fireEvent.change(within(panel).getByRole("textbox", { name: "عنوان العمود total" }), { target: { value: "المجموع<>" } });
    fireEvent.click(within(panel).getByRole("checkbox", { name: "السطر" }));
    expect(heads()).toEqual(["الخطوة", "i", "المجموع total", "p.Age", "الشرط", "الناتج"]);
    fireEvent.change(within(panel).getByTestId("lab-tt-rows"), { target: { value: "loop" } });
    expect(within(table()).getAllByRole("row")).toHaveLength(1 + 3);
    fireEvent.click(within(panel).getByRole("button", { name: "استعد المقترح" }));
    expect(heads()).toEqual(["الخطوة", "السطر", "total", "i", "s", "arr[i]", "الشرط", "الناتج"]);
    expect(readDevicePref("labTraceTables", readTraceTableStore)?.programs ?? []).toEqual([]);   // the automatic table is kept as nothing
  });

  it("kept on this device for the program, and across a re-recording of an edited program; a column it no longer has is said", () => {
    const { unmount } = render(<LabTraceView trace={TRACE} epoch={1} />);
    let panel = open();
    fireEvent.click(within(panel).getByRole("checkbox", { name: "i" }));
    expect(readDevicePref("labTraceTables", readTraceTableStore)?.programs[0]).toMatchObject({ key: programKey(TRACE.lines) });
    unmount();
    render(<LabTraceView trace={TRACE} epoch={1} />);
    open();
    expect(heads()).toEqual(["الخطوة", "السطر", "total", "s", "arr[i]", "الشرط", "الناتج"]);   // still without i
    cleanup();
    // an edited program (other lines), re-recorded without `s`: the choice stays; `s` is said to be missing
    const edited = readLabTrace({ ...LAB, steps: STEPS.slice(0, 7) }, SOURCE + "\n// edited", "").trace as DsTrace;
    const { rerender } = render(<LabTraceView trace={TRACE} epoch={1} />);
    rerender(<LabTraceView trace={edited} epoch={2} />);
    panel = open();
    expect(heads()).toEqual(["الخطوة", "السطر", "total", "arr[i]", "الشرط", "الناتج"]);
    expect(within(panel).getByRole("checkbox", { name: "s" })).toHaveProperty("disabled", true);
    expect(within(panel).getByText("غير موجود في هذا التسجيل")).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: "احذف العمود s" }));   // V24: each «احذف» names its column
    expect(within(panel).queryByRole("checkbox", { name: "s" })).toBeNull();
  });

  it("a called method's fixed columns (the call, the depth, what it returns) can be hidden too", () => {
    render(<LabTraceView trace={TRACE} epoch={1} />);
    open();
    fireEvent.change(within(table()).getByTestId("lab-trace-table-method"), { target: { value: "Sum" } });
    expect(heads()).toEqual(["الخطوة", "السطر", "الاستدعاء", "العمق", "n", "a[n-1]", "الشرط", "تُعيد", "الناتج"]);
    const now = screen.getByTestId("lab-tt-columns");
    fireEvent.click(within(now).getByRole("checkbox", { name: "العمق" }));
    fireEvent.click(within(now).getByRole("checkbox", { name: "Main.total" }));
    expect(heads()).toEqual(["الخطوة", "السطر", "الاستدعاء", "n", "a[n-1]", "Main.total", "الشرط", "تُعيد", "الناتج"]);
  });
});
