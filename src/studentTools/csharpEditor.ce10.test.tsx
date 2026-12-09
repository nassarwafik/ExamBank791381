// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX, readDraft, readExamples } from "./csharpDrafts";
import { readLabTrace } from "./labTrace";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests } from "./csharpStudioPrefs";

// CE10 (docs/enterprise-csharp-editor-review-ce.md §20; owner decision 2026-12-09) — SEVERAL FILES in the C# studio:
//   • a tab per file; «+» adds ClassN.cs, ✎ renames (Latin letters, digits, _; .cs; no repeats), × deletes (undoable); the first file stays;
//   • every run is given the files JOINED into one program; the compiler's places are said in the learner's files, and a message
//     opens its file at its line; the visual run's line opens the file it is in;
//   • the draft and «أمثلتي» keep every file; «حفظ ملف ‎.cs» saves the open file under its name; several .cs files open at once;
//   • the stacked layout (the narrow dock, an exam) has no tabs: one program, as before.

const KEY = CSHARP_DRAFT_PREFIX + "ce10";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); vi.useRealTimers(); });

const runner = (over: Record<string, unknown> = {}) => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async (_source: string, _stdin: string) => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
  ...over,
});
const files = () => within(screen.getByRole("tablist", { name: "ملفات البرنامج" })).getAllByRole("tab");
const names = () => files().map(t => t.textContent);
const code = (name = "كود C#") => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
const studio = (over: Record<string, unknown> = {}) => {
  const r = runner(over);
  render(<CSharpEditorTool runner={r} full draftKey={KEY} />);
  return r;
};
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));

