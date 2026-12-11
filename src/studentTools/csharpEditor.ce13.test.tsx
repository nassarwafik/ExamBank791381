// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX, writeDraft } from "./csharpDrafts";
import { joinProject } from "./csharpProject";
import { readLabTrace } from "./labTrace";
import { formatCSharp } from "./csharpFormat";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests } from "./csharpStudioPrefs";

// CE13 (docs/enterprise-csharp-editor-review-ce.md §23; owner request 2026-12-11, improvement 7) — «تنسيق» (Shift+Alt+F) in the C#
// studio: each line's leading indentation set from the program's structure, the spaces at lines' ends removed; nothing else in a line,
// no line added or removed; a line that starts inside a multi-line string or comment kept exactly. Only in the studio.

const KEY = CSHARP_DRAFT_PREFIX + "ce13";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

/** Lines written flush left, as a learner pastes them. */
const flat = (s: string) => s.split("\n").map(l => l.trimStart()).join("\n");

describe("CE13 — formatCSharp (pure)", () => {
  it("braces, a switch's cases, a braceless if / else / for, a lambda's body, a call chain, a call over two lines", () => {
    const good = [
      "using System;",
      "class Program {",
      "    static void Main() {",
      "        int x = 5;",
      "        if (x > 3)",
      "            Console.WriteLine(\"big\");",
      "        else",
      "        {",
      "            Console.WriteLine(\"small\");",
      "        }",
      "        switch (x) {",
      "            case 1:",
      "                Console.WriteLine(1);",
      "                break;",
      "            default:",
      "                break;",
      "        }",
      "        list.ForEach(v => {",
      "            Console.WriteLine(v);",
      "        });",
      "        for (int i = 0; i < 3; i++)",
      "            for (int j = 0; j < 3; j++)",
      "                Console.Write(i);",
      "        var q = list",
      "            .Where(v => v > 1)",
      "            .ToList();",
      "        Console.WriteLine(Sum(1,",
      "            2));",
      "    }",
      "}",
      "",
    ].join("\n");
    expect(formatCSharp(flat(good))).toBe(good);
    expect(formatCSharp(good)).toBe(good);                                     // already formatted: the same
  });
  it("Allman braces (each on its own line), else if, while / do, nested blocks", () => {
    const good = [
      "public class A",
      "{",
      "    public void F(int n)",
      "    {",
      "        if (n == 0)",
      "        {",
      "            return;",
      "        }",
      "        else if (n < 0)",
      "            n = -n;",
      "        while (n > 0)",
      "        {",
      "            n--;",
      "        }",
      "        do",
      "            n++;",
      "        while (n < 3);",
      "    }",
      "}",
    ].join("\n");
    expect(formatCSharp(flat(good))).toBe(good);
    expect(formatCSharp(good.replace(/^ {4}/gm, "  "))).toBe(good);            // two spaces → four
    expect(formatCSharp(good.replace(/^((?: {4})+)/gm, m => "\t".repeat(m.length / 4)))).toBe(good);   // tabs → spaces
  });
  it("braces inside strings, characters, interpolations and comments are not structure", () => {
    const good = [
      "class B {",
      "    void F() {",
      "        var a = \"{ not { a brace\";",
      "        var b = '{';",
      "        var c = '\\'';",
      "        var d = $\"{x} and {{literal}}\";",
      "        var e = $\"{(x > 0 ? \"}\" : \"{\")}\";",
      "        // a comment { with a brace",
      "        /* another { */ Console.WriteLine(a);",
      "        var f = \"escaped \\\" { quote\";",
      "    }",
      "}",
    ].join("\n");
    expect(formatCSharp(flat(good))).toBe(good);
  });
  it("a line that starts inside a verbatim string, a raw string or a block comment keeps its text exactly (its spaces too)", () => {
    const src = [
      "class C {",
      "void F() {",
      "var s = @\"line one {",
      "   keep these   ",
      "}\";",
      "var r = \"\"\"",
      "  raw { text",
      "  \"\"\";",
      "/* block",
      "      comment { */",
      "Done();",
      "}",
      "}",
    ].join("\n");
    const out = formatCSharp(src).split("\n");
    expect(out[2]).toBe("        var s = @\"line one {");
    expect(out[3]).toBe("   keep these   ");                                  // inside the string: its trailing spaces are its text
    expect(out[4]).toBe("}\";");
    expect(out[6]).toBe("  raw { text");
    expect(out[7]).toBe("  \"\"\";");
    expect(out[9]).toBe("      comment { */");
    expect(out[10]).toBe("        Done();");                                   // after them, the structure as if they were not there
    expect(out[11]).toBe("    }");
  });
  it("never adds or removes a line; blank lines stay (emptied); spaces at a line's end go; nothing inside a line changes", () => {
    const src = "class D {   \n\n   \nint  x=1 ;  \n}\n\n";
    const out = formatCSharp(src);
    expect(out).toBe("class D {\n\n\n    int  x=1 ;\n}\n\n");
    expect(out.split("\n")).toHaveLength(src.split("\n").length);
  });
  it("preprocessor: #if / #else / #endif at column 1, #region at the code's level; a closing brace never below 0", () => {
    expect(formatCSharp("class E {\n#if DEBUG\nint a;\n#endif\n#region R\nint b;\n#endregion\n}\n}\n}")).toBe(
      "class E {\n#if DEBUG\n    int a;\n#endif\n    #region R\n    int b;\n    #endregion\n}\n}\n}");
  });
  it("a block under two braceless loops; an else that pairs with an inner braceless if; a continuation aligned by its author keeps its place", () => {
    const good = [
      "static int F(int[,] m, int[] A, int s, int e)",
      "{",
      "    for (int i = 0; i < 3; i++)",
      "        for (int j = 0; j < 3; j++)",
      "        {",
      "            if (m[i, j] == 0)",
      "                return i;",
      "        }",
      "    if (s == e)",
      "        if (A[s] > 0)",
      "            return A[s];",
      "        else",
      "            return 0;",
      "    return Build(Left(A),",
      "                 A[s],",
      "                 Right(A));",
      "}",
    ].join("\n");
    expect(formatCSharp(good)).toBe(good);
    expect(formatCSharp(flat(good)).split("\n").slice(0, 13)).toEqual(good.split("\n").slice(0, 13));
    expect(formatCSharp(flat(good)).split("\n")[14]).toBe("        A[s],");   // pasted flat: one level in under its statement
    expect(formatCSharp(good.replace(/^ {4}/gm, "  ")).split("\n")[14]).toBe("                 A[s],");   // moved with its statement
  });
  it("a statement on the head's line, or a head whose ( spans lines, is not a braceless head", () => {
    expect(formatCSharp("void F() {\nif (a) b();\nc();\nwhile (x) ;\nd();\n}")).toBe("void F() {\n    if (a) b();\n    c();\n    while (x) ;\n    d();\n}");
  });
  it("every program of the editor's starters and templates is already formatted", () => {
    const starter = "using System;\n\npublic class Program\n{\n    public static void Main()\n    {\n        Console.WriteLine(\"مرحبا\");\n    }\n}\n";
    expect(formatCSharp(starter)).toBe(starter);
    for (const t of ["public class Class1\n{\n}\n", "public interface IShape1\n{\n}\n", "public enum Kind1\n{\n    First,\n    Second,\n}\n", "public record Item1(string Name);\n"]) expect(formatCSharp(t)).toBe(t);
  });
});

