// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
// B7 review fix 1 (docs/enterprise-student-code-editor-drafts-b7.md §2, V27c of docs/enterprise-csharp-book-trace-columns.md §3) — a
// STUDENT's C# editor opens a book example with the columns its class's teacher kept unless THE STUDENT keeps columns of their own for
// that program: decided from the student's own column store (`traceStore`), never from the device-wide one (the teacher's book, the
// offline lab page, any learner's before B7). Synthetic ids, programs and columns only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { readLabTrace } from "./labTrace";
import type { CSharpToolRunner } from "./csharpToolRun";
import { programKey, type TraceTableSpec } from "./traceTableSpec";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";
import { toolBarCodeDraftKeys, DEVICE_TRACE_STORE } from "./bookCodeDraftNames";
import { deviceDataOwner } from "../student/deviceData";

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });
beforeEach(() => { localStorage.clear(); vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))); });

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
/** A learner's own columns for the same program (someone's, kept on this device). */
const LEARNER: TraceTableSpec = { v: 1, method: "Main", columns: [{ method: "Main", text: "i", on: true, title: "العدّاد" }, { method: "Main", text: "sum", on: false }], hide: ["line"], rows: "change" };
const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }),
  trace: async () => readLabTrace({ status: "success", stdout: "1\n", stderr: "", steps: STEPS }, SOURCE, "") };
const OA = deviceDataOwner("student-a");
const OWN = toolBarCodeDraftKeys(true, OA).trace!;
const keep = (store: string, spec: TraceTableSpec) =>
  localStorage.setItem("examBankViewPref:" + store, JSON.stringify({ v: 1, programs: [{ key: programKey(SOURCE.split("\n")), specs: [spec] }] }));
const heads = () => within(screen.getByTestId("lab-trace-table")).getAllByRole("columnheader").map(h => h.textContent);
const visual = async () => {
  const b = await screen.findByRole("button", { name: "تشغيل مرئي" });
  await waitFor(() => expect((b as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(b);
  await screen.findByTestId("csharp-trace", {}, { timeout: 5000 });
  fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
  fireEvent.keyDown(document.body, { key: "End" });
};
const student = () => <CSharpEditorTool runner={runner} incoming={{ source: SOURCE, example: EXAMPLE, seq: 1 }} bookColumns={{ [KEY]: [TEACHER] }} traceStore={OWN} />;
const TEACHER_HEADS = ["الخطوة", "المجموع sum", "الشرط", "الناتج"];
const LEARNER_HEADS = ["الخطوة", "العدّاد i", "الشرط", "الناتج"];

describe("B7 RF1 — a student's book example starts with the class teacher's columns unless the STUDENT keeps their own", () => {
  it("the device-wide store keeps columns for this program (the teacher's book, an earlier learner): the student still starts with the teacher's", async () => {
    keep(DEVICE_TRACE_STORE, LEARNER);
    render(student());
    await visual();
    expect(heads()).toEqual(TEACHER_HEADS);
  });
  it("the student's own store keeps columns for this program: the student's own, not the teacher's", async () => {
    keep(OWN, LEARNER);
    render(student());
    await visual();
    expect(heads()).toEqual(LEARNER_HEADS);
  });
  it("another student's store keeps columns for this program: the teacher's", async () => {
    keep(toolBarCodeDraftKeys(true, deviceDataOwner("student-b")).trace!, LEARNER);
    render(student());
    await visual();
    expect(heads()).toEqual(TEACHER_HEADS);
  });
});
