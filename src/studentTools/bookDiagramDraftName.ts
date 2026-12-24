// B6 (docs/enterprise-student-book-drafts-b6.md) — which draft the book tool bar's «محرّر المخططات» keeps, decided at the source (as
// B5's networkLabDraftName.ts): an exam's tool bar (no book) never holds a diagram draft name, whatever owner it is given; a student's
// book keeps the student's own draft, and none without a readable student; only the teacher's book (no owner given) keeps the
// device-wide draft, as before. No import: the tool bar carries no digest code (the owner it receives is already opaque).

/** DG1 / CE5 — the device-wide name: the TEACHER's book (and every learner's before B6). A student's book never uses it. */
export const DEVICE_DIAGRAM_DRAFT_KEY = "eb.diagramEditor.draft.v1";
/** A student's own book diagram draft: this prefix and the student's opaque owner (deviceData.ts writes the same name; a test pins it). */
export const STUDENT_DIAGRAM_DRAFT_PREFIX = "eb.diagramEditor.draft.v2:";

/** The draft name of the tool bar's diagram editor: none outside a book; in a book the student's own (`owner`: the opaque owner the
 *  student's Reader hands over), none for "" or anything that is not an opaque owner, and the device-wide name only when no owner is
 *  given (the teacher's book). */
export function toolBarDiagramDraftKey(book: boolean, owner: string | undefined): string | undefined {
  if (!book) return undefined;
  if (owner === undefined) return DEVICE_DIAGRAM_DRAFT_KEY;
  return /^[0-9a-f]{32}$/.test(owner) ? STUDENT_DIAGRAM_DRAFT_PREFIX + owner : undefined;
}
