// B3 — shared-device protection at the student's own sign-out and at the start of a student's session (StudentShell). See
// docs/enterprise-shared-device-protection-b3.md §3.3. The student is identified only to find their own copies on this device (the
// opaque owner of deviceBinding.ts); the server is not asked and decides nothing here.
import { studentIdFromToken, unsentJournalCount, clearJournalsAtSignOut } from "./answerJournal";
import { pruneDeviceCopies } from "./strictExitMarker";

// The student of the signed-in session: the portal's token, else this tab's stored session (the same token).
const sessionStudentId = (token = ""): string => {
  if (token) return studentIdFromToken(token);
  try { return studentIdFromToken(sessionStorage.getItem("examBankBuilderToken") || ""); } catch { return ""; }
};

/** Housekeeping when a student's pages open (after a sign-in, a reload): every exam copy that can no longer be sent leaves the device. */
export function pruneSharedDeviceCopies(): void { pruneDeviceCopies(); }

/** How many of the signed-in student's copies still hold answers the server has not received (the sign-out asks first). */
export function unsentCopiesOfSession(token = ""): number { return unsentJournalCount(sessionStudentId(token)); }

/**
 * At the student's own sign-out: their answer copies leave with them, with every copy no longer needed; another student's copy that
 * may still be sent stays for that student. The strict-exit markers are not removed (B2: they keep an exited strict attempt from being
 * continued; they hold no answers and no id), only pruned when their attempt is over.
 */
export function clearCopiesAtSignOut(token = ""): void { clearJournalsAtSignOut(sessionStudentId(token)); pruneDeviceCopies(); }

export const SIGN_OUT_UNSENT_TEXT = "على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد. افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف من هذا الجهاز.";
