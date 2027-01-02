// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
// CS-B1 (docs/enterprise-csharp-simulator-to-editor-csb.md; owner request 2026-12-11) — from a book simulator to the C# editor:
//   • «افتح في محرر C#» under EVERY simulator of «أسس علم الحاسوب» («تتبّع البرنامج خطوة خطوة», 22): only where the page's tool bar offers
//     a C# editor that runs (a book; never an exam's tool bar, never an editor that only writes); it hands the traced program as a
//     program the editor can run, with the input the trace was recorded with; the simulator never changes;
//   • the editor opens its own copy, says so, undoes it once; a simulator's program keeps no trace-table columns for a class (V27b
//     keeps them per `code` block), a code block's example still does;
//   • a `code` block's «افتح في محرر C#» hands a runnable copy too: an example printed as bare statements arrives inside Main.
import { describe, it, expect, afterEach, beforeAll, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import CSharpTraceActivity from "./CSharpTraceActivity";
import type { LearningActivityEvent } from "./engine";
import type { SimulationBlock } from "../content/types";
import CSharpCodePanel from "../reader/CSharpCodePanel";
import StudentToolDock from "../../studentTools/StudentToolDock";
import CSharpEditorTool from "../../studentTools/CSharpEditorTool";
import { courseStudentTools } from "../../studentTools/courseTools";
import { editorProgram, programShape, provideCSharpOpener, type BookProgram } from "../../studentTools/csharpEditorHandoff";
import type { CSharpToolRunner } from "../../studentTools/csharpToolRun";
import type { ColumnsKeeper } from "../../studentTools/bookTraceColumnsClient";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "../../studentTools/deviceCSharpLab";

const CONTENT = join(process.cwd(), "api", "src", "data", "learning-content", "899371");
/** Every simulator block of the served course, in the book's order. */
function simulators(): SimulationBlock[] {
  const out: SimulationBlock[] = [];
  for (const f of readdirSync(CONTENT).filter(f => f.endsWith(".json")).sort()) {
    const mod = JSON.parse(readFileSync(join(CONTENT, f), "utf8")) as { lessons: { pages: { blocks: SimulationBlock[] }[] }[] };
    for (const lesson of mod.lessons) for (const page of lesson.pages) for (const b of page.blocks)
      if (b.type === "simulation" && b.simulationType === "csharp-trace") out.push(b);
  }
  return out;
}
const ALL = simulators();
const codeOf = (b: SimulationBlock) => (b.config as { code: string }).code;
const stdinOf = (b: SimulationBlock) => (b.config as { stdin?: string }).stdin;
const STATEMENTS = ALL.find(b => programShape(codeOf(b)) === "statements" && stdinOf(b) === undefined)!;
const WITH_INPUT = ALL.find(b => stdinOf(b) !== undefined)!;
const WITH_CLASS = ALL.find(b => programShape(codeOf(b)) === "class")!;

const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }) };
const BOOK = courseStudentTools("899371");
const RUN = { version: 1, tools: [{ id: "csharpEditor", allowRun: true }] };
const WRITE_ONLY = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }] };
const NAME = "افتح في محرر C#";

