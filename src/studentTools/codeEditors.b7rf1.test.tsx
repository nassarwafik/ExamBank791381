// @vitest-environment happy-dom
// B7 review fix 1 (docs/enterprise-student-code-editor-drafts-b7.md §6, §8) — in the REAL StudentToolDock of a STUDENT's book:
//   • «ابدأ من جديد» of «محرّر SQL», «محرّر XML», «محرّر HTML و CSS», «محرّر Regex», «محرّر زمن التشغيل» and «مسح المسودّة» of «محرر C#»
//     delete the signed-in student's own draft only: the teacher's device-wide draft and another student's stay, byte for byte;
//   • the labels the sign-out's question names for the C# editor's «أمثلتي» and its trace table («جدول التتبّع») are the ones on screen.
// Synthetic ids and code only.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, act, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import StudentToolDock from "./StudentToolDock";
import LabTraceView from "./LabTraceView";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { bookCSharpDraftKey, toolBarCodeDraftKeys, DEVICE_CODE_DRAFT_KEYS, DEVICE_CSHARP_DRAFT_PREFIX } from "./bookCodeDraftNames";
import type { TraceSpecs } from "./useTraceSpecs";
import { readLabTrace } from "./labTrace";
import type { DsTrace } from "../learning/activities/ds";
import { studentToolCatalogEntry } from "./studentToolsCatalog";
import { deviceDataOwner } from "../student/deviceData";
import { CSHARP_EXAMPLES_LABEL, TRACE_TABLE_LABEL } from "../student/exam/sharedDevice";

const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A), OB = deviceDataOwner(B);
const COURSE = "899271d";
const TEXT = ["sql", "xml", "web", "regex", "runtime"] as const;
type Editor = (typeof TEXT)[number] | "csharp";
const TOOL_ID: Record<Editor, string> = { csharp: "csharpEditor", sql: "sqlEditor", xml: "xmlEditor", web: "webEditor", regex: "regexEditor", runtime: "runtimeEditor" };
const TOOLS = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }, { id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }, { id: "regexEditor" }, { id: "runtimeEditor" }] };
const T = { timeout: 30000 };
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const label = (e: Editor) => studentToolCatalogEntry(TOOL_ID[e] as never).label;
function field(e: Editor): HTMLTextAreaElement | HTMLInputElement | null {
  const p = screen.queryByTestId("tool-panel-" + TOOL_ID[e]);
  if (!p) return null;
  if (e === "csharp") return within(p).queryByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement | null;
  if (e === "regex") return p.querySelector("input.weblab-regex-input");
  return p.querySelector("textarea");
}
async function openTool(e: Editor) {
  fireEvent.click(screen.getByTestId("student-tools-button"));
  await tick();
  fireEvent.click(screen.getByRole("button", { name: label(e) }));
  await waitFor(() => expect(field(e)).not.toBeNull(), { timeout: 8000 });
  await tick();
}
const everything = () => Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k));
/** Each editor's draft name for `owner` (undefined = the device-wide one: the teacher's book; any learner's before B7). */
const nameOf = (e: Editor, owner: string | undefined) => (e === "csharp" ? bookCSharpDraftKey(COURSE, owner) : (owner === undefined ? DEVICE_CODE_DRAFT_KEYS[e] : toolBarCodeDraftKeys(true, owner)[e]!));
const value = (e: Editor, text: string) => (e === "csharp" ? JSON.stringify({ v: 1, source: text, stdin: "" }) : e === "web" ? JSON.stringify({ html: text, css: "" })
  : e === "regex" ? JSON.stringify({ pattern: text, accept: "", reject: "" }) : JSON.stringify(text));
