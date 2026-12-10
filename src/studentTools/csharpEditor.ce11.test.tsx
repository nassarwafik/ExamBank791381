// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { joinProject } from "./csharpProject";
import { readZip, writeZip } from "./csharpZip";
import { readLabTrace } from "./labTrace";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests } from "./csharpStudioPrefs";

// CE11 (docs/enterprise-csharp-editor-review-ce.md §21; owner request 2026-12-10) — the C# studio, more like a real IDE:
//   1. a status bar: the caret's line and column, the open file, the program's size of the editor's 16 KB;
//   2. «+» → a kind (class, interface, enum, record) → its name → a file of that kind, its type named as the file;
//   3. tabs: a menu (right click, Shift+F10 / the menu key): rename, save this file, move earlier / later, delete; dragged to reorder
//      (the first file stays first); a red mark on a tab whose file has compiler errors;
//   4. «حفظ المشروع ‎.zip» (every file in one .zip, made here) and a .zip opened as the project.

const KEY = CSHARP_DRAFT_PREFIX + "ce11";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const runner = (over: Record<string, unknown> = {}) => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async (_source: string, _stdin: string) => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
  ...over,
});
const studio = (over: Record<string, unknown> = {}) => { const r = runner(over); render(<CSharpEditorTool runner={r} full draftKey={KEY} />); return r; };
const tabs = () => within(screen.getByRole("tablist", { name: "ملفات البرنامج" })).getAllByRole("tab");
const names = () => tabs().map(t => t.textContent);
const code = (name = "كود C#") => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
const where = () => screen.getByTestId("csharp-where").textContent;
const add = (kind: string, name?: string) => {
  fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
  fireEvent.click(within(screen.getByRole("menu", { name: "نوع الملف الجديد" })).getByRole("menuitem", { name: kind }));
  const box = screen.getByRole("textbox", { name: "اسم الملف الجديد (" + kind + ")" });
  if (name !== undefined) fireEvent.change(box, { target: { value: name } });
  fireEvent.keyDown(box, { key: "Enter" });
};
const ready = () => waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));

describe("CE11 — the status bar", () => {
  it("the caret's line and column, the open file, the program's size; another tab says its own file", () => {
    studio();
    expect(where()).toContain("السطر 1، العمود 1");
    expect(where()).toContain("Program.cs");
    expect(where()).toMatch(/0\.\d من 16 كيلوبايت/);
    const ta = code();
    ta.setSelectionRange(ta.value.indexOf("Main"), ta.value.indexOf("Main"));   // «    public static void Main()» — line 5, column 24
    fireEvent.select(ta);
    expect(where()).toContain("السطر 5، العمود 24");
    add("صنف (class)");
    expect(where()).toContain("Class1.cs");
    expect(where()).toContain("السطر 1، العمود 1");
  });
});

describe("CE11 — a new file from a template", () => {
  it("interface, enum, record: the kind's template, its type named as the file; the name can be typed; Esc gives up", () => {
    studio();
    add("واجهة (interface)", "IAnimal");
    expect(names()).toEqual(["Program.cs", "IAnimal.cs"]);
    expect(code("كود C# — IAnimal.cs").value).toBe("public interface IAnimal\n{\n}\n");
    add("تعداد (enum)");
    expect(code("كود C# — Kind1.cs").value).toBe("public enum Kind1\n{\n    First,\n    Second,\n}\n");
    add("سجل (record)", "Point.cs");
    expect(code("كود C# — Point.cs").value).toBe("public record Point(string Name);\n");
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.click(within(screen.getByRole("menu", { name: "نوع الملف الجديد" })).getByRole("menuitem", { name: "صنف (class)" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "اسم الملف الجديد (صنف (class))" }), { key: "Escape" });
    expect(names()).toHaveLength(4);
    add("صنف (class)", "2bad");
    expect(names()).toHaveLength(4);
    expect(screen.getByTestId("csharp-tabs-note").textContent).toContain("حروف لاتينية");
  });
  it("a file of an interface / enum / struct / record stays a top-level type (never nested in Program)", () => {
    const j = joinProject([{ name: "Program.cs", source: "static void Main() { }" }, { name: "Kind.cs", source: "public enum Kind { A }" }, { name: "P.cs", source: "public record P(int X);" }]);
    expect(j.source).toContain("public partial class Program {\nstatic void Main() { }\n}");
    expect(j.source).toContain("\npublic enum Kind { A }\npublic record P(int X);");
  });
});

