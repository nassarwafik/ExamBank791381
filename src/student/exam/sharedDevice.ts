// B3 — shared-device protection at the student's own sign-out and at the start of a student's session (StudentShell). See
// docs/enterprise-shared-device-protection-b3.md §3.3. The student is identified only to find their own copies on this device (the
// opaque owner of deviceBinding.ts); the server is not asked and decides nothing here.
// B4 (docs/enterprise-student-device-data-b4.md) — the same two moments now cover the student's OTHER data on the device (deviceData.ts):
// the project diagram drafts, the «✓ حُلَّ» marks, the visited marks and the reader position leave with their student's own sign-out
// (the sign-out asks first when a project diagram draft holds a drawing, as for unsent answers), and the housekeeping moves the
// entries written before B4 out of the names that held a student id.
// B5 (docs/enterprise-student-network-lab-draft-b5.md) — the student's network-lab draft (kept by a book's «مختبر الشبكات» under the
// student's opaque owner) leaves with their own sign-out too; when it holds a network the sign-out asks first, as for a drawing.
import { studentIdFromToken, unsentJournalCount, clearJournalsAtSignOut } from "./answerJournal";
import { pruneDeviceCopies } from "./strictExitMarker";
import {
  clearStudentDeviceData, PROJECT_DIAGRAM_DRAFT_PREFIX, PROJECT_DIAGRAMS_BUTTON, solvedMarkCount, tidyLegacyDeviceData, unsavedNetworkLab, unsavedProjectDiagramCount,
} from "../deviceData";
import { dropPendingDrafts, flushPendingDrafts } from "../../studentTools/pendingDrafts";

// The student of the signed-in session: the portal's token, else this tab's stored session (the same token).
const sessionStudentId = (token = ""): string => {
  if (token) return studentIdFromToken(token);
  try { return studentIdFromToken(sessionStorage.getItem("examBankBuilderToken") || ""); } catch { return ""; }
};

/** Housekeeping when a student's pages open (after a sign-in, a reload): every exam copy that can no longer be sent leaves the device;
 *  B4: the other data written before B4 leaves the names that held a student id. */
export function pruneSharedDeviceCopies(): void { pruneDeviceCopies(); tidyLegacyDeviceData(); }

/** How many of the signed-in student's copies still hold answers the server has not received (the sign-out asks first). */
export function unsentCopiesOfSession(token = ""): number { return unsentJournalCount(sessionStudentId(token)); }
/** B4 — how many of the signed-in student's project diagram drafts on this device hold a drawing (the sign-out asks first). */
export function unsavedDraftsOfSession(token = ""): number { return unsavedProjectDiagramCount(sessionStudentId(token)); }

/** B5 — whether the signed-in student's network-lab draft on this device holds a network (the sign-out asks first). */
export function unsavedNetworkOfSession(token = ""): boolean { return unsavedNetworkLab(sessionStudentId(token)); }

/**
 * At the student's own sign-out: their answer copies leave with them, with every copy no longer needed; another student's copy that
 * may still be sent stays for that student. The strict-exit markers are not removed (B2: they keep an exited strict attempt from being
 * continued; they hold no answers and no id), only pruned when their attempt is over.
 */
export function clearCopiesAtSignOut(token = ""): void {
  const studentId = sessionStudentId(token);
  // B4 — an open project editor's change not yet written is dropped, never written after this clean-up (pendingDrafts.ts)
  dropPendingDrafts(PROJECT_DIAGRAM_DRAFT_PREFIX);
  clearJournalsAtSignOut(studentId); pruneDeviceCopies();
  // B4 — the student's other data on the device leaves with them (own data only; another learner's is never touched).
  tidyLegacyDeviceData(); clearStudentDeviceData(studentId);
}

