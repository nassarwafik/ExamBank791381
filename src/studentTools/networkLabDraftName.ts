// B5 (docs/enterprise-student-network-lab-draft-b5.md, Review Fix 1 R2) — which network-lab draft a tool bar may use. Decided at
// the source: an exam's tool bar (no book) never holds any lab draft name, whatever name it is given, so neither its network lab
// nor its «محرّر المخططات» «من مختبر الشبكات» can reach a draft on the device.

/** N1 / CE5 — the device-wide name: the TEACHER's book (and every learner's before B5). A student's book never uses it. */
export const DEVICE_NETWORK_LAB_DRAFT_KEY = "eb.networkLab.draft.v1";

/** The draft name of the tool bar's network lab: none outside a book; in a book the student's own name, none without one (""),
 *  and the device-wide name only when no name is given (the teacher's book). */
export function toolBarNetworkLabDraftKey(book: boolean, networkLabDraftKey: string | undefined): string | undefined {
  if (!book) return undefined;
  return networkLabDraftKey === undefined ? DEVICE_NETWORK_LAB_DRAFT_KEY : networkLabDraftKey || undefined;
}
