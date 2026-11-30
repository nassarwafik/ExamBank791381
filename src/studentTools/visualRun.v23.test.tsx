// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { readLabTrace } from "./labTrace";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner } from "./csharpToolRun";
import { mergeSpec, programKey, readLabColumns, readTraceTableStore, type LabColumnsResult, type TraceTableSpec } from "./traceTableSpec";
import { readDevicePref } from "../ui/devicePrefs";
import { resetDeviceLabForTests, DESKTOP_QUERY, plainDeviceRunner, bookDeviceRunner } from "./deviceCSharpLab";

// Visual lab V23 (docs/enterprise-csharp-trace-table-columns.md §3.3, §8) — the trace table's columns BEFORE the run:
//   • readLabColumns: the lab's proposal (TraceColumns.cs) read strictly — anything malformed is no proposal;
//   • mergeSpec: the user's choice in its order, then what is proposed new; a column no longer proposed is «missing»;
//   • the editor: «أعمدة الجدول…» (only where the runner proposes columns), the proposal in the same panel as after the run, the choice
//     shared with the visual run's table and kept on this device; a changed program and a compile error are said.
// That the lab proposes every column the automatic table shows after a real run is proven in Chromium (tools/csharp-lab/golden.mjs).

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const PROPOSAL = {
  status: "ok",
  methods: [
    { name: "Sum", line: 3, columns: [{ text: "n", kind: "param", type: "int", on: true }, { text: "a[n-1]", kind: "cell", type: "int", on: true }, { text: "a.Length", kind: "len", type: "int", on: false }] },
    { name: "Main", line: 8, columns: [{ text: "total", kind: "var", type: "int", on: true }, { text: "i", kind: "var", type: "int", on: true }, { text: "s", kind: "var", type: "int", on: true },
      { text: "arr[i]", kind: "cell", type: "int", on: true }, { text: "arr.Length", kind: "len", type: "int", on: false }, { text: "Counter.Made", kind: "static", type: "int", on: false }] },
  ],
};

describe("V23 — the lab's proposal, read strictly", () => {
  it("a good proposal is read; a compile error is said; anything malformed is no proposal", () => {
    const r = readLabColumns(PROPOSAL);
    expect(r.status).toBe("ok");
    if (r.status !== "ok") return;
    expect(r.methods.map(m => m.name)).toEqual(["Sum", "Main"]);
    expect(r.methods[0].columns[0]).toEqual({ method: "Sum", text: "n", on: true, kind: "param", type: "int" });
    expect(readLabColumns({ status: "compile-error", stderr: "Program.cs(3,5): error CS1525" })).toEqual({ status: "compile-error", stderr: "Program.cs(3,5): error CS1525" });
    const m = PROPOSAL.methods[0];
    const bad: unknown[] = [
      null, "ok", { status: "success" }, { status: "compile-error" }, { status: "ok" },
      { status: "ok", methods: [m, m] },                                                                  // a method twice
      { status: "ok", methods: [{ ...m, line: 0 }] },
      { status: "ok", methods: [{ ...m, columns: [{ ...m.columns[0], text: "n = 5" }] }] },              // not a column
      { status: "ok", methods: [{ ...m, columns: [{ ...m.columns[0], kind: "secret" }] }] },
      { status: "ok", methods: [{ ...m, columns: [{ ...m.columns[0], type: "<b>" }] }] },
      { status: "ok", methods: [{ ...m, columns: [m.columns[0], m.columns[0]] }] },                      // a column twice
      { status: "ok", methods: Array.from({ length: 41 }, (_, i) => ({ ...m, name: "M" + i })) },
    ];
    for (const b of bad) expect(readLabColumns(b).status).toBe("unreadable");
  });

  it("mergeSpec: the user's choice in its order, then what is newly proposed; what is no longer proposed is missing", () => {
    const proposed = [{ method: "Main", text: "a", on: true }, { method: "Main", text: "b", on: true }, { method: "Main", text: "c", on: false }];
    expect(mergeSpec("Main", proposed, null)).toEqual({ spec: { v: 1, method: "Main", columns: proposed, hide: [], rows: "change" }, missing: [] });
    const saved: TraceTableSpec = { v: 1, method: "Main", hide: ["line"], rows: "loop",
      columns: [{ method: "Main", text: "b", on: true, title: "ب" }, { method: "Main", text: "gone", on: true }, { method: "Main", text: "a", on: false }] };
    const { spec, missing } = mergeSpec("Main", proposed, saved);
    expect(spec.columns.map(c => c.text + (c.on ? "" : "~"))).toEqual(["b", "gone", "a~", "c~"]);
    expect(spec).toMatchObject({ hide: ["line"], rows: "loop" });
    expect(missing.map(c => c.text)).toEqual(["gone"]);
  });
});