export const SIGN_OUT_UNSENT_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد. افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف من هذا الجهاز.";
// B4 — how to keep the drawing, by the buttons' own labels: the project page's (deviceData.ts) and the editor's «المزيد» menu
// (DiagramEditorTool.tsx; a test ties each label to the button the student sees).
export const DIAGRAM_MORE_MENU = "المزيد", DIAGRAM_SAVE_FILE_BUTTON = "احفظ المخطط في ملف";
const KEEP_DIAGRAM = `اضغط «${PROJECT_DIAGRAMS_BUTTON}» في صفحة المشروع، ثم «${DIAGRAM_MORE_MENU}» ثم «${DIAGRAM_SAVE_FILE_BUTTON}»`;
/** B4 — a project diagram draft holds a drawing (it exists on this device only). */
export const SIGN_OUT_DIAGRAM_TEXT = `على هذا الجهاز مسودة مخطط مشروع لك. إن أردت الاحتفاظ بها ف${KEEP_DIAGRAM}. إذا خرجت الآن فستُحذف من هذا الجهاز.`;
/** B4 — both at once. */
export const SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد، ومسودة مخطط مشروع لك. افتح الواجب واتصل بالإنترنت ليُرسل الإجابات."
  + ` وإن أردت الاحتفاظ بالمخطط ف${KEEP_DIAGRAM}. إذا خرجت الآن فستُحذف كلها من هذا الجهاز.`;

/** B5 — how to keep the lab's network, by the labels the student sees: the book's tool bar button, the tool's name in its menu, and
 *  the lab's own button (StudentToolDock.tsx, studentToolsCatalog.ts, NetworkLabTool.tsx; a test ties each to the rendered label). */
export const BOOK_TOOLS_BUTTON = "الأدوات", NETWORK_LAB_TOOL = "مختبر الشبكات", NETWORK_SAVE_FILE_BUTTON = "احفظ في ملف";
const KEEP_NETWORK = `افتح «${BOOK_TOOLS_BUTTON}» في الكتاب، ثم «${NETWORK_LAB_TOOL}»، واضغط «${NETWORK_SAVE_FILE_BUTTON}»`;
/** B5 — the student's network-lab draft holds a network (on this device only), and nothing else is asked about. */
export const SIGN_OUT_NETWORK_TEXT = `على هذا الجهاز شبكة لك في «${NETWORK_LAB_TOOL}». إن أردت الاحتفاظ بها ف${KEEP_NETWORK}. إذا خرجت الآن فستُحذف من هذا الجهاز.`;
/** B5 — the same, as one more line of a question asked anyway (unsent answers, a project drawing). */
export const SIGN_OUT_NETWORK_LINE = `وستُحذف أيضًا شبكتك في «${NETWORK_LAB_TOOL}»؛ إن أردت الاحتفاظ بها ف${KEEP_NETWORK} قبل الخروج.`;

/** B4 — owner decision of 2026-12-23 (B4-Q3): the sign-out removes the student's «✓ حُلَّ» marks on this device, their own device
 *  included (the marks exist only there). When a question is asked anyway, it says so; it never makes a question of its own. */
export const SIGN_OUT_MARKS_LINE = "وستُحذف أيضًا علامات «✓ حُلَّ» التي لك على هذا الجهاز.";

/** The sign-out's question for the signed-in student ("" = nothing unsent of theirs: they sign out at once, as before). B4 — an open
 *  project editor first writes the change it has not written yet (0.4 s after a change), so a drawing made a moment ago is asked about.
 *  (The network lab writes its draft at every change: nothing of it is pending.) */
export function signOutQuestionOfSession(token = ""): string {
  flushPendingDrafts(PROJECT_DIAGRAM_DRAFT_PREFIX);
  const answers = unsentCopiesOfSession(token) > 0, drafts = unsavedDraftsOfSession(token) > 0;
  const asked = answers && drafts ? SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT : answers ? SIGN_OUT_UNSENT_TEXT : drafts ? SIGN_OUT_DIAGRAM_TEXT : "";
  // B5 — a network in the student's lab: its own question, or one more line of the question asked anyway
  const network = unsavedNetworkOfSession(token);
  const question = asked ? (network ? asked + " " + SIGN_OUT_NETWORK_LINE : asked) : network ? SIGN_OUT_NETWORK_TEXT : "";
  return question && solvedMarkCount(sessionStudentId(token)) > 0 ? question + " " + SIGN_OUT_MARKS_LINE : question;
}
