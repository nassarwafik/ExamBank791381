// CE10 (docs/enterprise-csharp-editor-review-ce.md §20; owner decision 2026-12-09) — SEVERAL FILES in the C# studio, one program.
// The learner writes each class in its own file (Program.cs, Student.cs, Node.cs…), as in a real IDE; the editor JOINS them into the one
// program text every runner already takes (the on-device lab and the server's Runner both compile one "Program.cs"), and maps every
// line of that program back to its file — for the compiler's messages, run-time errors and the visual run's current line. Nothing in
// the lab, the Runner or grading changes. Pure: no React, no DOM.
//
// The join (only with two files or more — ONE file is the program exactly as typed, line for line):
//   • the `using` lines at the head of each file are lifted to the program's head, each once (C# allows them only there); in its file the
//     line stays, blank, so every other line keeps its number;
//   • a file that declares no class (the book's style: bare `static void Main()`) is wrapped as `public partial class Program { … }` on
//     lines of their own — so it joins the others' classes as the lab would have wrapped it alone;
//   • the files follow each other in their tab order. Every program line knows where it came from: (file, line), or none for a line
//     the join added.

export type CsFile = { name: string; source: string };
export type Origin = { file: number; line: number };
/** `head`: how many lines at the program's top are the lifted `using` lines (their files keep a blank line in their place). */
export type Joined = { source: string; origin: readonly (Origin | null)[]; head: number };

export const MAIN_FILE = "Program.cs";
export const PROJECT_FILES_MAX = 8;
export const FILE_NAME_MAX = 40;
/** A file's name: Latin letters, digits and «_», not starting with a digit, ending «.cs». */
export const FILE_NAME = /^[A-Za-z_][A-Za-z0-9_]*\.cs$/;

const USING = /^\s*(?:global\s+)?using\s+(?:static\s+)?[A-Za-z_][\w.]*(?:\s*=\s*[A-Za-z_][\w.<>, ]*)?\s*;\s*$/;
const SKIPPABLE = /^\s*(?:$|\/\/)/;
/** As the lab decides whether to wrap a program (tools/csharp-lab/Lab.cs DeclaresClass) — CE11: any type (a file of an interface, an
 *  enum, a struct or a record stays at the top level, never nested in Program). */
const DECLARES_CLASS = /\b(?:class|interface|enum|struct|record)\s+[A-Za-z_]/;
const WRAP_OPEN = "public partial class Program {";

export type NameCheck = "ok" | "form" | "long" | "taken";
/** Whether `name` can name a file among `others` (case-insensitive: two names that differ only in case are one file on many disks). */
export function checkFileName(name: string, others: readonly string[]): NameCheck {
  if (name.length > FILE_NAME_MAX) return "long";
  if (!FILE_NAME.test(name)) return "form";
  return others.some(o => o.toLowerCase() === name.toLowerCase()) ? "taken" : "ok";
}
/** A free name for a new file: Class1.cs, Class2.cs, … */
export function newFileName(files: readonly CsFile[]): string {
  for (let i = 1; ; i++) { const n = "Class" + i + ".cs"; if (checkFileName(n, files.map(f => f.name)) === "ok") return n; }
}
/** A name typed loosely made into a file name: «student» → «student.cs»; null when it cannot be one. */
export function asFileName(typed: string): string | null {
  const t = typed.trim();
  const n = /\.cs$/i.test(t) ? t.slice(0, -3) + ".cs" : t + ".cs";
  return FILE_NAME.test(n) && n.length <= FILE_NAME_MAX ? n : null;
}

/** CE11 (§21) — «+»: a new file from a template, its type named as the file. */
export type FileKind = "class" | "interface" | "enum" | "record";
export const FILE_KINDS: readonly { kind: FileKind; label: string; base: string }[] = [
  { kind: "class", label: "صنف (class)", base: "Class" },
  { kind: "interface", label: "واجهة (interface)", base: "IShape" },
  { kind: "enum", label: "تعداد (enum)", base: "Kind" },
  { kind: "record", label: "سجل (record)", base: "Item" },
];
export function fileTemplate(kind: FileKind, name: string): string {
  const type = name.replace(/\.cs$/, "");
  return kind === "class" ? "public class " + type + "\n{\n}\n"
    : kind === "interface" ? "public interface " + type + "\n{\n}\n"
      : kind === "enum" ? "public enum " + type + "\n{\n    First,\n    Second,\n}\n"
        : "public record " + type + "(string Name);\n";
}
/** A free name for a new file of a kind: Class1.cs, IShape1.cs, … */
export function newKindName(files: readonly CsFile[], base: string): string {
  for (let i = 1; ; i++) { const n = base + i + ".cs"; if (checkFileName(n, files.map(f => f.name)) === "ok") return n; }
}