let withdraw: (() => void) | null = null;
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));
afterEach(() => { withdraw?.(); withdraw = null; cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const Simulator = ({ block, emit = () => {} }: { block: SimulationBlock; emit?: (e: LearningActivityEvent) => void }) => (
  <CSharpTraceActivity block={block} courseId="899371" reducedMotion={false} fullscreen={false} commands={{ reset: 0, replay: 0 }} emit={emit} />
);
const provide = (opener: (p: BookProgram) => void) => { act(() => { withdraw = provideCSharpOpener(opener); }); };
const editorOf = async () => {
  const dialog = await screen.findByRole("dialog", { name: "محرر C#" });
  const tool = await within(dialog).findByTestId("csharp-editor-tool");
  return { tool, code: () => (within(tool).getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement).value, input: () => (tool.querySelector(".stt-cs-input") as HTMLTextAreaElement).value };
};

// TR1 — the lazy chunk these cases open is loaded once here, before them: a cold first import (module transform) took ~0.5 s idle
// and ~1 s with the machine busy, the whole default bound of the `findBy` that waits for the opened editor / dialog.
beforeAll(async () => { await import("../../studentTools/CSharpEditorTool"); });

describe("CS-B1 — the course's simulators", () => {
  it("the book's tool bar offers a C# editor that runs", () => {
    expect(BOOK?.tools.some(t => t.id === "csharpEditor" && t.allowRun === true)).toBe(true);
    expect(ALL).toHaveLength(22);
  });
});

describe("CS-B1 — the button under a simulator", () => {
  it("only while the page's tool bar gives an opener; with its line; inside the simulator", () => {
    const { container } = render(<Simulator block={STATEMENTS} />);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    expect(screen.queryByTestId("trace-to-editor")).toBeNull();
    provide(() => {});
    const row = screen.getByTestId("trace-to-editor");
    expect(container.querySelector(".learning-trace")!.contains(row)).toBe(true);
    expect(within(row).getByRole("button", { name: NAME })).toBeTruthy();
    expect(row.textContent).toContain("نسخة من هذا البرنامج للتجربة: شغّله وغيّره كما تشاء. المحاكاة هنا لا تتغيّر.");
    act(() => { withdraw?.(); withdraw = null; });
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });

  it("hands a statements program inside Main, no input, no example place — and records the press", () => {
    const opened = vi.fn(), events: LearningActivityEvent[] = [];
    provide(opened);
    render(<Simulator block={STATEMENTS} emit={e => events.push(e)} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith({ source: "static void Main()\n{\n" + codeOf(STATEMENTS).split("\n").map(l => "    " + l).join("\n") + "\n}" });
    expect(events).toEqual([{ type: "interaction", activityId: STATEMENTS.id, name: "open-editor" }]);
  });

  it("hands the input the trace was recorded with", () => {
    const opened = vi.fn();
    provide(opened);
    render(<Simulator block={WITH_INPUT} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledWith({ source: editorProgram(codeOf(WITH_INPUT)), stdin: stdinOf(WITH_INPUT) });
    expect(stdinOf(WITH_INPUT)).toBeTruthy();
  });

  it("a program with its own classes is handed exactly as shown", () => {
    const opened = vi.fn();
    provide(opened);
    render(<Simulator block={WITH_CLASS} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    expect(opened).toHaveBeenCalledWith({ source: codeOf(WITH_CLASS) });
  });

  it("every simulator of the course hands its own program, runnable", () => {
    for (const b of ALL) {
      const opened = vi.fn();
      provide(opened);
      const r = render(<Simulator block={b} />);
      fireEvent.click(screen.getByRole("button", { name: NAME }));
      const handed = opened.mock.calls[0][0] as BookProgram;
      expect(handed.source, b.id).toBe(editorProgram(codeOf(b)));
      expect(handed.source, b.id).toMatch(/static\s+void\s+Main\s*\(/);
      expect(handed.stdin, b.id).toBe(stdinOf(b));
      expect("example" in handed, b.id).toBe(false);
      r.unmount();
      act(() => { withdraw?.(); withdraw = null; });
    }
  });

  it("an unreadable simulator shows its note and no button", () => {
    provide(() => {});
    render(<Simulator block={{ ...STATEMENTS, config: { code: "", steps: [] } }} />);
    expect(screen.getByRole("note").textContent).toBe("هذا النشاط التفاعلي غير متوفر حاليًا.");
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });
});

describe("CS-B1 — the tool bar", () => {
  const page = (spec: unknown, book: boolean, block: SimulationBlock = STATEMENTS, keeper?: ColumnsKeeper) => render(<>
    <Simulator block={block} />
    <StudentToolDock studentTools={spec} csharpRunner={runner} csharpDraftKey="cs-draft-csb1" labHandoff={book} csharpKeeper={keeper} />
  </>);

  it("the book's bar: the simulator's program opens in the editor — a copy, said, undoable; the simulator does not change", async () => {
    const { container } = page(BOOK, true);
    const before = container.querySelector(".learning-trace")!.outerHTML;
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(editorProgram(codeOf(STATEMENTS)));
    expect(ed.input()).toBe("");
    expect(within(ed.tool).getByTestId("csharp-book-example").textContent).toBe("مثال من الكتاب: نسخة تعمل عليها، والكتاب لا يتغيّر.");
    fireEvent.change(within(ed.tool).getByRole("textbox", { name: "كود C#" }), { target: { value: ed.code() + "\n// mine" } });
    expect(within(ed.tool).getByTestId("csharp-book-example").textContent).toBe("مثال من الكتاب، عدّلتَه: الكتاب لا يتغيّر.");
    expect(container.querySelector(".learning-trace")!.outerHTML).toBe(before);
    fireEvent.click(within(ed.tool).getByText("الملفات والمسودّة"));
    fireEvent.click(within(ed.tool).getByRole("button", { name: "تراجع عن فتح مثال الكتاب" }));
    expect(ed.code()).not.toContain(codeOf(STATEMENTS).split("\n")[0]);
    expect(within(ed.tool).queryByTestId("csharp-book-example")).toBeNull();
  });

  it("the input arrives with the program; another simulator replaces both", async () => {
    render(<>
      <div data-testid="first"><Simulator block={WITH_INPUT} /></div>
      <div data-testid="second"><Simulator block={WITH_CLASS} /></div>
      <StudentToolDock studentTools={RUN} csharpRunner={runner} csharpDraftKey="cs-draft-csb1" labHandoff />
    </>);
    fireEvent.click(within(screen.getByTestId("first")).getByRole("button", { name: NAME }));
    const ed = await editorOf();
    expect(ed.code()).toBe(editorProgram(codeOf(WITH_INPUT)));
    expect(ed.input()).toBe(stdinOf(WITH_INPUT));
    fireEvent.click(within(screen.getByTestId("second")).getByRole("button", { name: NAME }));
    expect(ed.code()).toBe(codeOf(WITH_CLASS));
    expect(ed.input()).toBe("");
  });

  it("never in an exam's bar, nor where the editor only writes", () => {
    const exam = page(RUN, false);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    exam.unmount();
    page(WRITE_ONLY, true);
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
  });

  it("the bar gone, the button goes with it", () => {
    const r = render(<Simulator block={STATEMENTS} />);
    const dock = render(<StudentToolDock studentTools={RUN} csharpRunner={runner} labHandoff />);
    expect(screen.getByRole("button", { name: NAME })).toBeTruthy();
    dock.unmount();
    expect(screen.queryByRole("button", { name: NAME })).toBeNull();
    r.unmount();
  });
});

describe("CS-B1 — the editor and a simulator's program", () => {
  const keeper: ColumnsKeeper = { classes: async () => [{ classId: "c1", name: "11-1", kept: null }], keep: async () => {} };
  const SOURCE = editorProgram("int a = 1;\nConsole.WriteLine(a);");

  it("no columns are kept for a class with a program handed without its place; one handed with a place offers it", () => {
    const { rerender } = render(<CSharpEditorTool runner={runner} keeper={keeper} incoming={{ source: SOURCE, seq: 1 }} />);
    expect(screen.getByTestId("csharp-book-example")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" })).toBeNull();
    expect(screen.queryByTestId("csharp-example-columns")).toBeNull();
    rerender(<CSharpEditorTool runner={runner} keeper={keeper} incoming={{ source: SOURCE, example: { pageId: "p1", blockId: "b1" }, seq: 2 }} />);
    expect(screen.getByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" })).toBeTruthy();
    rerender(<CSharpEditorTool runner={runner} keeper={keeper} incoming={{ source: SOURCE, seq: 3 }} />);
    expect(screen.queryByRole("button", { name: "أعمدة الجدول لطلاب صفّي…" })).toBeNull();
  });

  it("the teacher's columns of another example never reach a program handed without its place", () => {
    const teacher = [{ method: "Main", columns: [] }] as never;
    render(<CSharpEditorTool runner={runner} bookColumns={{ "p1/b1": teacher, "undefined/undefined": teacher }} incoming={{ source: SOURCE, seq: 1 }} />);
    expect(screen.queryByRole("button", { name: "استعد ما اختاره المعلّم" })).toBeNull();
  });

  it("a program handed with input fills the input; one without clears it", () => {
    const { container, rerender } = render(<CSharpEditorTool runner={runner} incoming={{ source: SOURCE, stdin: "7\n9", seq: 1 }} />);
    const input = () => (container.querySelector(".stt-cs-input") as HTMLTextAreaElement).value;
    expect(input()).toBe("7\n9");
    rerender(<CSharpEditorTool runner={runner} incoming={{ source: SOURCE, seq: 2 }} />);
    expect(input()).toBe("");
  });
});

describe("CS-B1 — a code block's copy runs too", () => {
  const PLACE = { pageId: "899371-m01-l01-p04", blockId: "m01-l01-p04-code" };
  const click = (code: string) => {
    const opened = vi.fn();
    provide(opened);
    const r = render(<CSharpCodePanel code={code} place={PLACE} />);
    fireEvent.click(screen.getByRole("button", { name: NAME }));
    r.unmount();
    act(() => { withdraw?.(); withdraw = null; });
    return opened.mock.calls[0][0] as BookProgram;
  };

  // The fail-first test of the defect: on the baseline (bb103cc) it failed — the example was handed as printed, a program the lab
  // cannot compile (statements at class level).
  it("CS-B1 fail-first: a book example printed as bare statements is handed to the editor as a program with a Main", () => {
    expect(click("int a = 5, b = 3;\nConsole.WriteLine(a + b);").source).toMatch(/static\s+void\s+Main\s*\(/);
  });

  it("bare statements arrive inside Main, with the example's place; the code shown stays as printed", () => {
    const code = codeOf(STATEMENTS);
    expect(click(code)).toEqual({ source: editorProgram(code), example: PLACE });
    expect(editorProgram(code)).not.toBe(code);
    provide(() => {});
    const { container } = render(<CSharpCodePanel code={code} place={PLACE} />);
    expect(container.querySelector("code")!.textContent).toBe(code);
  });

  it("a bare Main, methods and a program with its class are handed as printed", () => {
    for (const code of ["static void Main()\n{\n    Console.WriteLine(1);\n}", "public static int F(int n)\n{\n    return n;\n}", codeOf(WITH_CLASS)]) expect(click(code).source).toBe(code);
  });
});

describe("CS-B1 — how a book program is printed (programShape, editorProgram)", () => {
  const shape = (code: string) => programShape(code);
  it("statements", () => {
    for (const code of ["int a = 5;\nConsole.WriteLine(a);", "if (x > 5)\n    Console.WriteLine(x);\nelse if (x > 2)\n    x++;", "Node Head = new Node(13,\n    new Node(15));", "return F(n - 1) + 3;",
      "for (int i = 0; i < n; i++)\n    sum += A[i];", "Console.WriteLine(F(5));", "int y = F(3);", "} else if (a) {", "await Task.Delay(5);", "foreach (int v in A)\n    Console.Write(v);",
      "if (p != null)\n    Print(p);\nelse Print(q);", "do Step(i);\nwhile (i < 3);", "throw Fail(x);", "Console.WriteLine (a);", "x = new Node(5);",
      "Console.WriteLine(\"first in class\");", "int n = 3; // the class"]) expect(shape(code), code).toBe("statements");
  });
  it("members: a bare Main, a method with or without modifiers, a constructor, fields with an access modifier, a using line", () => {
    for (const code of ["static void Main()\n{\n}", "public static int F(int n)\n{\n    return 0;\n}", "int Sum(int[] a)\n{\n    return 0;\n}", "    Node<int> Build(int n)\n    {\n    }", "private int value;\nprivate Node next;",
      "public Node(int value)\n{\n}", "using System;\nint a = 5;", "int[] Copy(int[] a)\n{\n}", "Dictionary<string, int> Count(string s)\n{\n}", "bool? Find(int x)\n{\n}"]) expect(shape(code), code).toBe("members");
  });
  it("class: as the lab decides (the word, then a name)", () => {
    for (const code of ["class Program\n{\n}", "public class Node { }", "int a = 1; // my class Program"]) expect(shape(code), code).toBe("class");
  });
  it("only statements are moved, into Main, each non-empty line four spaces in; an empty line stays empty", () => {
    expect(editorProgram("int a = 1;\n\nif (a > 0)\n    a++;")).toBe("static void Main()\n{\n    int a = 1;\n\n    if (a > 0)\n        a++;\n}");
    for (const code of ["static void Main()\n{\n}", "class P { }", "int Sum(int[] a)\n{\n    return 0;\n}"]) expect(editorProgram(code)).toBe(code);
  });
});