// the program of visualRun.v22 (a loop over an array, a recursion Sum), recorded
const SOURCE = [
  "class Program", "{",
  "    static int Sum(int[] a, int n)", "    {", "        if (n == 0) return 0;", "        return a[n - 1] + Sum(a, n - 1);", "    }",
  "    static void Main()", "    {",
  "        int[] arr = { 4, 7 };", "        int total = 0;",
  "        for (int i = 0; i < arr.Length; i++)", "        {", "            total += arr[i];", "        }",
  "        int s = Sum(arr, 1);", "    }", "}",
].join("\n");
const v = (s: string) => ({ t: "v", s });
const ARR = { id: 1, k: "array", type: "int[]", items: ["4", "7"] };
const main = (vars: unknown[]) => ({ name: "Main", call: 1, vars: [["arr", { t: "ref", id: 1 }], ...vars] });
const STEPS = [
  { line: 8, note: "تبدأ العملية `Main`.", frames: [{ name: "Main", call: 1, vars: [] }], objs: [], out: "" },
  { line: 11, note: "", frames: [main([["total", v("0")]])], objs: [ARR], out: "" },
  { line: 12, note: "الشرط `i < arr.Length` صحيح.", frames: [main([["total", v("0")], ["i", v("0")]])], objs: [ARR], out: "" },
  { line: 14, note: "", frames: [main([["total", v("4")], ["i", v("0")]])], objs: [ARR], out: "" },
  { line: 12, note: "الشرط `i < arr.Length` صحيح.", frames: [main([["total", v("4")], ["i", v("1")]])], objs: [ARR], out: "" },
  { line: 14, note: "", frames: [main([["total", v("11")], ["i", v("1")]])], objs: [ARR], out: "" },
  { line: 12, note: "الشرط `i < arr.Length` غير صحيح.", frames: [main([["total", v("11")], ["i", v("2")]])], objs: [ARR], out: "" },
  { line: 16, note: "", frames: [main([["total", v("11")], ["s", v("4")]])], objs: [ARR], out: "" },
];
const traced = () => readLabTrace({ status: "success", stdout: "", stderr: "", steps: STEPS, pointers: [["arr", "i"]] }, SOURCE, "");

