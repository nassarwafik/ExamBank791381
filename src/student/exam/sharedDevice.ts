// B3 — shared-device protection at the student's own sign-out and at the start of a student's session (StudentShell). See
// docs/enterprise-shared-device-protection-b3.md §3.3. The student is identified only to find their own copies on this device (the
// opaque owner of deviceBinding.ts); the server is not asked and decides nothing here.
// B4 (docs/enterprise-student-device-data-b4.md) — the same two moments now cover the student's OTHER data on the device (deviceData.ts):
// the project diagram drafts, the «✓ حُلَّ» marks, the visited marks and the reader position leave with their student's own sign-out
// (the sign-out asks first when a project diagram draft holds a drawing, as for unsent answers), and the housekeeping moves the
// entries written before B4 out of the names that held a student id.
import { studentIdFromToken, unsentJournalCount, clearJournalsAtSignOut } from "./answerJournal";
import { pruneDeviceCopies } from "./strictExitMarker";
import { clearStudentDeviceData, tidyLegacyDeviceData, unsavedProjectDiagramCount } from "../deviceData";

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

/**
 * At the student's own sign-out: their answer copies leave with them, with every copy no longer needed; another student's copy that
 * may still be sent stays for that student. The strict-exit markers are not removed (B2: they keep an exited strict attempt from being
 * continued; they hold no answers and no id), only pruned when their attempt is over.
 */
export function clearCopiesAtSignOut(token = ""): void {
  const studentId = sessionStudentId(token);
  clearJournalsAtSignOut(studentId); pruneDeviceCopies();
  // B4 — the student's other data on the device leaves with them (own data only; another learner's is never touched).
  tidyLegacyDeviceData(); clearStudentDeviceData(studentId);
}

export const SIGN_OUT_UNSENT_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد. افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف من هذا الجهاز.";
/** B4 — a project diagram draft holds a drawing (it exists on this device only). */
export const SIGN_OUT_DIAGRAM_TEXT = "على هذا الجهاز مسودة مخطط مشروع لك. إن أردت الاحتفاظ بها فافتح «مخططات المشروع» واختر «احفظ المخطط في ملف». إذا خرجت الآن فستُحذف من هذا الجهاز.";
/** B4 — both at once. */
export const SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد، ومسودة مخطط مشروع لك. افتح الواجب واتصل بالإنترنت ليُرسل الإجابات، واحفظ المخطط في ملف إن أردت الاحتفاظ به. إذا خرجت الآن فستُحذف كلها من هذا الجهاز.";

/** The sign-out's question for the signed-in student ("" = nothing unsent of theirs: they sign out at once, as before). */
export function signOutQuestionOfSession(token = ""): string {
  const answers = unsentCopiesOfSession(token) > 0, drafts = unsavedDraftsOfSession(token) > 0;
  return answers && drafts ? SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT : answers ? SIGN_OUT_UNSENT_TEXT : drafts ? SIGN_OUT_DIAGRAM_TEXT : "";
}
