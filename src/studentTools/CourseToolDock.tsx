import { useMemo } from "react";
import StudentToolDock from "./StudentToolDock";
import { bookCSharpRunner } from "./csharpToolRun";
import { bookDeviceRunner, isDesktopViewport } from "./deviceCSharpLab";
import { courseStudentTools } from "./courseTools";
import { csharpVisualAllowedInBook, validateBookStudentTools } from "./studentToolsSpec";
import { bookCSharpDraftKey } from "./bookCodeDraftNames";
import { bookColumnsKeeper } from "./bookTraceColumnsClient";
import { readBookTraceColumns } from "./traceTableSpec";

// Phase T7 — the course book's tool bar: the course's fixed set (courseTools.ts) in the exam's StudentToolDock. One lazy chunk for
// the reader, so neither the course table nor the dock adds to the reader's first load; a course without a set renders nothing.
/** Phase T11 — `bookTools`: the tools the class's teacher chose for this book (the student endpoint delivers it). Absent ⇒ the book's
 *  built-in set. A value that is not a valid book tool set shows no tools rather than a partial bar; an empty list = tools off. */
/** Phase T14 — `runHeaders`: the Reader's session auth (its «جرّب الكود» access), so the C# editor can run in the book; absent → write only. */
/** Owner decisions: in a book the C# editor runs ON THE READER'S DEVICE (deviceCSharpLab.ts) — the teacher and students alike, no Runner
 *  cost — on a DESKTOP only (2026-11-23): on a phone or tablet the editor keeps the Runner path, exactly as before. `runHeaders` (the
 *  reader's session) are used on the device only to read the book's classes from the API, which checks the reader. */
/** Visual lab V3 — `visualRun` (the TEACHER's reader only): on the device, the editor also offers «تشغيل مرئي» (the program recorded step
 *  by step and drawn as the course's trace activity draws it). Presentation: the lab runs only the reader's own program on this device. */
/** Visual lab V7 (owner decision 2026-11-23) — a STUDENT gets «تشغيل مرئي» too when the class's teacher turned it on for this book
 *  (`allowVisual` of the book's C# editor, which needs running): on the student's own device, desktop only, never in an exam. */
/** AUTO-A7 — `labHandoff`: the book's «صمّم الآلة» activities can open a copy of the learner's machine in this bar's automata lab. */
/** DG21 — `formAttachToken`: the STUDENT reader's session, so the book's diagram editor offers «أرفق بالاستمارة» (StudentToolDock). */
/** V27 (docs/enterprise-csharp-book-trace-columns.md) — `bookColumns`: the trace-table columns the class's teacher kept with the book's C#
 *  examples (the student endpoint delivers them; read strictly, anything malformed is none). In the TEACHER's reader (`visualRun`, set
 *  there only) the editor offers to keep them for a class instead — the server checks the teacher and decides. */
/** B5 — `networkLabDraftKey`: the STUDENT reader's own name for the network lab's draft ("" = none); absent = the teacher's (StudentToolDock). */
/** B6 — `bookDraftOwner`: the STUDENT reader's opaque owner for the book diagram editor's draft ("" = none); absent = the teacher's.
 *  B7 — and for the code editors' drafts: the C# draft's name here, the others in StudentToolDock (bookCodeDraftNames.ts). */
export default function CourseToolDock({ courseId, bookTools, runHeaders, visualRun = false, formAttachToken, bookColumns, networkLabDraftKey, bookDraftOwner }: { courseId: string; bookTools?: unknown; runHeaders?: Record<string, string>; visualRun?: boolean; formAttachToken?: string; bookColumns?: unknown; networkLabDraftKey?: string; bookDraftOwner?: string }) {
  const chosen = bookTools === undefined ? undefined : validateBookStudentTools(bookTools);
  const tools = chosen === undefined ? courseStudentTools(courseId) : chosen.ok && chosen.value.tools.length ? chosen.value : undefined;
  const visual = visualRun || csharpVisualAllowedInBook(tools);
  const runner = useMemo(() => (runHeaders ? (isDesktopViewport() ? bookDeviceRunner(courseId, runHeaders, { visual }) : bookCSharpRunner(runHeaders, courseId)) : undefined), [runHeaders, courseId, visual]);
  const keeper = useMemo(() => (visualRun && runHeaders ? bookColumnsKeeper(courseId, runHeaders) : undefined), [visualRun, runHeaders, courseId]);   // V27b
  const columns = useMemo(() => (bookColumns === undefined || visualRun ? undefined : readBookTraceColumns(bookColumns) ?? undefined), [bookColumns, visualRun]);   // V27c
  // CE5: the C# editor's draft on this device, one per book. B7: a student's own (by the opaque owner), none without a readable student,
  // the device-wide name in a teacher's book
  return tools ? <StudentToolDock studentTools={tools} csharpRunner={runner} labHandoff csharpDraftKey={bookCSharpDraftKey(courseId, bookDraftOwner)} formAttachToken={formAttachToken}
    csharpKeeper={keeper} csharpBookColumns={columns} networkLabDraftKey={networkLabDraftKey} bookDraftOwner={bookDraftOwner} /> : null;
}
