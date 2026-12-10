import { utf8ByteLength } from "../codingQuestion";
import { joinProject, readFiles, type CsFile } from "./csharpProject";

// CE5 (docs/enterprise-csharp-editor-review-ce.md §14; owner decision §6-2) — the C# editor's programs ON THIS DEVICE, in a COURSE BOOK
// (and the offline lab page) only — never in an exam or an assignment: the dock gives the editor a `draftKey` only in a book, as it
// does for the diagram editor and the network lab.
//   • the draft: the program and its input, saved as they are typed, restored when the editor opens again;
//   • «أمثلتي»: up to EXAMPLES_MAX named programs, to open again (a teacher's examples for the class);
//   • a .cs file to download, and one to open (read here, never uploaded).
// Everything lives in this browser's localStorage only: nothing is sent, stored by the platform, graded, or the learner's answer.
// Every read is checked (types, sizes) — anything else is ignored, never half-used; a storage failure (private mode, quota) is no
// error: the editor simply keeps working without it.

export const CSHARP_DRAFT_PREFIX = "eb.csharpEditor.draft.v1:";
export const SOURCE_MAX_BYTES = 16 * 1024;           // the editor's own limit (CSharpEditorTool)
export const STDIN_MAX_BYTES = 4 * 1024;
export const EXAMPLES_MAX = 10;
export const EXAMPLE_NAME_MAX = 40;

// CE10 (§20): a program of SEVERAL files keeps them in `files` (two or more); `source` stays the joined program (csharpProject.ts), so
// what an older reader of this key finds is still one whole program that runs. `files` is used only when it joins to exactly `source`.
export type CSharpProgram = { source: string; stdin: string; files?: CsFile[] };
export type CSharpExample = CSharpProgram & { name: string; savedAt: number };

const storage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
const fits = (p: unknown): p is CSharpProgram => !!p && typeof p === "object"
  && typeof (p as CSharpProgram).source === "string" && typeof (p as CSharpProgram).stdin === "string"
  && utf8ByteLength((p as CSharpProgram).source) <= SOURCE_MAX_BYTES && utf8ByteLength((p as CSharpProgram).stdin) <= STDIN_MAX_BYTES;
const read = (key: string): unknown => { try { const raw = storage()?.getItem(key); return raw == null ? null : JSON.parse(raw); } catch { return null; } };
const write = (key: string, value: unknown): boolean => { try { const s = storage(); if (!s) return false; s.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
const remove = (key: string) => { try { storage()?.removeItem(key); } catch { /* nothing to do */ } };

/** CE10 — the files of a stored program, when they are valid, two or more, and join to exactly its `source`; else none. */
function filesOf(p: CSharpProgram & { files?: unknown }): { files?: CsFile[] } {
  const files = readFiles(p.files);
  return files && files.length > 1 && joinProject(files).source === p.source ? { files } : {};
}
const stored = (p: CSharpProgram) => ({ source: p.source, stdin: p.stdin, ...(p.files && p.files.length > 1 ? { files: p.files.map(f => ({ name: f.name, source: f.source })) } : {}) });
/** The saved draft, or null (none, or not a valid one). */
export function readDraft(key: string): CSharpProgram | null {
  const d = read(key) as { v?: unknown } | null;
  return d && d.v === 1 && fits(d) ? { source: d.source, stdin: d.stdin, ...filesOf(d) } : null;
}
/** Saves the draft — or removes it when it is `blank` (the starter program, no input): nothing worth restoring. */
export function writeDraft(key: string, p: CSharpProgram, blank: boolean): boolean {
  if (blank) { remove(key); return true; }
  return fits(p) && write(key, { v: 1, ...stored(p) });
}
export const clearDraft = (key: string) => remove(key);

const examplesKey = (key: string) => key + ":examples";
const nameOk = (n: unknown): n is string => typeof n === "string" && n.trim().length > 0 && n.length <= EXAMPLE_NAME_MAX;
/** «أمثلتي»: the valid saved programs (at most EXAMPLES_MAX), newest first. */
export function readExamples(key: string): CSharpExample[] {
  const list = read(examplesKey(key));
  if (!Array.isArray(list)) return [];
  return list.filter((e): e is CSharpExample => fits(e) && nameOk((e as CSharpExample).name) && Number.isFinite((e as CSharpExample).savedAt))
    .slice(0, EXAMPLES_MAX).map(e => ({ name: e.name, source: e.source, stdin: e.stdin, ...filesOf(e), savedAt: e.savedAt }));
}
export const writeExamples = (key: string, list: CSharpExample[]) => write(examplesKey(key), list);

export type SaveResult = { ok: true; list: CSharpExample[]; replaced: boolean } | { ok: false; reason: "name" | "size" | "full" };
/** Saves `p` as `name` (trimmed): a program of the same name is replaced; a new name when EXAMPLES_MAX are kept is refused. */
export function saveExample(list: CSharpExample[], name: string, p: CSharpProgram, now: number): SaveResult {
  const n = name.trim();
  if (!nameOk(n)) return { ok: false, reason: "name" };
  if (!fits(p)) return { ok: false, reason: "size" };
  const replaced = list.some(e => e.name === n);
  if (!replaced && list.length >= EXAMPLES_MAX) return { ok: false, reason: "full" };
  return { ok: true, replaced, list: [{ name: n, ...stored(p), savedAt: now }, ...list.filter(e => e.name !== n)] };
}
export const deleteExample = (list: CSharpExample[], name: string) => list.filter(e => e.name !== name);

export type OpenedFile = { ok: true; text: string } | { ok: false; reason: "type" | "size" | "text" };
/** A .cs (or .txt) file chosen by the learner, read HERE as UTF-8 text: never uploaded. Refused: another kind of file, more than the
 *  editor holds, or what is not text (a NUL character). */
export async function readCsFile(file: File): Promise<OpenedFile> {
  if (!/\.(cs|txt)$/i.test(file.name)) return { ok: false, reason: "type" };
  if (file.size > SOURCE_MAX_BYTES) return { ok: false, reason: "size" };
  let text: string;
  try { text = await file.text(); } catch { return { ok: false, reason: "text" }; }
  if (text.includes("\u0000")) return { ok: false, reason: "text" };
  text = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
  return utf8ByteLength(text) > SOURCE_MAX_BYTES ? { ok: false, reason: "size" } : { ok: true, text };
}

/** The program as a file to save («تنزيل ‎.cs»): made here, on this device. */
export function downloadCs(source: string, name = "Program.cs") {
  downloadFile(new Blob([source], { type: "text/plain;charset=utf-8" }), name);
}
/** CE11 — any file made here (the project's .zip), saved on this device. */
export function downloadFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener"; a.hidden = true;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
/** A file name from an example's name (letters, digits, _ and - kept; else Program). */
export const csFileName = (name?: string) => ((name ?? "").trim().replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^_+|_+$/g, "") || "Program") + ".cs";
