// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import KeepColumnsPanel from "./KeepColumnsPanel";
import { bookColumnsKeeper, type ColumnsKeeper } from "./bookTraceColumnsClient";
import { readLabTrace } from "./labTrace";
import type { CSharpToolRunner } from "./csharpToolRun";
import type { TraceTableSpec } from "./traceTableSpec";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";

// Visual lab V27b / V27c (docs/enterprise-csharp-book-trace-columns.md §2, §3) — in the page:
//   • the TEACHER's reader: for the book example open in the editor, «أعمدة الجدول لطلاب صفّي…» — the classes that have the book, what
//     each keeps, «احفظ» / «احذف» per class, the server's refusal said (bookTraceColumnsClient.ts, KeepColumnsPanel.tsx);
//   • a STUDENT's reader: the example opens with the columns the class's teacher kept — unless this device keeps the learner's own —
//     and «استعد ما اختاره المعلّم» brings the teacher's back.

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const SOURCE = ["class Program", "{", "    static void Main()", "    {", "        int i = 0, sum = 0;", "        while (i < 2) { sum += i; i++; }", "        System.Console.WriteLine(sum);", "    }", "}"].join("\n");
const v = (x: string) => ({ t: "v", s: x });
const f = (i: string, sum: string) => [{ name: "Main", call: 1, vars: [["i", v(i)], ["sum", v(sum)]] }];
const STEPS = [
  { line: 3, note: "تبدأ العملية `Main`.", frames: [{ name: "Main", call: 1, vars: [] }], objs: [], out: "" },
  { line: 5, note: "", frames: f("0", "0"), objs: [], out: "" },
  { line: 6, note: "الشرط `i < 2` صحيح.", frames: f("0", "0"), objs: [], out: "" },
  { line: 6, note: "", frames: f("1", "0"), objs: [], out: "" },
  { line: 7, note: "", frames: f("2", "1"), objs: [], out: "1\n" },
];
const EXAMPLE = { pageId: "899271d-m01-l01-p01", blockId: "m01-l01-p01-b15" };
const KEY = EXAMPLE.pageId + "/" + EXAMPLE.blockId;
const TEACHER: TraceTableSpec = { v: 1, method: "Main", columns: [{ method: "Main", text: "sum", on: true, title: "المجموع" }, { method: "Main", text: "i", on: false }], hide: ["line"], rows: "change" };
const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }),
  trace: async () => readLabTrace({ status: "success", stdout: "1\n", stderr: "", steps: STEPS }, SOURCE, "") };
const incoming = (seq = 1) => ({ source: SOURCE, example: EXAMPLE, seq });
const heads = () => within(screen.getByTestId("lab-trace-table")).getAllByRole("columnheader").map(h => h.textContent);
const visual = async () => {
  const b = await screen.findByRole("button", { name: "تشغيل مرئي" });
  await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(b);
  await screen.findByTestId("csharp-trace", {}, { timeout: 5000 });
  fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
  fireEvent.keyDown(document.body, { key: "End" });
};

describe("V27c — a student opens the example with the teacher's columns", () => {
  it("the trace table starts with them; the learner's own change is kept; «استعد ما اختاره المعلّم» brings them back", async () => {
    const { rerender } = render(<CSharpEditorTool runner={runner} incoming={incoming()} bookColumns={{ [KEY]: [TEACHER] }} />);
    await visual();
    expect(heads()).toEqual(["الخطوة", "المجموع sum", "الشرط", "الناتج"]);
    fireEvent.click(screen.getByTestId("lab-tt-columns-toggle"));
    fireEvent.click(within(screen.getByTestId("lab-tt-columns")).getByRole("checkbox", { name: "i" }));   // the learner's own choice
    expect(heads()).toEqual(["الخطوة", "المجموع sum", "i", "الشرط", "الناتج"]);
    rerender(<CSharpEditorTool runner={runner} incoming={incoming(2)} bookColumns={{ [KEY]: [TEACHER] }} />);   // opened again
    await visual();
    expect(heads()).toEqual(["الخطوة", "المجموع sum", "i", "الشرط", "الناتج"]);                          // the device keeps the learner's
    fireEvent.click(screen.getByRole("button", { name: "استعد ما اختاره المعلّم" }));
    expect(heads()).toEqual(["الخطوة", "المجموع sum", "الشرط", "الناتج"]);
  });

  it("another example, or none kept: the automatic table; no «استعد»", async () => {
    render(<CSharpEditorTool runner={runner} incoming={incoming()} bookColumns={{ ["other-page/other-block"]: [TEACHER] }} />);
    await visual();
    expect(heads()).toEqual(["الخطوة", "السطر", "i", "sum", "الشرط", "الناتج"]);
    expect(screen.queryByRole("button", { name: "استعد ما اختاره المعلّم" })).toBeNull();
  });
});