describe("CE10 — the file tabs", () => {
  it("one file at first (Program.cs, as before); «+» adds Class1.cs, opened; the tabs switch the editor", async () => {
    studio();
    expect(names()).toEqual(["Program.cs"]);
    expect(files()[0].getAttribute("aria-selected")).toBe("true");
    const program = code().value;
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    expect(names()).toEqual(["Program.cs", "Class1.cs"]);
    expect(files()[1].getAttribute("aria-selected")).toBe("true");
    expect(code("كود C# — Class1.cs").value).toBe("public class Class1\n{\n}\n");
    fireEvent.click(files()[0]);
    expect(code("كود C# — Program.cs").value).toBe(program);
    fireEvent.keyDown(files()[0], { key: "ArrowLeft" });   // RTL: left is the next tab
    expect(files()[1].getAttribute("aria-selected")).toBe("true");
  });

  it("a run is given the files joined into one program", async () => {
    const r = studio();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.change(code("كود C# — Class1.cs"), { target: { value: "using System.Text;\npublic class Class1 { }" } });
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(r.run).toHaveBeenCalledTimes(1));
    const sent = r.run.mock.calls[0][0];
    expect(sent.startsWith("using System;\nusing System.Text;\n")).toBe(true);   // the usings lifted to the head, once
    expect(sent).toContain("public class Program");
    expect(sent).toContain("\npublic class Class1 { }");
    expect(await screen.findByText("Program.cs، Class1.cs")).toBeTruthy();
  });

  it("rename: a good name is kept (.cs added); a bad or taken name is refused and said; the first file cannot be renamed or deleted", () => {
    studio();
    expect(screen.queryByRole("button", { name: /^غيّر اسم الملف/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.click(screen.getByRole("button", { name: "غيّر اسم الملف Class1.cs" }));
    let box = screen.getByRole("textbox", { name: "اسم جديد للملف Class1.cs" });
    fireEvent.change(box, { target: { value: "Student" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(names()).toEqual(["Program.cs", "Student.cs"]);
    fireEvent.click(screen.getByRole("button", { name: "غيّر اسم الملف Student.cs" }));
    box = screen.getByRole("textbox", { name: "اسم جديد للملف Student.cs" });
    fireEvent.change(box, { target: { value: "طالب" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(names()).toEqual(["Program.cs", "Student.cs"]);
    expect(screen.getByTestId("csharp-tabs-note").textContent).toContain("حروف لاتينية");
    fireEvent.click(screen.getByRole("button", { name: "غيّر اسم الملف Student.cs" }));
    box = screen.getByRole("textbox", { name: "اسم جديد للملف Student.cs" });
    fireEvent.change(box, { target: { value: "program.cs" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(names()).toEqual(["Program.cs", "Student.cs"]);
    expect(screen.getByTestId("csharp-tabs-note").textContent).toBe("في البرنامج ملف بهذا الاسم.");
    fireEvent.click(files()[0]);
    expect(screen.queryByRole("button", { name: /^احذف الملف/ })).toBeNull();
  });

  it("delete is undoable; at most 8 files", () => {
    studio();
    for (let i = 0; i < 7; i++) fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    expect(files()).toHaveLength(8);
    expect(screen.queryByRole("button", { name: "أضف ملفًا" })).toBeNull();
    fireEvent.click(files()[3]);
    fireEvent.change(code("كود C# — Class3.cs"), { target: { value: "public class Class3 { int kept; }" } });
    fireEvent.click(screen.getByRole("button", { name: "احذف الملف Class3.cs" }));
    expect(names()).not.toContain("Class3.cs");
    fireEvent.click(screen.getAllByRole("button", { name: "تراجع عن حذف Class3.cs" })[0]);
    expect(names()).toContain("Class3.cs");
    fireEvent.click(files()[names().indexOf("Class3.cs")]);
    expect(code("كود C# — Class3.cs").value).toBe("public class Class3 { int kept; }");
  });

  it("deleting down to one file: the program again, named Program.cs; «إعادة القالب» of several files is undoable", () => {
    studio();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.click(screen.getByRole("button", { name: "احذف الملف Class1.cs" }));
    expect(names()).toEqual(["Program.cs"]);
    expect(code().value).toContain("public class Program");
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.click(screen.getByRole("button", { name: "إعادة القالب" }));
    expect(names()).toEqual(["Program.cs"]);
    fireEvent.click(screen.getAllByRole("button", { name: "تراجع عن إعادة القالب" })[0]);
    expect(names()).toEqual(["Program.cs", "Class1.cs"]);
  });
});

describe("CE10 — the compiler's places in the learner's files", () => {
  it("a message names its file and line; pressing it opens that file; the error text says the file", async () => {
    let program = "";
    const r = studio({
      run: vi.fn(async (source: string) => {
        program = source;
        const line = source.split("\n").findIndex(l => l.includes("Consol.")) + 1;
        return { status: "compile-error" as const, stdout: "", stderr: "Program.cs(" + line + ",9): error CS0103: The name 'Consol' does not exist in the current context" };
      }),
    });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.change(code("كود C# — Class1.cs"), { target: { value: "public class Class1\n{\n    void F() {\n        Consol.WriteLine();\n    }\n}" } });
    fireEvent.click(files()[0]);
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(r.run).toHaveBeenCalled());
    expect(program).toContain("Consol.");
    const diags = await screen.findByTestId("csharp-diagnostics");
    const diag = within(diags).getByRole("button");
    expect(diag.querySelector(".stt-cs-diag-at")?.textContent).toBe("Class1.cs: السطر 4، العمود 9");
    expect(screen.getByTestId("csharp-errors").textContent).toBe("Class1.cs(4,9): error CS0103: The name 'Consol' does not exist in the current context");
    fireEvent.click(diag);
    expect(files()[1].getAttribute("aria-selected")).toBe("true");
    expect(code("كود C# — Class1.cs").value).toContain("Consol.");
  });
});

describe("CE10 — the visual run walks the files", () => {
  it("the player's line in another file opens that file's tab, its line lit there", async () => {
    const r = studio({
      trace: vi.fn(async (source: string, stdin: string) => {
        const at = source.split("\n").findIndex(l => l.includes("int y = 2;")) + 1;
        const step = (line: number) => ({ line, note: "", frames: [{ name: "Main", vars: [] }], objs: [], out: "" });
        return readLabTrace({ status: "success", stdout: "", stderr: "", steps: [step(at)] }, source, stdin);
      }),
    });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.change(code("كود C# — Class1.cs"), { target: { value: "public class Class1\n{\n    public static void F()\n    {\n        int y = 2;\n    }\n}" } });
    fireEvent.click(files()[0]);
    fireEvent.click(within(screen.getByRole("toolbar", { name: "أدوات المحرر" })).getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(r.trace).toHaveBeenCalled());
    await waitFor(() => expect(files()[1].getAttribute("aria-selected")).toBe("true"));
    expect(code("كود C# — Class1.cs").value).toContain("int y = 2;");
    fireEvent.click(files()[0]);                                       // a tab chosen by hand stays chosen
    expect(files()[0].getAttribute("aria-selected")).toBe("true");
  });
});

describe("CE10b — the visual run says each line in its own file", () => {
  it("the listing goes file by file with each file's numbers; the step's line, the breakpoints and the table say the file", async () => {
    const r = studio({
      trace: vi.fn(async (source: string, stdin: string) => {
        const at = source.split("\n").findIndex(l => l.includes("int y = 2;")) + 1;
        const step = (line: number) => ({ line, note: "", frames: [{ name: "Main", vars: [["y", { t: "v", s: "2" }]] }], objs: [], out: "" });
        return readLabTrace({ status: "success", stdout: "", stderr: "", steps: [step(at)] }, source, stdin);
      }),
    });
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.change(code("كود C# — Class1.cs"), { target: { value: "using System.Text;\npublic class Class1\n{\n    public static void F()\n    {\n        int y = 2;\n    }\n}" } });
    fireEvent.click(within(screen.getByRole("toolbar", { name: "أدوات المحرر" })).getByRole("button", { name: "تشغيل مرئي" }));
    await waitFor(() => expect(r.trace).toHaveBeenCalled());
    const listing = await screen.findByRole("list", { name: "البرنامج" });
    expect(within(listing).getAllByTestId("lab-trace-filehead").map(h => h.textContent)).toEqual(["Program.cs", "Class1.cs"]);
    const current = listing.querySelector(".learning-trace-line.is-current")!;
    expect(current.textContent).toContain("int y = 2;");
    expect(current.querySelector(".learning-trace-lineno")!.textContent).toBe("6");          // line 6 OF Class1.cs (the program's is larger)
    const top = listing.querySelectorAll(".learning-trace-line");
    expect([...top].slice(0, 2).map(l => l.querySelector(".learning-trace-lineno")!.textContent)).toEqual(["", ""]);   // the lifted usings
    expect(screen.getByText(/السطر 6 في Class1\.cs/)).toBeTruthy();
    fireEvent.click(within(listing).getByRole("button", { name: "نقطة توقّف على السطر 6 في Class1.cs" }));
    expect(screen.getByText("نقاط التوقف: Class1.cs:6.")).toBeTruthy();
    fireEvent.click(screen.getByTestId("lab-trace-more"));
    fireEvent.click(screen.getByRole("checkbox", { name: "جدول التتبّع" }));
    const table = within(screen.getByTestId("lab-trace-table"));
    expect(table.getAllByRole("row")[1].textContent).toContain("Class1.cs:6");
  });
});

describe("CE10 — kept on this device", () => {
  it("the draft keeps every file and comes back as tabs; «أمثلتي» keeps them too", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const first = render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.change(code("كود C# — Class1.cs"), { target: { value: "public class Class1 { }" } });
    vi.advanceTimersByTime(500);
    expect(readDraft(KEY)?.files?.map(f => f.name)).toEqual(["Program.cs", "Class1.cs"]);
    fireEvent.click(screen.getByTestId("csharp-my-programs"));
    fireEvent.change(screen.getByRole("textbox", { name: "اسم البرنامج" }), { target: { value: "مشروع" } });
    fireEvent.click(screen.getByRole("button", { name: "احفظ في «أمثلتي»" }));
    expect(readExamples(KEY)[0].files?.map(f => f.name)).toEqual(["Program.cs", "Class1.cs"]);
    first.unmount();
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    expect(names()).toEqual(["Program.cs", "Class1.cs"]);
  });

  it("«حفظ ملف ‎.cs» saves the OPEN file under its own name", () => {
    const saved: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
    URL.createObjectURL = vi.fn(() => "blob:x"); URL.revokeObjectURL = vi.fn();
    studio();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.click(within(screen.getByRole("toolbar", { name: "أدوات المحرر" })).getByRole("button", { name: "حفظ ملف ‎.cs" }));
    fireEvent.click(files()[0]);
    fireEvent.click(within(screen.getByRole("toolbar", { name: "أدوات المحرر" })).getByRole("button", { name: "حفظ ملف ‎.cs" }));
    expect(saved).toEqual(["Class1.cs", "Program.cs"]);
  });

  it("several .cs files open at once: one program, the file with Main first, undoable; more than 8 refused", async () => {
    studio();
    const input = screen.getByTestId("csharp-file-input") as HTMLInputElement;
    expect(input.multiple).toBe(true);
    const student = new File(["public class Student { }"], "Student.cs");
    const main = new File(["using System;\nclass App { static void Main() { } }"], "App.cs");
    fireEvent.change(input, { target: { files: [student, main] } });
    await waitFor(() => expect(names()).toEqual(["App.cs", "Student.cs"]));
    expect(screen.getByTestId("csharp-files-note").textContent).toBe("فُتحت 2 ملفات في برنامج واحد.");
    fireEvent.click(screen.getByTestId("csharp-my-programs"));   // «برامجي»: where files open (and are undone)
    fireEvent.click(screen.getByRole("button", { name: "تراجع عن فتح الملفات" }));
    expect(names()).toEqual(["Program.cs"]);
    const many = Array.from({ length: 9 }, (_, i) => new File(["class C" + i + " { }"], "C" + i + ".cs"));
    fireEvent.change(input, { target: { files: many } });
    await waitFor(() => expect(screen.getByTestId("csharp-files-note").textContent).toBe("اختر 8 ملفات على الأكثر."));
    expect(names()).toEqual(["Program.cs"]);
  });

  it("the stacked layout (no studio) has no file tabs and opens one file", () => {
    render(<CSharpEditorTool runner={runner()} draftKey={KEY} />);
    expect(screen.queryByRole("tablist", { name: "ملفات البرنامج" })).toBeNull();
    expect((screen.getByTestId("csharp-file-input") as HTMLInputElement).multiple).toBe(false);
  });
});
