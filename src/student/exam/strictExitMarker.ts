// Phase 7A strict mode — a marker of a strict exit that was requested but may not have reached the server. It stores ONLY the attempt
// identity {attemptNumber, startedAt, attemptEpoch} — never answers, never tokens — and the server re-validates it.
//
// Two copies:
// - PER TAB (sessionStorage, keyed by the assignment): the 7A marker of an exit sent while the page went away (hidden / pagehide /
//   unmount). The NEXT load of the same exam in this tab completes the SAME attempt's exit before any question is shown again.
// - DURABLE (localStorage, keyed by the student and the assignment — the key of the device answer copy, answerJournal.ts), B2 Review
//   Fix 3: written as soon as a strict exit is confirmed (or sent by the hidden-page signal), so a tab closed, a page left inside the
//   app, a sign-out or a long outage during the exit's save never lets the attempt be continued: the next open of that attempt by the
//   SAME student on this device saves the newest device copy, then sends the exit. It is never read for another student, and a
//   sign-out does not remove it (it holds no answers).
// It is removed once the exit is confirmed, or the server says that attempt is not live any more.
export type StrictExitIdentity = { attemptNumber: number; startedAt: string; attemptEpoch?: number };

const KEY = "examBankStrictExit:";
const DURABLE = "examBankStrictExit:v1:";
const durableKey = (studentId: string, assignmentId: string) => DURABLE + studentId + ":" + assignmentId;

const serialize = (identity: StrictExitIdentity, studentId: string) => JSON.stringify({
  attemptNumber: identity.attemptNumber, startedAt: identity.startedAt,
  ...(typeof identity.attemptEpoch === "number" ? { attemptEpoch: identity.attemptEpoch } : {}),
  ...(studentId ? { studentId } : {})
});
function parse(raw: string | null): (StrictExitIdentity & { studentId?: string }) | null {
  if (!raw) return null;
  const v = JSON.parse(raw) as Partial<StrictExitIdentity> & { studentId?: unknown };
  if (typeof v.attemptNumber !== "number" || typeof v.startedAt !== "string") return null;
  return { attemptNumber: v.attemptNumber, startedAt: v.startedAt, ...(typeof v.attemptEpoch === "number" ? { attemptEpoch: v.attemptEpoch } : {}),
    ...(typeof v.studentId === "string" ? { studentId: v.studentId } : {}) };
}
const identityOf = (v: StrictExitIdentity & { studentId?: string }): StrictExitIdentity =>
  ({ attemptNumber: v.attemptNumber, startedAt: v.startedAt, ...(typeof v.attemptEpoch === "number" ? { attemptEpoch: v.attemptEpoch } : {}) });

// studentId: the id the device answer copy is keyed by (studentIdFromToken). "" (unreadable) → the per-tab copy only, as before.
export function rememberStrictExit(assignmentId: string, identity: StrictExitIdentity | null, studentId = ""): void {
  if (!identity) return;
  try { sessionStorage.setItem(KEY + assignmentId, serialize(identity, studentId)); }
  catch { /* storage unavailable → the keepalive request is the only delivery */ }
  if (!studentId) return;
  try { localStorage.setItem(durableKey(studentId, assignmentId), serialize(identity, studentId)); }
  catch { /* storage unavailable → the per-tab copy only */ }
}

// The pending exit of THIS student for this assignment: the durable copy, else this tab's copy unless it is another student's.
export function pendingStrictExit(assignmentId: string, studentId = ""): StrictExitIdentity | null {
  if (studentId) {
    try { const d = parse(localStorage.getItem(durableKey(studentId, assignmentId))); if (d && d.studentId === studentId) return identityOf(d); }
    catch { /* unreadable → the per-tab copy */ }
  }
  try {
    const v = parse(sessionStorage.getItem(KEY + assignmentId));
    if (!v || (v.studentId !== undefined && v.studentId !== studentId)) return null;
    return identityOf(v);
  } catch { return null; }
}

// Removes this student's copies (another student's per-tab copy is left alone).
export function clearStrictExit(assignmentId: string, studentId = ""): void {
  if (studentId) { try { localStorage.removeItem(durableKey(studentId, assignmentId)); } catch { /* ignore */ } }
  try {
    let other = false;
    try { const v = parse(sessionStorage.getItem(KEY + assignmentId)); other = !!v && v.studentId !== undefined && v.studentId !== studentId; } catch { /* unreadable → removed */ }
    if (!other) sessionStorage.removeItem(KEY + assignmentId);
  } catch { /* ignore */ }
}

// B2 Review Fix 3 — whether the platform session of this tab is still the one the exam page was opened with. A strict exit that is
// still saving when the page is left INSIDE the app (back, the task list) goes on — but only while this holds: after a sign-out or
// another account's sign-in nothing more is sent with the old session (the durable marker keeps the exit for that student).
const SESSION_TOKEN_KEY = "examBankBuilderToken";   // the platform session token (App.tsx, qrLogin/qrApi.ts)
export function sessionStillHolds(token: string): boolean {
  try { return !!token && sessionStorage.getItem(SESSION_TOKEN_KEY) === token; } catch { return false; }
}
