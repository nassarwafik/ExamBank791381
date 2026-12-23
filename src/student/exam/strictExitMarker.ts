// Phase 7A strict mode — a marker of a strict exit that was requested but may not have reached the server. It stores ONLY the attempt
// identity {attemptNumber, startedAt, attemptEpoch} — never answers, never tokens — and the server re-validates it.
//
// Two copies:
// - PER TAB (sessionStorage, keyed by the assignment): the 7A marker of an exit sent while the page went away (hidden / pagehide /
//   unmount). The NEXT load of the same exam in this tab completes the SAME attempt's exit before any question is shown again.
// - DURABLE (localStorage), B2 Review Fix 3: written as soon as a strict exit is confirmed (or sent by the hidden-page signal), so a
//   tab closed, a page left inside the app, a sign-out or a long outage during the exit's save never lets the attempt be continued:
//   the next open of that attempt by the SAME student on this device saves the newest device copy, then sends the exit. It is never
//   read for another student, and a sign-out does not remove it (it holds no answers).
// It is removed once the exit is confirmed, or the server says that attempt is not live any more.
//
// B3 (docs/enterprise-shared-device-protection-b3.md):
// - the durable copy's name and content hold no id (deviceBinding.ts: the opaque binding and owner), and the per-tab copy names its
//   student by the opaque owner too; a copy written by B2 (ids in clear) is still honoured, and moved or removed when next touched;
// - it is pruned once its attempt's last known end + 3 days is past (L11): the server has ended that attempt by then;
// - `rememberStrictExit` reports whether the durable copy is really stored (L9): when it is not, the page keeps the exit flow's
//   requests alive past a tab close and asks before the tab closes (StudentExamPage).
import { copyBinding, copyOwner, mayStillBeNeeded, STRICT_EXIT_DURABLE_PREFIX } from "./deviceBinding";
import { pruneJournals } from "./answerJournal";

export type StrictExitIdentity = { attemptNumber: number; startedAt: string; attemptEpoch?: number };

const KEY = "examBankStrictExit:";                 // per tab: KEY + assignmentId
const DURABLE = STRICT_EXIT_DURABLE_PREFIX;        // "examBankStrictExit:v2:" + opaque binding
const LEGACY_DURABLE = "examBankStrictExit:v1:";   // B2: + studentId + ":" + assignmentId (read, then moved or removed)
const durableKey = (binding: string) => DURABLE + binding;
const legacyKey = (studentId: string, assignmentId: string) => LEGACY_DURABLE + studentId + ":" + assignmentId;

type Stored = StrictExitIdentity & { owner?: string; studentId?: string; binding?: string; at?: number; until?: number };
const identityOf = (v: StrictExitIdentity): StrictExitIdentity =>
  ({ attemptNumber: v.attemptNumber, startedAt: v.startedAt, ...(typeof v.attemptEpoch === "number" ? { attemptEpoch: v.attemptEpoch } : {}) });
function parse(raw: string | null): Stored | null {
  if (!raw) return null;
  const v = JSON.parse(raw) as Partial<Stored> & Record<string, unknown>;
  if (!v || typeof v.attemptNumber !== "number" || typeof v.startedAt !== "string") return null;
  return { ...identityOf(v as StrictExitIdentity),
    ...(typeof v.owner === "string" ? { owner: v.owner } : {}), ...(typeof v.studentId === "string" ? { studentId: v.studentId } : {}),
    ...(typeof v.binding === "string" ? { binding: v.binding } : {}),
    ...(typeof v.at === "number" && Number.isFinite(v.at) ? { at: v.at } : {}),
    ...(typeof v.until === "number" && Number.isFinite(v.until) && v.until > 0 ? { until: v.until } : {}) };
}
// Whose per-tab copy this is: B3 names the opaque owner; B2 / 7A named the student id or nobody (an unreadable id).
const tabOwnerMatches = (v: Stored, studentId: string) =>
  v.owner !== undefined ? v.owner === copyOwner(studentId) : v.studentId !== undefined ? v.studentId === studentId : true;
const tabIsOthers = (v: Stored, studentId: string) => (v.owner !== undefined || v.studentId !== undefined) && !tabOwnerMatches(v, studentId);
const sameIdentity = (a: StrictExitIdentity, b: StrictExitIdentity) =>
  a.attemptNumber === b.attemptNumber && a.startedAt === b.startedAt && a.attemptEpoch === b.attemptEpoch;

/**
 * Records the confirmed exit. studentId: the id the device answer copy is keyed by (studentIdFromToken); "" (unreadable) → the
 * per-tab copy only, as before. `endsInMs`: the time left before the attempt's last known end on the page's server-anchored clock
 * (null = none known); the marker records that end on the device clock (housekeeping only). Returns whether the
 * DURABLE copy is stored (written and read back); false without a student id or when the storage refuses it even after the
 * housekeeping freed what is no longer needed.
 */