const runner = () => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
});
const MESSY = "class Program {\nstatic void Main() {\nSystem.Console.WriteLine(1);\n}\n}\n";
const NEAT = "class Program {\n    static void Main() {\n        System.Console.WriteLine(1);\n    }\n}\n";
const code = (name = "كود C#") => screen.getByRole("textbox", { name }) as HTMLTextAreaElement;
const note = () => screen.getByTestId("csharp-tabs-note").textContent;

describe("CE13 — «تنسيق» in the studio", () => {
  it("the button formats the program; the caret stays on its line (its column moved with the indentation); «تراجع عن التنسيق» puts it back", async () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: MESSY } });
    const ta = code();
    const at = MESSY.indexOf("Console");                                      // line 3, column 8
    ta.setSelectionRange(at, at);
    fireEvent.select(ta);
    expect(screen.getByTestId("csharp-where").textContent).toContain("السطر 3، العمود 8");
    fireEvent.click(screen.getByRole("button", { name: "تنسيق" }));
    expect(code().value).toBe(NEAT);
    expect(note()).toBe("نُسّق البرنامج.");
    await waitFor(() => expect(code().selectionStart).toBe(NEAT.indexOf("Console")));   // line 3, column 16
    fireEvent.click(screen.getByRole("button", { name: "تراجع عن التنسيق" }));
    expect(code().value).toBe(MESSY);
    expect(screen.queryByTestId("csharp-format-undo")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "تنسيق" }));
    fireEvent.click(screen.getByRole("button", { name: "تنسيق" }));
    expect(note()).toBe("البرنامج منسّق من قبل.");
  });
  it("Shift+Alt+F (also by the key's place: an Arabic layout) formats; the undo goes once the file is changed after it", async () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.change(code(), { target: { value: MESSY } });
    const ev = new KeyboardEvent("keydown", { key: "ب", code: "KeyF", shiftKey: true, altKey: true, bubbles: true, cancelable: true });
    code().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    await waitFor(() => expect(code().value).toBe(NEAT));
    expect(screen.getByTestId("csharp-format-undo")).toBeTruthy();
    fireEvent.change(code(), { target: { value: NEAT + "// more\n" } });
    expect(screen.queryByTestId("csharp-format-undo")).toBeNull();
  });
  it("several files: the OPEN file only (another file not formatted stays so); the note names it", () => {
    const files = [
      { name: "Program.cs", source: "public class Program\n{\npublic static void Main()\n{\nnew Student();\n}\n}\n" },   // not formatted: stays so
      { name: "Student.cs", source: "public class Student {\npublic string Name;\npublic void Say() {\nSystem.Console.WriteLine(Name);\n}\n}\n" },
    ];
    writeDraft(KEY, { source: joinProject(files).source, stdin: "", files }, false);
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    fireEvent.click(within(screen.getByRole("tablist", { name: "ملفات البرنامج" })).getByRole("tab", { name: "Student.cs" }));
    fireEvent.click(screen.getByRole("button", { name: "تنسيق" }));
    expect(code("كود C# — Student.cs").value).toBe(formatCSharp(files[1].source));
    expect(code("كود C# — Student.cs").value.split("\n")[3]).toBe("        System.Console.WriteLine(Name);");
    expect(note()).toBe("نُسّق الملف Student.cs.");
    fireEvent.click(within(screen.getByRole("tablist", { name: "ملفات البرنامج" })).getByRole("tab", { name: "Program.cs" }));
    expect(code("كود C# — Program.cs").value).toBe(files[0].source);
    expect(formatCSharp(files[0].source)).not.toBe(files[0].source);
  });
});

describe("CE13 — never outside the studio", () => {
  it("the stacked editor and a write-only editor (an exam's tool bar): no «تنسيق», and Shift+Alt+F is left alone", () => {
    for (const ui of [<CSharpEditorTool runner={runner()} draftKey={KEY} />, <CSharpEditorTool full />, <CSharpEditorTool />]) {
      const { unmount } = render(ui);
      fireEvent.change(code(), { target: { value: MESSY } });
      expect(screen.queryByRole("button", { name: "تنسيق" })).toBeNull();
      const ev = new KeyboardEvent("keydown", { key: "F", code: "KeyF", shiftKey: true, altKey: true, bubbles: true, cancelable: true });
      code().dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
      expect(code().value).toBe(MESSY);
      unmount();
    }
  });
});