/** A's, B's and the teacher's drafts of every editor (and A's and the teacher's «أمثلتي»). */
function seed() {
  for (const e of ["csharp", ...TEXT] as const) {
    localStorage.setItem(nameOf(e, OA), value(e, "A-SECRET-" + e));
    localStorage.setItem(nameOf(e, OB), value(e, "B-OWN-" + e));
    localStorage.setItem(nameOf(e, undefined), value(e, "TEACHER-" + e));
  }
  const example = JSON.stringify([{ name: "x", source: "class X {}", stdin: "", savedAt: 1 }]);
  localStorage.setItem(nameOf("csharp", OA) + ":examples", example);
  localStorage.setItem(DEVICE_CSHARP_DRAFT_PREFIX + COURSE + ":examples", example);
}
const bookBar = (owner: string) => <StudentToolDock studentTools={TOOLS} labHandoff csharpDraftKey={bookCSharpDraftKey(COURSE, owner)} bookDraftOwner={owner} />;
const resetButton = (e: Editor) => (e === "csharp"
  ? within(within(screen.getByTestId("tool-panel-csharpEditor")).getByTestId("csharp-files")).getByRole("button", { name: "مسح المسودّة" })
  : within(screen.getByTestId("tool-panel-" + TOOL_ID[e])).getByRole("button", { name: "ابدأ من جديد" }));

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); setEditorEngineLoader(null); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); setEditorEngineLoader(undefined); localStorage.clear(); sessionStorage.clear(); document.body.style.overflow = ""; });

describe("B7 RF1 — a student's «ابدأ من جديد» / «مسح المسودّة» deletes that student's own draft only", () => {
  for (const e of ["csharp", ...TEXT] as const) {
    it(`${e}: A's own draft goes; the teacher's device-wide draft and B's stay byte for byte`, T, async () => {
      seed();
      const own = nameOf(e, OA);
      const others = () => everything().filter(l => !l.startsWith(own + "="));
      const before = others();
      render(bookBar(OA));
      await openTool(e);
      expect(field(e)!.value).toContain("A-SECRET-" + e);                         // A's own draft is the one open
      fireEvent.click(resetButton(e));
      await tick(600);                                                            // past the C# editor's 0.4 s write
      expect(field(e)!.value).not.toContain("A-SECRET");
      expect(localStorage.getItem(own) ?? "").not.toContain("A-SECRET");
      cleanup();                                                                  // and when the editor closes
      await tick(50);
      expect(localStorage.getItem(own) ?? "").not.toContain("A-SECRET");
      expect(others()).toEqual(before);
      expect(localStorage.getItem(nameOf(e, undefined))).toBe(value(e, "TEACHER-" + e));
      expect(localStorage.getItem(nameOf(e, OB))).toBe(value(e, "B-OWN-" + e));
    });
  }
});

describe("B7 RF1 — the labels the sign-out names for the C# editor are the ones on screen", () => {
  it("«أمثلتي» in the C# editor's files panel of a student's book", T, async () => {
    render(bookBar(OA));
    await openTool("csharp");
    const files = within(screen.getByTestId("tool-panel-csharpEditor")).getByTestId("csharp-files");
    expect(within(files).getByText((_, el) => el?.className === "stt-cs-label" && el.firstChild?.textContent?.trim() === CSHARP_EXAMPLES_LABEL)).toBeTruthy();
    expect(within(files).getByRole("button", { name: "احفظ في «" + CSHARP_EXAMPLES_LABEL + "»" })).toBeTruthy();
  });
  it("«جدول التتبّع» in the visual run's player (where its columns are chosen: «الأعمدة…»)", () => {
    const SOURCE = "class P\n{\n    static void Main()\n    {\n        int total = 1;\n    }\n}";
    const LAB = { status: "success", stdout: "", stderr: "", steps: [{ line: 5, note: "", frames: [{ name: "Main", call: 1, vars: [["total", { t: "v", s: "1" }]] }], objs: [], out: "" }] };
    const trace = readLabTrace(LAB, SOURCE, "").trace as DsTrace;
    function Host() { const [held] = useState<TraceSpecs>(() => ({ specs: {}, onSpec: () => {} })); return <LabTraceView trace={trace} epoch={1} tableSpecs={held} />; }
    render(<Host />);
    fireEvent.click(screen.getByRole("checkbox", { name: TRACE_TABLE_LABEL }));
    const table = screen.getByTestId("lab-trace-table");
    expect(table.getAttribute("aria-label")).toBe(TRACE_TABLE_LABEL);
    expect(within(table).getByRole("button", { name: "الأعمدة…" })).toBeTruthy();
  });
});