function runner(answer: () => LabColumnsResult) {
  const asked: string[] = [];
  const r: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }),
    trace: async () => traced(), columns: async (s: string) => { asked.push(s); return answer(); } };
  return { r, asked };
}
const write = (text: string) => fireEvent.change(within(screen.getByTestId("csharp-editor-program")).getByRole("textbox"), { target: { value: text } });
const openSetup = async () => {
  const toggle = await screen.findByTestId("csharp-table-setup-toggle");
  await waitFor(() => expect((toggle as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(toggle);
  return screen.findByTestId("csharp-tt-columns", {}, { timeout: 5000 });
};

describe("V23 — «أعمدة الجدول…» in the editor, before the run", () => {
  it("only where the runner proposes columns (on this device, with the visual run)", () => {
    render(<CSharpEditorTool runner={{ where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }), trace: async () => traced() }} />);
    expect(screen.queryByTestId("csharp-table-setup-toggle")).toBeNull();
    cleanup();
    render(<CSharpEditorTool />);   // write only (an exam): nothing
    expect(screen.queryByTestId("csharp-table-setup-toggle")).toBeNull();
    // the device runners propose them: the offline lab page's, and the book's where its visual run is
    expect(typeof plainDeviceRunner().columns).toBe("function");
    expect(typeof bookDeviceRunner("c1", {}, { visual: true }).columns).toBe("function");
    expect(bookDeviceRunner("c1", {}).columns).toBeUndefined();
  });

  it("the proposal for Main first; the choice fills the visual run's table and is kept on this device for this program", async () => {
    const { r, asked } = runner(() => readLabColumns(PROPOSAL));
    render(<CSharpEditorTool runner={r} />);
    write(SOURCE);
    const panel = await openSetup();
    expect(asked).toEqual([SOURCE]);
    expect((screen.getByTestId("csharp-table-setup-method") as HTMLSelectElement).value).toBe("Main");
    expect(within(panel).getAllByRole("checkbox").slice(0, 6).map(c => (c as HTMLInputElement).checked)).toEqual([true, true, true, true, false, false]);
    fireEvent.click(within(panel).getByRole("checkbox", { name: "s" }));                 // off
    fireEvent.click(within(panel).getByRole("checkbox", { name: "arr.Length" }));        // on
    fireEvent.click(within(panel).getByRole("button", { name: "انقل i إلى الأعلى" }));
    fireEvent.change(within(panel).getByRole("textbox", { name: "عنوان العمود total" }), { target: { value: "المجموع" } });
    const kept = readDevicePref("labTraceTables", readTraceTableStore)?.programs;
    expect(kept?.[0].key).toBe(programKey(SOURCE.split("\n")));
    expect(kept?.[0].specs[0].columns.slice(0, 3).map(c => c.text)).toEqual(["i", "total", "s"]);
    // the visual run: its table shows what was chosen
    fireEvent.click(screen.getByRole("button", { name: "تشغيل مرئي" }));
    await screen.findByTestId("csharp-trace", {}, { timeout: 5000 });
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    fireEvent.keyDown(document.body, { key: "End" });
    const heads = within(screen.getByTestId("lab-trace-table")).getAllByRole("columnheader").map(h => h.textContent);
    expect(heads).toEqual(["الخطوة", "السطر", "i", "المجموع total", "arr[i]", "arr.Length", "الشرط", "الناتج"]);
  });

  it("another method's columns; a changed program and a compile error are said, and the last proposal stays", async () => {
    let answer: LabColumnsResult = readLabColumns(PROPOSAL);
    const { r, asked } = runner(() => answer);
    render(<CSharpEditorTool runner={r} />);
    write(SOURCE);
    await openSetup();
    fireEvent.change(screen.getByTestId("csharp-table-setup-method"), { target: { value: "Sum" } });
    const panel = screen.getByTestId("csharp-tt-columns");
    expect(within(panel).getByRole("checkbox", { name: "الاستدعاء" })).toBeTruthy();   // a called method: its call, depth, return
    expect(within(panel).getByRole("checkbox", { name: "a[n-1]" })).toBeTruthy();
    write(SOURCE + "\n// edited");
    expect(screen.getByTestId("csharp-table-setup-status").textContent).toContain("تغيّر الكود بعد الاقتراح");
    answer = { status: "compile-error", stderr: "Program.cs(19,1): error CS1525" };
    fireEvent.click(screen.getByRole("button", { name: "حدّث الاقتراح" }));
    await waitFor(() => expect(screen.getByTestId("csharp-table-setup-status").textContent).toContain("خطأ ترجمة"));
    expect(asked).toHaveLength(2);
    expect(screen.getByTestId("csharp-tt-columns")).toBeTruthy();                      // the last proposal stays
    fireEvent.click(screen.getByRole("button", { name: "إغلاق" }));
    expect(screen.queryByTestId("csharp-table-setup")).toBeNull();
  });

  it("an unchanged choice is kept as nothing; «استعد المقترح» forgets a choice", async () => {
    const { r } = runner(() => readLabColumns(PROPOSAL));
    render(<CSharpEditorTool runner={r} />);
    write(SOURCE);
    const panel = await openSetup();
    fireEvent.click(within(panel).getByRole("checkbox", { name: "s" }));
    expect(readDevicePref("labTraceTables", readTraceTableStore)?.programs).toHaveLength(1);
    fireEvent.click(within(panel).getByRole("checkbox", { name: "s" }));               // back as proposed
    expect(readDevicePref("labTraceTables", readTraceTableStore)?.programs ?? []).toEqual([]);
    fireEvent.click(within(panel).getByRole("checkbox", { name: "i" }));
    fireEvent.click(within(panel).getByRole("button", { name: "استعد المقترح" }));
    expect((within(panel).getByRole("checkbox", { name: "i" }) as HTMLInputElement).checked).toBe(true);
    expect(readDevicePref("labTraceTables", readTraceTableStore)?.programs ?? []).toEqual([]);
  });
});
