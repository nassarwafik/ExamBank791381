// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — which draft each CODE editor of a course book's tool bar keeps on this device,
// decided at the source (as B5's networkLabDraftName.ts and B6's bookDiagramDraftName.ts): «محرر C#» (its program and «أمثلتي»), the
// trace table's columns of its visual run («labTraceTables»), «محرّر SQL», «محرّر XML», «محرّر HTML و CSS», «محرّر Regex» and
// «محرّر زمن التشغيل».
//   • an exam's tool bar (no book): no name at all, whatever owner it is given — nothing kept, nothing read;
//   • a STUDENT's book (the Reader hands the student's opaque owner): the student's own names — the owner in each, never the id;
//   • no readable student ("" or anything that is not an opaque owner): no name — nothing kept, nothing read, never a device-wide name;
//   • a TEACHER's book (no owner given): the device-wide names, exactly as before (CE5, WL, RT1, V23).
// No import: the tool bar carries no digest code (the owner it receives is already opaque). deviceData.ts writes the same student
// names for the sign-out, and csharpDrafts.ts / webLabDrafts.ts / useTraceSpecs.ts the same device-wide names (tests pin each pair).

/** CE5 — the C# editor's device-wide draft of a book: this prefix and the course id (the TEACHER's book; every learner's before B7). */
export const DEVICE_CSHARP_DRAFT_PREFIX = "eb.csharpEditor.draft.v1:";
/** B7 — a student's own C# draft of a book: this prefix, the opaque owner, ":" and the course id (its «أمثلتي» add ":examples"). */
export const STUDENT_CSHARP_DRAFT_PREFIX = "eb.csharpEditor.draft.v2:";

export type BookCodeEditor = "sql" | "xml" | "web" | "regex" | "runtime";
/** WL / RT1 — the device-wide text drafts (the TEACHER's book; every learner's before B7). */
export const DEVICE_CODE_DRAFT_KEYS: Readonly<Record<BookCodeEditor, string>> = {
  sql: "eb.sqlEditor.draft.v1", xml: "eb.xmlEditor.draft.v1", web: "eb.webEditor.draft.v1", regex: "eb.regexEditor.draft.v1", runtime: "eb.runtimeEditor.draft.v1",
};
/** B7 — a student's own text drafts: this prefix and the opaque owner (one per student, as the book had one per device). */
export const STUDENT_CODE_DRAFT_PREFIXES: Readonly<Record<BookCodeEditor, string>> = {
  sql: "eb.sqlEditor.draft.v2:", xml: "eb.xmlEditor.draft.v2:", web: "eb.webEditor.draft.v2:", regex: "eb.regexEditor.draft.v2:", runtime: "eb.runtimeEditor.draft.v2:",
};
/** V23 — the trace table's columns kept on the device (a device preference name, devicePrefs.ts): the TEACHER's book, the offline lab. */
export const DEVICE_TRACE_STORE = "labTraceTables";
/** B7 — a student's own trace-table columns: this prefix and the opaque owner. */
export const STUDENT_TRACE_STORE_PREFIX = "labTraceTables.v2:";

const isOwner = (owner: string): boolean => /^[0-9a-f]{32}$/.test(owner);

/** The C# editor's draft name in a BOOK's tool bar (CourseToolDock): the student's own for an opaque owner, "" (none) for anything else
 *  given, the device-wide name only when no owner is given (the teacher's book). Never a name without a course. */
export function bookCSharpDraftKey(courseId: string, owner: string | undefined): string {
  if (!courseId) return "";
  if (owner === undefined) return DEVICE_CSHARP_DRAFT_PREFIX + courseId;
  return isOwner(owner) ? STUDENT_CSHARP_DRAFT_PREFIX + owner + ":" + courseId : "";
}

export type ToolBarCodeDraftKeys = Partial<Record<BookCodeEditor | "trace", string>>;
/** The tool bar's text-draft names and trace store: none outside a book; in a book the student's own, none for "" or anything that is
 *  not an opaque owner, and the device-wide names only when no owner is given (the teacher's book). */
export function toolBarCodeDraftKeys(book: boolean, owner: string | undefined): ToolBarCodeDraftKeys {
  if (!book) return {};
  if (owner === undefined) return { ...DEVICE_CODE_DRAFT_KEYS, trace: DEVICE_TRACE_STORE };
  if (!isOwner(owner)) return {};
  const own: ToolBarCodeDraftKeys = { trace: STUDENT_TRACE_STORE_PREFIX + owner };
  for (const [editor, prefix] of Object.entries(STUDENT_CODE_DRAFT_PREFIXES)) own[editor as BookCodeEditor] = prefix + owner;
  return own;
}