/** The leading `using` lines of a file (0-based indexes): before its first line that is not blank, a comment or a `using`. */
function leadingUsings(lines: readonly string[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (USING.test(lines[i])) out.push(i);
    else if (!SKIPPABLE.test(lines[i])) break;
  }
  return out;
}

/** The files joined into the one program the runners take, with every line's origin. One file: itself, unchanged. */
export function joinProject(files: readonly CsFile[]): Joined {
  if (files.length === 1) {
    const lines = files[0].source.split("\n");
    return { source: files[0].source, origin: lines.map((_, i) => ({ file: 0, line: i + 1 })), head: 0 };
  }
  const head: string[] = [], headOrigin: Origin[] = [], seen = new Set<string>();
  const body: string[] = [], bodyOrigin: (Origin | null)[] = [];
  files.forEach((f, file) => {
    const lines = f.source.split("\n");
    const lifted = new Set(leadingUsings(lines));
    for (const i of lifted) {
      const u = lines[i].trim().replace(/\s+/g, " ");
      if (!seen.has(u)) { seen.add(u); head.push(u); headOrigin.push({ file, line: i + 1 }); }
    }
    const wrap = !DECLARES_CLASS.test(f.source);
    if (wrap) { body.push(WRAP_OPEN); bodyOrigin.push(null); }
    lines.forEach((l, i) => { body.push(lifted.has(i) ? "" : l); bodyOrigin.push({ file, line: i + 1 }); });
    if (wrap) { body.push("}"); bodyOrigin.push(null); }
  });
  return { source: [...head, ...body].join("\n"), origin: [...headOrigin, ...bodyOrigin], head: head.length };
}

/** Where a program line (1-based) came from; null for a line the join added or outside the program. */
export const originOf = (j: Joined, line: number): Origin | null => j.origin[line - 1] ?? null;
/** The program line (1-based) of a file's line; null when that line is not in the program as itself (a lifted `using`). */
export function programLineOf(j: Joined, file: number, line: number): number | null {
  for (let i = 0; i < j.origin.length; i++) { const o = j.origin[i]; if (o && o.file === file && o.line === line) return i + 1; }
  return null;
}

/** CE10b — how the visual run says a line of the joined program: its number in its file, and the file (csharpProject §20.1). The lifted
 *  `using` lines at the top and the lines the join added have no number of their own (`line: null`). One file: none of this. */
export function traceLinesOf(j: Joined, files: readonly CsFile[]): (line: number) => { line: number | null; file: string | null } {
  return line => {
    const o = originOf(j, line);
    const own = o && line > j.head ? o : null;   // a lifted `using` at the top: no file's line
    return { line: own ? own.line : null, file: own ? files[own.file]?.name ?? null : null };
  };
}

/** The runners' text with the program's places said as the learner's own (file, line): «Program.cs(40,9)» → «Student.cs(4,9)», and
 *  «Program.cs:line 40» → «Student.cs:line 4». One file: unchanged. A place the join added is left as it is. */
export function relabelPlaces(text: string, j: Joined, files: readonly CsFile[]): string {
  if (files.length === 1 || !text) return text;
  const at = (line: string) => originOf(j, Number(line));
  return text
    .replace(/\bProgram\.cs\((\d{1,6}),(\d{1,6})\)/g, (m, l, c) => { const o = at(l); return o ? files[o.file].name + "(" + o.line + "," + c + ")" : m; })
    .replace(/\bProgram\.cs:line (\d{1,6})\b/g, (m, l) => { const o = at(l); return o ? files[o.file].name + ":line " + o.line : m; });
}

/** Read back a stored project: valid names, no repeats, at most PROJECT_FILES_MAX, every source a string. Anything else: null. */
export function readFiles(raw: unknown): CsFile[] | null {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > PROJECT_FILES_MAX) return null;
  const out: CsFile[] = [];
  for (const f of raw) {
    if (!f || typeof f !== "object" || typeof (f as CsFile).name !== "string" || typeof (f as CsFile).source !== "string") return null;
    if (checkFileName((f as CsFile).name, out.map(o => o.name)) !== "ok") return null;
    out.push({ name: (f as CsFile).name, source: (f as CsFile).source });
  }
  return out;
}