describe("CE11 — the tabs: a menu, an order, a mark", () => {
  it("right click: rename / save / move / delete; the first file's menu only saves; Esc closes back on the tab", () => {
    studio();
    add("صنف (class)"); add("صنف (class)");
    fireEvent.contextMenu(tabs()[0]);
    let menu = screen.getByRole("menu", { name: "قائمة الملف Program.cs" });
    expect(within(menu).getAllByRole("menuitem").map(m => m.textContent)).toEqual(["حفظ هذا الملف ‎.cs"]);
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.keyDown(tabs()[1], { key: "F10", shiftKey: true });
    menu = screen.getByRole("menu", { name: "قائمة الملف Class1.cs" });
    expect(within(menu).getAllByRole("menuitem").map(m => m.textContent)).toEqual(["إعادة تسمية", "حفظ هذا الملف ‎.cs", "أخِّره في الترتيب", "حذف الملف"]);
    expect(document.activeElement?.textContent).toBe("إعادة تسمية");
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent).toBe("حفظ هذا الملف ‎.cs");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "أخِّره في الترتيب" }));
    expect(names()).toEqual(["Program.cs", "Class2.cs", "Class1.cs"]);
    fireEvent.contextMenu(tabs()[2]);
    fireEvent.click(within(screen.getByRole("menu")).getByRole("menuitem", { name: "حذف الملف" }));
    expect(names()).toEqual(["Program.cs", "Class2.cs"]);
  });
  it("dragged to reorder; the first file is not dragged and nothing is dropped before it", () => {
    studio();
    add("صنف (class)"); add("صنف (class)");
    expect(tabs()[0].getAttribute("draggable")).toBe("false");
    fireEvent.dragStart(tabs()[2]);
    fireEvent.dragOver(tabs()[1]);
    fireEvent.drop(tabs()[1]);
    expect(names()).toEqual(["Program.cs", "Class2.cs", "Class1.cs"]);
    fireEvent.dragStart(tabs()[1]);
    fireEvent.drop(tabs()[0]);
    expect(names()).toEqual(["Program.cs", "Class2.cs", "Class1.cs"]);
  });
  it("a tab whose file has compiler errors is marked (and says so to a screen reader)", async () => {
    studio({
      run: vi.fn(async (source: string) => ({ status: "compile-error" as const, stdout: "", stderr: "Program.cs(" + (source.split("\n").findIndex(l => l.includes("Oops")) + 1) + ",5): error CS0103: x" })),
    });
    await ready();
    add("صنف (class)");
    fireEvent.change(code("كود C# — Class1.cs"), { target: { value: "public class Class1\n{\n    void F() { Oops(); }\n}" } });
    fireEvent.click(screen.getByRole("button", { name: "تشغيل" }));
    await waitFor(() => expect(tabs()[1].classList.contains("has-errors")).toBe(true));
    expect(tabs()[1].textContent).toBe("Class1.cs — فيه أخطاء");
    expect(tabs()[0].classList.contains("has-errors")).toBe(false);
  });
});

describe("CE11 — the project as a .zip", () => {
  it("«حفظ المشروع ‎.zip»: every file, by name, in one Project.zip made here", async () => {
    let blob: Blob | null = null, saved = "";
    URL.createObjectURL = vi.fn((b: Blob) => { blob = b; return "blob:x"; }) as never; URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved = this.download; });
    studio();
    add("صنف (class)", "Student");
    fireEvent.click(screen.getByTestId("csharp-my-programs"));
    fireEvent.click(screen.getByRole("button", { name: "حفظ المشروع ‎.zip" }));
    expect(saved).toBe("Project.zip");
    const back = await readZip(new Uint8Array(await blob!.arrayBuffer()), 16384);
    expect(back.ok && back.files.map(f => f.name)).toEqual(["Program.cs", "Student.cs"]);
    expect(back.ok && new TextDecoder().decode(back.files[1].bytes)).toBe("public class Student\n{\n}\n");
  });
  it("a .zip opened: its .cs files become the tabs, the one with Main first; undoable; a broken .zip is refused and said", async () => {
    studio();
    const zip = writeZip([{ name: "src/Node.cs", text: "class Node { }" }, { name: "App.cs", text: "class App { static void Main() { } }" }, { name: "notes.txt", text: "x" }]);
    const input = screen.getByTestId("csharp-file-input") as HTMLInputElement;
    expect(input.accept).toContain(".zip");
    fireEvent.change(input, { target: { files: [new File([zip as BlobPart], "Lesson.zip", { type: "application/zip" })] } });
    await waitFor(() => expect(names()).toEqual(["App.cs", "Node.cs"]));
    expect(screen.getByTestId("csharp-files-note").textContent).toBe("فُتح المشروع Lesson.zip: 2 ملفات (تُرك 1 ملفًا ليس C#).");
    fireEvent.click(screen.getByTestId("csharp-my-programs"));
    fireEvent.click(screen.getByRole("button", { name: "تراجع عن فتح Lesson.zip" }));
    expect(names()).toEqual(["Program.cs"]);
    fireEvent.change(input, { target: { files: [new File(["not a zip"], "Broken.zip")] } });
    await waitFor(() => expect(screen.getByTestId("csharp-files-note").textContent).toBe("هذا ليس ملفًا مضغوطًا (‎.zip) صالحًا."));
    expect(names()).toEqual(["Program.cs"]);
  });
});