export function rememberStrictExit(assignmentId: string, identity: StrictExitIdentity | null, studentId = "", endsInMs: number | null = null): boolean {
  if (!identity) return false;
  const owner = copyOwner(studentId);
  try { sessionStorage.setItem(KEY + assignmentId, JSON.stringify({ ...identityOf(identity), ...(owner ? { owner } : {}) })); }
  catch { /* storage unavailable → the keepalive request is the only delivery */ }
  const binding = copyBinding(studentId, assignmentId);
  if (!binding) return false;
  const now = Date.now(), until = typeof endsInMs === "number" && Number.isFinite(endsInMs) ? Math.max(1, now + endsInMs) : 0;
  const value = JSON.stringify({ ...identityOf(identity), owner, binding, at: now, ...(until > 0 ? { until } : {}) });
  const write = () => {
    localStorage.setItem(durableKey(binding), value);
    const back = parse(localStorage.getItem(durableKey(binding)));
    return !!back && back.binding === binding && back.owner === owner && sameIdentity(back, identity);
  };
  try { try { localStorage.removeItem(legacyKey(studentId, assignmentId)); } catch { /* ignore */ } return write(); }
  catch {
    // Full storage: free only what can no longer be needed (copies and markers past their attempt's end), then try once more.
    try { pruneDeviceCopies(); return write(); } catch { return false; }
  }
}

// The pending exit of THIS student for this assignment: the durable copy (or B2's), else this tab's copy unless it is another student's.
export function pendingStrictExit(assignmentId: string, studentId = ""): StrictExitIdentity | null {
  const binding = copyBinding(studentId, assignmentId);
  if (binding) {
    try {
      const d = parse(localStorage.getItem(durableKey(binding)));
      if (d && d.binding === binding && d.owner === copyOwner(studentId)) return identityOf(d);
    } catch { /* unreadable → B2's copy, then the per-tab copy */ }
    try {
      const d = parse(localStorage.getItem(legacyKey(studentId, assignmentId)));
      if (d && d.studentId === studentId) return identityOf(d);
    } catch { /* unreadable → the per-tab copy */ }
  }
  try {
    const v = parse(sessionStorage.getItem(KEY + assignmentId));
    if (!v || !tabOwnerMatches(v, studentId)) return null;
    return identityOf(v);
  } catch { return null; }
}

// Removes this student's copies (another student's per-tab copy is left alone).
export function clearStrictExit(assignmentId: string, studentId = ""): void {
  const binding = copyBinding(studentId, assignmentId);
  if (binding) {
    try { localStorage.removeItem(durableKey(binding)); } catch { /* ignore */ }
    try { localStorage.removeItem(legacyKey(studentId, assignmentId)); } catch { /* ignore */ }
  }
  try {
    let other = false;
    try { const v = parse(sessionStorage.getItem(KEY + assignmentId)); other = !!v && tabIsOthers(v, studentId); } catch { /* unreadable → removed */ }
    if (!other) sessionStorage.removeItem(KEY + assignmentId);
  } catch { /* ignore */ }
}

/**
 * Housekeeping of the durable markers (L11): a marker whose attempt's last known end + 3 days is past is removed (the server ended
 * that attempt by its deadline); an unreadable one is removed; B2's markers (ids in their name) are moved to the opaque name, keeping
 * their attempt (they hold no end: kept until answered, as before). A marker without a known end stays until its exit is answered or
 * the server reports the attempt over — it is what keeps an exited strict attempt from being continued.
 */
export function pruneStrictExitMarkers(now = Date.now()): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && (k.startsWith(DURABLE) || k.startsWith(LEGACY_DURABLE))) keys.push(k); }
    for (const k of keys) {
      let v: Stored | null = null;
      try { v = parse(localStorage.getItem(k)); } catch { v = null; }
      if (k.startsWith(LEGACY_DURABLE)) {
        const rest = k.slice(LEGACY_DURABLE.length), cut = rest.indexOf(":"), sid = cut > 0 ? rest.slice(0, cut) : "", aid = cut > 0 ? rest.slice(cut + 1) : "";
        const binding = copyBinding(sid, aid);
        if (v && binding && v.studentId === sid) localStorage.setItem(durableKey(binding), JSON.stringify({ ...identityOf(v), owner: copyOwner(sid), binding, at: now }));
        localStorage.removeItem(k);
        continue;
      }
      const ok = !!v && typeof v.binding === "string" && k === durableKey(v.binding) && typeof v.owner === "string";
      if (!ok || !mayStillBeNeeded(v!.at ?? now, v!.until ?? 0, now, Infinity)) localStorage.removeItem(k);   // no backstop for a marker
    }
  } catch { /* ignore */ }
}

/** Housekeeping of every exam device copy on this device (answer copies and strict-exit markers). */
export function pruneDeviceCopies(now = Date.now()): void { pruneJournals(now); pruneStrictExitMarkers(now); }

// B2 Review Fix 3 — whether the platform session of this tab is still the one the exam page was opened with. A strict exit that is
// still saving when the page is left INSIDE the app (back, the task list) goes on — but only while this holds: after a sign-out or
// another account's sign-in nothing more is sent with the old session (the durable marker keeps the exit for that student).
const SESSION_TOKEN_KEY = "examBankBuilderToken";   // the platform session token (App.tsx, qrLogin/qrApi.ts)
export function sessionStillHolds(token: string): boolean {
  try { return !!token && sessionStorage.getItem(SESSION_TOKEN_KEY) === token; } catch { return false; }
}