describe("V27b — the teacher keeps them for a class", () => {
  const keeper = (over: Partial<ColumnsKeeper> = {}): ColumnsKeeper => ({
    classes: async () => [{ classId: "c1", name: "11-1", kept: null }, { classId: "c2", name: "11-2", kept: [TEACHER] }],
    keep: async () => {}, ...over });

  it("offered in the editor only for a book example, in the teacher's reader", () => {
    const { rerender } = render(<CSharpEditorTool runner={runner} keeper={keeper()} />);
    expect(screen.queryByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" })).toBeNull();    // no example open
    rerender(<CSharpEditorTool runner={runner} keeper={keeper()} incoming={incoming()} />);
    expect(screen.getByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" })).toBeTruthy();
    cleanup();
    render(<CSharpEditorTool runner={runner} incoming={incoming()} />);                                   // a student: no keeper
    expect(screen.queryByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" })).toBeNull();
  });

  it("the panel: what each class keeps; «احفظ» sends the chosen columns; a refusal is said; «احذف»", async () => {
    const keep = vi.fn(async (classId: string) => { if (classId === "c2") throw new Error("الصف مؤرشف — لا يمكن تعديل مواده التعليمية."); });
    render(<KeepColumnsPanel keeper={keeper({ keep })} example={KEY} specs={[TEACHER]} onClose={() => {}} />);
    const list = await screen.findByTestId("csharp-keep-classes");
    expect(within(list).getAllByRole("listitem").map(li => li.textContent)).toEqual([expect.stringContaining("لا أعمدة محفوظة"), expect.stringContaining("محفوظ: Main")]);
    fireEvent.click(within(list).getByRole("button", { name: "احفظ لصف 11-1" }));
    await within(list).findByText("✓ حُفظت لطلاب هذا الصف.");
    expect(keep).toHaveBeenCalledWith("c1", KEY, [TEACHER]);
    fireEvent.click(within(list).getByRole("button", { name: "احفظ لصف 11-2" }));
    await within(list).findByText("الصف مؤرشف — لا يمكن تعديل مواده التعليمية.");
    fireEvent.click(within(list).getByRole("button", { name: "احذف من صف 11-1" }));
    await within(list).findByText("حُذفت من هذا الصف.");
    expect(keep).toHaveBeenLastCalledWith("c1", KEY, null);
  });

  it("nothing chosen yet: «احفظ» waits for columns; no class with the book: said", async () => {
    render(<KeepColumnsPanel keeper={keeper()} example={KEY} specs={[]} onClose={() => {}} />);
    const list = await screen.findByTestId("csharp-keep-classes");
    expect((within(list).getByRole("button", { name: "احفظ لصف 11-1" }) as HTMLButtonElement).disabled).toBe(true);
    cleanup();
    render(<KeepColumnsPanel keeper={keeper({ classes: async () => [] })} example={KEY} specs={[TEACHER]} onClose={() => {}} />);
    await screen.findByText("لا صفّ لك أُلحق به هذا الكتاب: ألحقه بصفّ أولًا من «الصفوف».");
  });

  it("the client: the teacher's active classes with this book, read strictly; «احفظ» posts the action with the reader's session", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      const body = init?.method === "POST" ? { ok: true } : { ok: true, classes: [
        { classId: "c1", name: "11-1", status: "active", learningMaterials: [{ courseId: "899271d", visibleModuleIds: [], traceColumns: { [KEY]: [TEACHER] } }] },
        { classId: "c2", name: "11-2", status: "archived", learningMaterials: [{ courseId: "899271d", visibleModuleIds: [] }] },
        { classId: "c3", name: "12-1", learningMaterials: [{ courseId: "791381", visibleModuleIds: [] }] },
        { classId: "c4", name: "12-2", learningMaterials: [{ courseId: "899271d", visibleModuleIds: [], traceColumns: { [KEY]: "broken" } }] },
      ] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    const k = bookColumnsKeeper("899271d", { Authorization: "Bearer t" });
    expect(await k.classes(KEY)).toEqual([{ classId: "c1", name: "11-1", kept: [TEACHER] }, { classId: "c4", name: "12-2", kept: null }]);
    await k.keep("c1", KEY, null);
    expect(calls[1].url).toBe("/api/classrooms");
    expect(JSON.parse(String(calls[1].init?.body))).toEqual({ action: "setLearningTraceColumns", classId: "c1", courseId: "899271d", example: KEY, specs: null });
    const sent = calls[1].init?.headers as Record<string, string> | undefined;
    expect(sent?.Authorization).toBe("Bearer t");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: false, error: "ليس هذا مثال C# في هذا الكتاب." }), { status: 400 })));
    await expect(k.keep("c1", KEY, [TEACHER])).rejects.toThrow("ليس هذا مثال C# في هذا الكتاب.");
  });
});
