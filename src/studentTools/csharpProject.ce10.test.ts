import { describe, expect, it } from "vitest";
import { asFileName, checkFileName, joinProject, traceLinesOf, newFileName, originOf, programLineOf, readFiles, relabelPlaces, PROJECT_FILES_MAX, type CsFile } from "./csharpProject";
import { compilerMessagesOf } from "../coding/compilerMessages";

// CE10 (docs/enterprise-csharp-editor-review-ce.md §20) — several files, one program: the join, and every line back to its file.

const MAIN: CsFile = { name: "Program.cs", source: "using System;\n\npublic class Program\n{\n    public static void Main()\n    {\n        var s = new Student(\"Ali\", 92);\n        Console.WriteLine(s);\n    }\n}" };
const STUDENT: CsFile = { name: "Student.cs", source: "using System;\nusing System.Text;\n\npublic class Student\n{\n    public string Name;\n    public int Grade;\n    public Student(string n, int g) { Name = n; Grade = g; }\n    public override string ToString() => Name + \" \" + Grade;\n}" };

describe("CE10 — one file is the program exactly as typed", () => {
  it("the same text, every line its own", () => {
    const j = joinProject([MAIN]);
    expect(j.source).toBe(MAIN.source);
    expect(j.origin.length).toBe(MAIN.source.split("\n").length);
    expect(originOf(j, 5)).toEqual({ file: 0, line: 5 });
    expect(relabelPlaces("Program.cs(5,9): error CS0103: x", j, [MAIN])).toBe("Program.cs(5,9): error CS0103: x");
  });
});

describe("CE10 — two files or more joined", () => {
  const files = [MAIN, STUDENT];
  const j = joinProject(files);
  const lines = j.source.split("\n");
  it("the usings lifted to the head, each once; in their files they become blank lines", () => {
    expect(lines.slice(0, 2)).toEqual(["using System;", "using System.Text;"]);
    expect(j.source.match(/using System;/g)).toHaveLength(1);
    expect(originOf(j, 1)).toEqual({ file: 0, line: 1 });                      // first said in Program.cs
    expect(originOf(j, 2)).toEqual({ file: 1, line: 2 });
  });
  it("every other line keeps its number in its file, the files in tab order", () => {
    const at = (file: number, line: number) => lines[programLineOf(j, file, line)! - 1];
    expect(at(0, 7)).toBe("        var s = new Student(\"Ali\", 92);");
    expect(at(1, 4)).toBe("public class Student");
    expect(at(1, 9)).toBe("    public override string ToString() => Name + \" \" + Grade;");
    expect(programLineOf(j, 0, 7)! < programLineOf(j, 1, 4)!).toBe(true);
    expect(lines[programLineOf(j, 1, 1)! - 1]).toBe("");                         // a lifted using: blank where it was
  });
  it("a file with no class is wrapped as Program on lines of its own, which belong to no file", () => {
    const bare: CsFile = { name: "Program.cs", source: "static void Main()\n{\n    Console.WriteLine(new Student(\"A\", 1));\n}" };
    const k = joinProject([bare, STUDENT]);
    const ls = k.source.split("\n");
    const open = ls.indexOf("public partial class Program {");
    expect(open).toBeGreaterThan(-1);
    expect(originOf(k, open + 1)).toBeNull();
    expect(ls[open + 1]).toBe("static void Main()");
    expect(originOf(k, open + 2)).toEqual({ file: 0, line: 1 });
    expect(ls[programLineOf(k, 0, 4)!]).toBe("}");                               // the wrap's own closing line, after the file's last
    expect(originOf(k, programLineOf(k, 0, 4)! + 1)).toBeNull();
  });
  it("only the HEAD usings are lifted: `using var` and a using statement inside code stay where they are", () => {
    const f: CsFile = { name: "A.cs", source: "// note\nusing System;\nclass A {\n  void F() { using var r = new System.IO.StringReader(\"\"); using System.Text; }\n}" };
    const k = joinProject([MAIN, f]);
    expect(k.source).toContain("using var r = new System.IO.StringReader(\"\");");
    expect(k.source.split("\n")[programLineOf(k, 1, 2)! - 1]).toBe("");
  });
  it("the runners' places said in the learner's files: compiler messages and stack traces", () => {
    const at = programLineOf(j, 1, 8)!;
    const text = "Program.cs(" + at + ",44): error CS0103: The name 'x' does not exist\n   at Student..ctor() in Program.cs:line " + at;
    expect(relabelPlaces(text, j, files)).toBe("Student.cs(8,44): error CS0103: The name 'x' does not exist\n   at Student..ctor() in Student.cs:line 8");
    expect(compilerMessagesOf(text)[0]).toMatchObject({ line: at, column: 44 });                    // read from the program's text
    expect(originOf(j, compilerMessagesOf(text)[0].line)).toEqual({ file: 1, line: 8 });             // then placed in its file
  });
});

describe("CE10 — file names", () => {
  it("Latin letters, digits, «_», «.cs»; no repeat, case-insensitive; a length limit", () => {
    expect(checkFileName("Student.cs", ["Program.cs"])).toBe("ok");
    expect(checkFileName("program.cs", ["Program.cs"])).toBe("taken");
    for (const bad of ["طالب.cs", "1A.cs", "A.txt", "A b.cs", "../A.cs", ".cs", "A.cs.cs"]) expect(checkFileName(bad, [])).toBe("form");
    expect(checkFileName("A".repeat(40) + ".cs", [])).toBe("long");
    expect(asFileName(" student ")).toBe("student.cs");
    expect(asFileName("Node.CS")).toBe("Node.cs");
    expect(asFileName("طالب")).toBeNull();
    expect(newFileName([MAIN, { name: "Class1.cs", source: "" }])).toBe("Class2.cs");
  });
  it("a stored project is read back only when every file is valid", () => {
    expect(readFiles([MAIN, STUDENT])).toEqual([MAIN, STUDENT]);
    expect(readFiles([MAIN, { ...STUDENT, name: "Program.cs" }])).toBeNull();
    expect(readFiles([MAIN, { name: "B.cs" }])).toBeNull();
    expect(readFiles([])).toBeNull();
    expect(readFiles(Array.from({ length: PROJECT_FILES_MAX + 1 }, (_, i) => ({ name: "F" + i + ".cs", source: "" })))).toBeNull();
    expect(readFiles("x")).toBeNull();
  });
});

describe("CE10b — how the visual run says a line", () => {
  it("each program line → its number in its file and the file; the lifted usings and the join's own lines have no number", () => {
    const files: CsFile[] = [{ name: "Program.cs", source: "using System;\nstatic void Main() { }" }, { name: "Node.cs", source: "using System;\nclass Node { }" }];
    const j = joinProject(files);
    const say = traceLinesOf(j, files);
    const lines = j.source.split("\n");
    expect(say(1)).toEqual({ line: null, file: null });                                    // «using System;» lifted once, at the top
    expect(say(lines.indexOf("static void Main() { }") + 1)).toEqual({ line: 2, file: "Program.cs" });
    expect(say(lines.indexOf("public partial class Program {") + 1)).toEqual({ line: null, file: null });
    expect(say(lines.indexOf("class Node { }") + 1)).toEqual({ line: 2, file: "Node.cs" });
    expect(j.head).toBe(1);
    expect(joinProject([files[0]]).head).toBe(0);
  });
});
