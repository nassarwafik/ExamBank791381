import { createContext, useContext } from "react";

// CE10b (docs/enterprise-csharp-editor-review-ce.md §20.1; owner request 2026-12-09) — how the visual run SAYS a line of the program it
// recorded. One program (every book, every lab): the line's own number, as before. A C# studio program of SEVERAL FILES (CE10) is
// recorded as the files joined; the editor gives here where each of its lines came from, so the player says «السطر 16 في Student.cs»
// and lists the code file by file, with each file's own numbers — never the joined program's.

/** Where a recorded line came from: its number in its file (null: a line the join added or lifted), and that file (null: one program). */
export type TracePlace = { line: number | null; file: string | null };
export type TraceLines = (line: number) => TracePlace;

export const ONE_PROGRAM: TraceLines = line => ({ line, file: null });
export const TraceLinesContext = createContext<TraceLines>(ONE_PROGRAM);
export const useTraceLines = () => useContext(TraceLinesContext);

/** «السطر 16» / «السطر 16 في Student.cs» (a line the join added: its program number). */
export function lineWords(place: TraceLines, line: number): string {
  const p = place(line);
  return "السطر " + (p.line ?? line) + (p.file ? " في " + p.file : "");
}
/** A table cell or a list: «16» / «Student.cs:16». */
export function lineCell(place: TraceLines, line: number): string {
  const p = place(line);
  return p.file ? p.file + ":" + (p.line ?? line) : String(p.line ?? line);
}
