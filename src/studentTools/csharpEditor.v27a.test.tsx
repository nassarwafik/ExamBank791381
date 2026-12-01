// @vitest-environment happy-dom
// @vitest-environment-options {"settings":{"disableIframePageLoading":true}}
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within, act } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import CSharpCodePanel from "../learning/reader/CSharpCodePanel";
import { provideCSharpOpener, exampleKey } from "./csharpEditorHandoff";
import type { CSharpToolRunner } from "./csharpToolRun";
import { resetDeviceLabForTests, DESKTOP_QUERY } from "./deviceCSharpLab";

// Visual lab V27a (docs/enterprise-csharp-book-trace-columns.md §1) — «افتح في محرر C#»: a book's C# example hands a COPY of its program
// to the tool bar's C# editor (csharpEditorHandoff.ts, as AUTO-A7's automata lab):
//   • the book's tool bar provides the opener only while it offers the C# editor WITH running; an exam's bar never does;
//   • the example shows the button only while an opener exists, and hands its code and its place (page / block);
//   • the editor takes the program once undoably, says it is the book's example (a copy; «عدّلتَه» once changed), opens its tool.

afterEach(() => { cleanup(); resetDeviceLabForTests(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
beforeEach(() => vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: q === DESKTOP_QUERY, media: q, addEventListener() {}, removeEventListener() {} }))));

const CODE = "class Program\n{\n    static void Main()\n    {\n        System.Console.WriteLine(\"book\");\n    }\n}";
const PLACE = { pageId: "m01-l02", blockId: "b07" };
const runner: CSharpToolRunner = { where: "device", available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }) };
const RUN = { version: 1, tools: [{ id: "csharpEditor", allowRun: true }] };
const WRITE_ONLY = { version: 1, tools: [{ id: "csharpEditor", allowRun: false }] };

describe("V27a — the example's button", () => {
  it("only while an opener exists; it hands the code and the example's place", () => {
    render(<CSharpCodePanel code={CODE} place={PLACE} />);
    expect(screen.queryByRole("button", { name: "افتح في محرر C#" })).toBeNull();
    const opened = vi.fn();
    let withdraw = () => {};
    act(() => { withdraw = provideCSharpOpener(opened); });
    fireEvent.click(screen.getByRole("button", { name: "افتح في محرر C#" }));
    expect(opened).toHaveBeenCalledWith({ source: CODE, example: PLACE });
    act(() => withdraw());
    expect(screen.queryByRole("button", { name: "افتح في محرر C#" })).toBeNull();
    expect(exampleKey(PLACE)).toBe("m01-l02/b07");
  });

  it("no place (a page without its id): no button, even with an opener", () => {
    const withdraw = provideCSharpOpener(() => {});
    render(<CSharpCodePanel code={CODE} />);
    expect(screen.queryByRole("button", { name: "افتح في محرر C#" })).toBeNull();
    withdraw();
  });
});

describe("V27a — the tool bar", () => {
  const page = (spec: unknown, book: boolean) => render(<>
    <CSharpCodePanel code={CODE} place={PLACE} />
    <StudentToolDock studentTools={spec} csharpRunner={runner} csharpDraftKey="cs-draft-test" labHandoff={book} />
  </>);

  it("a book's bar with the editor that runs: the example opens in the editor — a copy, said, undoable", async () => {
    page(RUN, true);
    fireEvent.click(screen.getByRole("button", { name: "افتح في محرر C#" }));
    const dialog = await screen.findByRole("dialog", { name: "محرر C#" });
    const tool = await within(dialog).findByTestId("csharp-editor-tool");
    const code = within(tool).getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
    expect(code.value).toBe(CODE);
    expect(within(tool).getByTestId("csharp-book-example").textContent).toBe("مثال من الكتاب: نسخة تعمل عليها، والكتاب لا يتغيّر.");
    fireEvent.change(code, { target: { value: CODE + "\n// mine" } });
    expect(within(tool).getByTestId("csharp-book-example").textContent).toBe("مثال من الكتاب، عدّلتَه: الكتاب لا يتغيّر.");
    fireEvent.click(within(tool).getByText("الملفات والمسودّة"));
    fireEvent.click(within(tool).getByRole("button", { name: "تراجع عن فتح مثال الكتاب" }));
    expect((within(tool).getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement).value).not.toContain("book");
    expect(within(tool).queryByTestId("csharp-book-example")).toBeNull();
  });

  it("never in an exam's bar, nor where the editor only writes", () => {
    const exam = page(RUN, false);
    expect(screen.queryByRole("button", { name: "افتح في محرر C#" })).toBeNull();
    exam.unmount();
    page(WRITE_ONLY, true);
    expect(screen.queryByRole("button", { name: "افتح في محرر C#" })).toBeNull();
  });
});
