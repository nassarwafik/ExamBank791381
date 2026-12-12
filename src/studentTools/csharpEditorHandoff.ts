import { useSyncExternalStore } from "react";

/**
 * Visual lab V27a (docs/enterprise-csharp-book-trace-columns.md §1) — «افتح في محرر C#»: a book's C# example hands a COPY of its program
 * to the tool bar's C# editor, on the same page, where «تشغيل مرئي» and «جدول التتبّع» work on it. As AUTO-A7 (automataLabHandoff.ts):
 *   • the book reader's tool bar (CourseToolDock → StudentToolDock with `labHandoff`) PROVIDES the opener while its tool set holds the
 *     C# editor WITH running allowed (the decision that shows the editor's run today); an exam's tool bar never provides one;
 *   • the example offers the button only while an opener exists.
 * Nothing leaves the page: no storage, no network. The code was already on the page (the API sent it); the book does not change.
 * This module holds no editor code, so the example's chunk does not grow with it.
 *
 * CS-B1 (docs/enterprise-csharp-simulator-to-editor-csb.md; owner request 2026-12-11) — «افتح في محرر C#» under a SIMULATOR of the book
 * («تتبّع البرنامج خطوة خطوة», csharp-trace): the simulator hands the program it traces and the input it was recorded with.
 * What is handed is always a program the editor can RUN (`editorProgram`): the book prints many examples as bare statements.
 * CS-B4 (§11 there) — a simulator on a book's page hands its place too (`example`: the page and the simulator's block), so the trace-table
 * columns a teacher keeps for a class (V27b) are kept with a simulator's program as with a code block's; the SERVER decides which blocks
 * are such places (api/src/lib/learning-content.js `opensInEditor`). Outside a book's page (an exam) no place is handed.
 */
export type BookExample = { pageId: string; blockId: string };
/** `example`: the block of the book the program came from — a `code` block or a simulator (absent outside a book's page). `stdin`: the input the program reads, if any. */
export type BookProgram = { source: string; stdin?: string; example?: BookExample };
export type CSharpOpener = (program: BookProgram) => void;
/** CS-B4 — the place of an activity's block on its book page, or none outside a page (an exam's activity has no page id). */
export const placeOf = (pageId: string | undefined, blockId: string): BookExample | undefined => (pageId ? { pageId, blockId } : undefined);

// As the on-device lab and the Runner decide whether a program brings its own class (tools/csharp-lab/Lab.cs DeclaresClass,
// api/src/lib/learning-run.js wrapProgram): a program without one is compiled inside `public class Program { … }`.
const DECLARES_CLASS = /\bclass\s+[A-Za-z_]/;
// A line that starts a member or a declaration space: such code is already written at class level (a bare `static void Main()`, a
// method with its modifiers, fields) or above it — statements never start so.
const STARTS_MEMBER = /^[ \t]*(?:public|private|protected|internal|static|abstract|virtual|override|sealed|partial|namespace|using|interface|enum|struct|record)\b/m;
// «type name(» at the start of a line: a method written without modifiers (`int Sum(int[] a)`). A statement that looks so starts with
// one of the words below (`return F(n)`, `else if (…)`, `else Print(p)`).
const METHOD_HEAD = /^[ \t]*([A-Za-z_][\w.]*(?:<[^()=;]*>)?(?:\[[,\s]*\])*\??)[ \t]+[A-Za-z_]\w*[ \t]*\(/gm;
const NOT_A_TYPE: ReadonlySet<string> = new Set(["return", "new", "throw", "await", "else", "do", "case", "goto", "yield", "in", "is", "as", "out", "ref", "not", "and", "or"]);
function declaresMethod(code: string): boolean {
  for (const m of code.matchAll(METHOD_HEAD)) if (!NOT_A_TYPE.has(m[1])) return true;
  return false;
}
/** How a book program is printed: with its own class, as members of a class (a bare `Main`, methods, fields), or as bare statements. */
export function programShape(code: string): "class" | "members" | "statements" {
  return DECLARES_CLASS.test(code) ? "class" : STARTS_MEMBER.test(code) || declaresMethod(code) ? "members" : "statements";
}
export const MAIN_OPEN = "static void Main()\n{";
/**
 * The program the editor runs for a book program printed as `code`. The book's rule, as its own proofs compile every example
 * (scripts/prove-899371-practice.mjs wrapProgram): statements go inside `static void Main()` — and the lab then adds the class, as for
 * every program without one. A program with a class, or written as members, is handed exactly as printed. Pure.
 */
export function editorProgram(code: string): string {
  if (programShape(code) !== "statements") return code;
  return MAIN_OPEN + "\n" + code.split("\n").map(l => (l.trim() ? "    " + l : l)).join("\n") + "\n}";
}

let current: CSharpOpener | null = null;
const listeners = new Set<() => void>();
const notify = () => { for (const l of listeners) l(); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Provides the opener; the returned function withdraws it (only if it is still the current one). */
export function provideCSharpOpener(opener: CSharpOpener): () => void {
  current = opener;
  notify();
  return () => { if (current === opener) { current = null; notify(); } };
}

/** The opener, or null (no C# editor that runs on this page's tool bar). */
export function useCSharpOpener(): CSharpOpener | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** The key of a book example: its page and its block (stable ids of the generated content). */
export const exampleKey = (e: BookExample) => e.pageId + "/" + e.blockId;
