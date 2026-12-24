// D1 — a device copy of the answers the server has NOT confirmed yet. When the connection drops and the student closes the
// page (or the browser / device restarts), the next open of the SAME live attempt on this device sends them again instead of
// losing them. It is written on every edit, rebased after every confirmed save and removed as soon as nothing is unsent, so it
// only exists while answers are pending.
//
// It is never authority: the server decides whether the attempt is still writable (identity, deadline, canWrite), and a
// restored copy is merged per question against the server draft (mergeStaleDraft) and saved through the ordinary saveDraft
// path. The copy is bound to the student id read from the session token (decoded locally only to separate students on a shared
// device; the server verifies the token on every request), the assignment and the attempt.
//
// B3 (docs/enterprise-shared-device-protection-b3.md) — shared devices:
// - the copy is stored under an OPAQUE name (deviceBinding.ts: a digest of the student and the assignment) and holds neither id;
//   a copy written by an earlier version (v1, ids in its name) is still read for its own student and moved to the opaque name when
//   it is next read or written (it keeps its 3-day lifetime; the housekeeping removes it after that) — never lost at the update:
//   the earlier copy is removed only once the moved copy is read back intact, or once its answers were sent (Review Fix 1);
// - it is kept while its attempt may still accept it (its last known end + 3 days; no known end → 30 days after its last edit,
//   owner decision 2026-12-23; a copy whose attempt still has a pending strict exit on the device is kept as long as that exit's
//   marker, Review Fix 1), so a cleanup never deletes answers whose attempt is known to still accept them;
// - a sign-out removes the student's OWN copies (after the page asked, when some are unsent) and every copy no longer needed;
//   another student's copy that may still be sent is kept for that student.
//
// O4 (docs/enterprise-school-lab-mode-o4.md) — «وضع مختبر المدرسة», a per-class teacher toggle: when the assignment's class has it on
// (`perTab`), the copy is kept in this browser tab only (sessionStorage, gone with the tab) instead of on the device. It is read back
// like any write; when the tab cannot keep it, it is kept on the device as before (an unsent answer is never dropped for privacy), and
// once it is kept in one place the other place's copy of the same binding leaves. Reads, the housekeeping and the sign-out look in
// both places. Without lab mode nothing written to the device changes.
// O4 Review Fix 1 (L1) — another tab of the same student cannot read this tab's copies, so while this tab keeps some that may still be
// sent it leaves a PRESENCE MARKER on the device (`examBankLabTab:v1:<owner>:<tab>` → `{v:1, upTo}`: no answer, no id, no assignment;
// `upTo` = until when the copies may still be needed, 0 = no known limit). The sign-out of that student in any other tab then asks first.
// A marker left behind (its tab closed) can only add one question: it never deletes or blocks anything; the student's sign-out removes
// all of their markers, and the housekeeping removes a marker past its `upTo`.
import { copyBinding, copyOwner, END_GRACE_MS, mayStillBeNeeded, NO_END_BACKSTOP_MS, STRICT_EXIT_DURABLE_PREFIX } from "./deviceBinding";

export type JournalAttempt = { attemptNumber: number; startedAt: string; attemptEpoch?: number } | null;
export type AnswerJournal<A> = {
  attempt: JournalAttempt;   // modern attempt identity (null for a legacy untimed draft)
  generation: number;        // legacy binding: attemptsUsed when the answers were composed
  base: Record<string, A>;   // the server draft the answers were composed from (merge base)
  answers: Record<string, A>;
  at: number;                // device time of the write — housekeeping only (expiry), never an authority
  until: number;             // B3: the attempt's last known end on the device clock (0 = none known) — housekeeping only
};
// `endsInMs`: the time left before the attempt's last known end, on the page's server-anchored clock (null / absent = none known);
// the copy records that end on the device clock (housekeeping only).
// O4: `perTab` (lab mode of the assignment's class) — keep the copy in this tab only; absent / false = on the device, as before.
export type JournalEntry<A> = Omit<AnswerJournal<A>, "at" | "until"> & { studentId: string; assignmentId: string; endsInMs?: number | null; perTab?: boolean };

const PREFIX = "examBankAnswerJournal:v2:";
const LEGACY_PREFIX = "examBankAnswerJournal:v1:";      // D1's name: the ids in clear (read, then moved or pruned)
/** D1's lifetime of a copy written by the earlier version (it holds no end): kept exactly as before for those copies. */
export const JOURNAL_TTL_MS = 3 * 24 * 60 * 60 * 1000;

const keyOf = (binding: string) => PREFIX + binding;
const legacyKeyOf = (studentId: string, assignmentId: string) => LEGACY_PREFIX + studentId + ":" + assignmentId;
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const store = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
// O4 — this tab's storage (lab mode's copies).
const tabStore = (): Storage | null => { try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; } };
/**
 * O4 — while this tab keeps a copy that may still be sent (lab mode), closing or reloading the tab asks first (the browser's own
 * question), on every screen of the tab. Registered once per page lifetime, the first time the journal writes, reads or scans a copy in
 * this tab (the exam page; the student's pages after a sign-in or a reload, through the housekeeping); never without lab mode. A page
 * loaded straight onto a screen that does neither (the sign-in page) does not ask (design record §3.4).
 */
let tabGuarded = false;
function guardTab(): void {
  if (tabGuarded || typeof window === "undefined") return;
  tabGuarded = true;
  window.addEventListener("beforeunload", event => {
    const t = tabStore();
    let unsent = false;
    try { unsent = !!t && scan(store(), Date.now()).some(c => c.in === t && c.needed); } catch { unsent = false; }
    if (unsent) { event.preventDefault(); event.returnValue = ""; }
  });
}
// O4 Review Fix 1 (L1) — the presence markers (see the header) and this tab's own random name (sessionStorage, no meaning outside it).
const MARK_PREFIX = "examBankLabTab:v1:";
const TAB_ID_KEY = "examBankLabTabId:v1";
const markKey = (owner: string, id: string) => MARK_PREFIX + owner + ":" + id;
function randomTabId(): string {
  const b = new Uint8Array(8);
  try { crypto.getRandomValues(b); } catch { for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); }
  return Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
}
/** This tab's name ("" when it has none and `create` is false, or when it cannot be kept). */
function tabIdOf(t: Storage, create: boolean): string {
  const id = t.getItem(TAB_ID_KEY) || "";
  if (/^[0-9a-f]{16}$/.test(id) || !create) return /^[0-9a-f]{16}$/.test(id) ? id : "";
  const fresh = randomTabId();
  t.setItem(TAB_ID_KEY, fresh);
  return t.getItem(TAB_ID_KEY) === fresh ? fresh : "";
}
/** A marker that may still stand for copies to send at `now` (well formed, not past its `upTo`); anything else is not. */
function markLive(raw: string | null, now: number): boolean {
  try {
    const m = JSON.parse(raw || "null") as unknown;
    return isRecord(m) && m.v === 1 && typeof m.upTo === "number" && Number.isFinite(m.upTo) && m.upTo >= 0 && (m.upTo === 0 || now < m.upTo);
  } catch { return false; }
}
/** Keeps this tab's marker of `owner` in step with the copies this tab keeps for them (written while some may be sent, else removed). */
function markTab(owner: string, now: number): void {
  const t = tabStore(), s = store();
  if (!owner || !t || !s) return;
  try {
    const mine = scan(s, now).filter(c => c.in === t && c.owner === owner && c.needed);
    const id = tabIdOf(t, mine.length > 0);
    if (!id) return;
    if (!mine.length) { s.removeItem(markKey(owner, id)); return; }
    const upTo = mine.some(c => c.upTo === 0) ? 0 : Math.max(...mine.map(c => c.upTo));
    s.setItem(markKey(owner, id), JSON.stringify({ v: 1, upTo }));
  } catch { /* the marker cannot be kept: another tab's sign-out cannot know (as before this fix); nothing else changes */ }
}
const keysWith = (s: Storage, prefix: string): string[] => {
  const keys: string[] = [];
  for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(prefix)) keys.push(k); }
  return keys;
};

// The session token is base64url(JSON payload) + "." + signature. "" when it cannot be read — no journal is kept then.
export function studentIdFromToken(token: string): string {
  try {
    const part = String(token || "").split(".")[0];
    if (!part) return "";
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4)), c => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes)) as { sub?: unknown };
    return typeof payload.sub === "string" && payload.sub && !payload.sub.includes(":") ? payload.sub : "";
  } catch { return ""; }
}

const attemptOk = (a: unknown) => a === null || (isRecord(a) && typeof a.attemptNumber === "number" && typeof a.startedAt === "string");
const bodyOk = (j: Record<string, unknown>) => attemptOk(j.attempt) && typeof j.generation === "number" && isRecord(j.base) && isRecord(j.answers)
  && typeof j.at === "number" && Number.isFinite(j.at);
const pick = <A>(j: Record<string, unknown>, until: number): AnswerJournal<A> =>
  ({ attempt: j.attempt as JournalAttempt, generation: j.generation as number, base: j.base as Record<string, A>, answers: j.answers as Record<string, A>, at: j.at as number, until });
/** A stored v2 record, when it is well formed, bound to `binding` / `owner` and still needed at `now`; else null. */
function parseV2<A>(s: Storage | null, raw: string | null, binding: string, owner: string, now: number): AnswerJournal<A> | null {
  if (!raw) return null;
  const j = JSON.parse(raw) as unknown;
  if (!isRecord(j) || j.v !== 2 || j.binding !== binding || j.owner !== owner || !bodyOk(j)) return null;
  const until = untilOf(j);
  return mayStillBeNeeded(j.at as number, until, now, backstopOf(s, j, now)) ? pick<A>(j, until) : null;
}
const untilOf = (j: Record<string, unknown>) => typeof j.until === "number" && Number.isFinite(j.until) && j.until > 0 ? j.until : 0;
/**
 * Review Fix 1 (R11) — whether a strict exit of this copy's attempt is still pending on the device: the durable marker of the SAME
 * binding, owner and attempt identity, still within its own retention (strictExitMarker.ts). The resumed exit saves this copy before
 * it ends the attempt, so such a copy is exempt from the 30-day backstop and lives as long as the marker (its known end, when one is
 * recorded, still applies to both).
 */
function exitPendingFor(s: Storage | null, j: Record<string, unknown>, now: number): boolean {
  const a = j.attempt;
  if (!s || !isRecord(a) || typeof j.binding !== "string") return false;
  try {
    const m = JSON.parse(s.getItem(STRICT_EXIT_DURABLE_PREFIX + j.binding) || "null") as unknown;
    if (!isRecord(m) || m.binding !== j.binding || m.owner !== j.owner) return false;
    if (m.attemptNumber !== a.attemptNumber || m.startedAt !== a.startedAt || m.attemptEpoch !== a.attemptEpoch) return false;
    return mayStillBeNeeded(typeof m.at === "number" && Number.isFinite(m.at) ? m.at : now, untilOf(m), now, Infinity);
  } catch { return false; }
}
const backstopOf = (s: Storage | null, j: Record<string, unknown>, now: number) => exitPendingFor(s, j, now) ? Infinity : NO_END_BACKSTOP_MS;
/** A copy written by the earlier version (v1): its own validation and its own 3-day lifetime, unchanged. */
function parseV1<A>(raw: string | null, studentId: string, assignmentId: string, now: number): AnswerJournal<A> | null {
  if (!raw) return null;
  const j = JSON.parse(raw) as unknown;
  if (!isRecord(j) || j.v !== 1 || j.studentId !== studentId || j.assignmentId !== assignmentId || !bodyOk(j)) return null;
  return now - (j.at as number) < JOURNAL_TTL_MS ? pick<A>(j, 0) : null;
}
const serialize = <A>(binding: string, owner: string, j: AnswerJournal<A>) =>
  JSON.stringify({ v: 2, binding, owner, attempt: j.attempt, generation: j.generation, base: j.base, answers: j.answers, at: j.at, ...(j.until > 0 ? { until: j.until } : {}) });

/**
 * Stores the copy under its opaque name and, only once it reads back exactly as written, removes the earlier version's copy (v1) of
 * the same student and assignment (Review Fix 1, F1). A full or blocked storage, or one that silently drops the write, leaves the
 * earlier copy where it is: it is never removed before its answers are stored again or sent.
 */
// O4: `into` = where the copy is kept (the device, or this tab in lab mode); the earlier version's copy is on the device; `other` = the
// other place, whose copy of the same binding leaves too once this one reads back. Answers whether the copy is kept (read back).
function storeCopy(into: Storage, binding: string, value: string, legacy: string, device: Storage | null, other: Storage | null): boolean {
  try {
    into.setItem(keyOf(binding), value);
    if (into.getItem(keyOf(binding)) !== value) return false;
    device?.removeItem(legacy);
    other?.removeItem(keyOf(binding));   // O4 — a copy written before the class's lab mode changed
    return true;
  } catch { return false; /* storage full / blocked → the earlier copy stays; the server autosave is the only other copy, as before */ }
}

export function writeJournal<A>(entry: JournalEntry<A>): void {
  const binding = copyBinding(entry.studentId, entry.assignmentId), s = store();
  const tab = entry.perTab === true ? tabStore() : null;
  if (!binding || (!s && !tab)) return;
  const now = Date.now();
  const until = typeof entry.endsInMs === "number" && Number.isFinite(entry.endsInMs) ? Math.max(1, now + entry.endsInMs) : 0;
  const value = serialize(binding, copyOwner(entry.studentId), { attempt: entry.attempt, generation: entry.generation, base: entry.base, answers: entry.answers, at: now, until });
  const legacy = legacyKeyOf(entry.studentId, entry.assignmentId), owner = copyOwner(entry.studentId);
  // O4 — lab mode: this tab only; the device's copy leaves once it reads back. A tab that cannot keep it → the device, as before.
  if (tab && storeCopy(tab, binding, value, legacy, s, s)) { guardTab(); markTab(owner, now); return; }
  const hadTab = hasTabCopy(binding);
  if (s) storeCopy(s, binding, value, legacy, s, tabStore());   // the copy then lives under its opaque name only
  if (tab || hadTab) markTab(owner, now);                       // O4 Review Fix 1 — this tab's copy left: its marker follows
}
const hasTabCopy = (binding: string): boolean => { try { return tabStore()?.getItem(keyOf(binding)) != null; } catch { return false; } };

export function readJournal<A>(studentId: string, assignmentId: string): AnswerJournal<A> | null {
  const binding = copyBinding(studentId, assignmentId), s = store();
  if (!binding) return null;
  // O4 — a copy kept in this tab (lab mode) is read too; of two copies of the same binding the later write is the one restored.
  const inTab = readTabCopy<A>(binding, copyOwner(studentId), s);
  if (!s) return inTab;
  const onDevice = readDeviceCopy<A>(s, binding, studentId, assignmentId);
  return inTab && (!onDevice || inTab.at >= onDevice.at) ? inTab : onDevice;
}

/** O4 — this tab's copy of the binding, when it is well formed, bound to the owner and still needed; a malformed one is removed. */
function readTabCopy<A>(binding: string, owner: string, device: Storage | null): AnswerJournal<A> | null {
  const t = tabStore();
  if (!t) return null;
  try {
    const raw = t.getItem(keyOf(binding));
    if (raw === null) return null;
    let j: AnswerJournal<A> | null = null;
    try { j = parseV2<A>(device, raw, binding, owner, Date.now()); } catch { j = null; }
    if (!j) t.removeItem(keyOf(binding));
    else guardTab();
    markTab(owner, Date.now());   // O4 Review Fix 1 — the marker follows (written again after another tab's sign-out removed it)
    return j;
  } catch { return null; }
}

function readDeviceCopy<A>(s: Storage, binding: string, studentId: string, assignmentId: string): AnswerJournal<A> | null {
  const now = Date.now();
  try {
    const raw = s.getItem(keyOf(binding));
    if (raw !== null) {
      let j: AnswerJournal<A> | null = null;
      try { j = parseV2<A>(s, raw, binding, copyOwner(studentId), now); } catch { j = null; }
      if (j) return j;
      s.removeItem(keyOf(binding));                                   // malformed, foreign or no longer needed → removed
    }
    const legacy = legacyKeyOf(studentId, assignmentId), rawV1 = s.getItem(legacy);
    if (rawV1 === null) return null;
    let j1: AnswerJournal<A> | null = null;
    try { j1 = parseV1<A>(rawV1, studentId, assignmentId, now); } catch { j1 = null; }
    if (!j1) { s.removeItem(legacy); return null; }                     // unreadable, another student's or past its 3 days: nothing to send
    // Moved to its opaque name (same content, same age: its 3-day lifetime is kept as its end). Review Fix 1 (F1): the move is tried
    // on its own and the record read is returned whatever happens to it — a full storage no longer turns it into "no copy".
    const moved: AnswerJournal<A> = { ...j1, until: j1.at };
    storeCopy(s, binding, serialize(binding, copyOwner(studentId), moved), legacy, s, null);
    return moved;
  } catch { return null; }
}

/**
 * Removes the copy of this student and assignment. `answersSent` (the default): nothing is unsent any more (a confirmed save, a submit,
 * an ended attempt) → the earlier version's copy (v1) goes too. `false` (the page adopts the server draft; the copy was read before
 * and is restored and stored again from it): the earlier version's copy stays until its answers are stored under the opaque name
 * (read back) or sent — Review Fix 1, F1.
 */
export function clearJournal(studentId: string, assignmentId: string, answersSent = true): void {
  const binding = copyBinding(studentId, assignmentId), s = store();
  if (!binding) return;
  if (s) try { s.removeItem(keyOf(binding)); if (answersSent) s.removeItem(legacyKeyOf(studentId, assignmentId)); } catch { /* ignore */ }
  if (hasTabCopy(binding)) {   // O4 — this tab's copy (lab mode) goes too, and its marker follows (Review Fix 1)
    try { tabStore()?.removeItem(keyOf(binding)); } catch { /* ignore */ }
    markTab(copyOwner(studentId), Date.now());
  }
}

// O4: `in` = where the copy is kept (the device, or this tab in lab mode).
// Review Fix 1: `upTo` = until when it may still be needed (0 = no known limit), for this tab's presence marker.
type Scan = { key: string; owner: string; needed: boolean; legacy: boolean; in: Storage; upTo: number };
/** Every exam answer copy on this device and in this tab: who owns it (opaque) and whether it may still be needed. Unreadable → not needed. */
function scan(s: Storage | null, now: number): Scan[] {
  const out: Scan[] = [];
  // O4 — this tab's copies (lab mode) are judged like the device's (the strict-exit markers stay on the device)
  const tab = tabStore();
  for (const where of [s, tab]) if (where) for (const key of keysWith(where, PREFIX)) {
    if (where === tab) guardTab();
    let owner = "", needed = false, upTo = 0;
    try {
      const j = JSON.parse(where.getItem(key) || "null") as unknown;
      if (isRecord(j) && j.v === 2 && typeof j.owner === "string" && typeof j.binding === "string" && key === keyOf(j.binding) && bodyOk(j)) {
        const until = untilOf(j), backstop = backstopOf(s, j, now), at = j.at as number;
        owner = j.owner;
        needed = mayStillBeNeeded(at, until, now, backstop);
        upTo = until > 0 ? Math.max(at, until) + END_GRACE_MS : backstop === Infinity ? 0 : at + backstop;
      }
    } catch { /* unreadable → not needed */ }
    out.push({ key, owner, needed, legacy: false, in: where, upTo });
  }
  if (!s) return out;
  for (const key of keysWith(s, LEGACY_PREFIX)) {
    const rest = key.slice(LEGACY_PREFIX.length), sid = rest.slice(0, rest.indexOf(":"));
    let needed = false;
    try { const at = Number((JSON.parse(s.getItem(key) || "null") as { at?: unknown } | null)?.at); needed = now - at < JOURNAL_TTL_MS; }
    catch { /* unreadable → not needed */ }
    out.push({ key, owner: sid ? copyOwner(sid) : "", needed, legacy: true, in: s, upTo: 0 });
  }
  return out;
}

/**
 * Housekeeping (any student on this device): removes every copy that can no longer be sent (its attempt's last known end + 3 days
 * passed; an earlier version's copy older than 3 days) or that cannot be read. Run when an exam page opens and when a student's
 * pages open after a sign-in.
 */
export function pruneJournals(now = Date.now()): void {
  try { for (const c of scan(store(), now)) if (!c.needed) c.in.removeItem(c.key); } catch { /* ignore */ }
  pruneMarkers(now);
}
/**
 * O4 Review Fix 1 — the presence markers: one past its `upTo` or unreadable leaves (any tab's); this tab's own follow its copies. With
 * `signedOut`, every marker of that student leaves too (their own sign-out: the question was asked first, when one was live).
 */
function pruneMarkers(now: number, signedOut = ""): void {
  const s = store();
  if (!s) return;
  try {
    const t = tabStore(), here = t ? tabIdOf(t, false) : "", mine = new Set<string>();
    for (const key of keysWith(s, MARK_PREFIX)) {
      const [owner = "", id = ""] = key.slice(MARK_PREFIX.length).split(":");
      if (!markLive(s.getItem(key), now) || (signedOut && owner === signedOut)) s.removeItem(key);
      else if (here && id === here) mine.add(owner);
    }
    for (const owner of mine) markTab(owner, now);
  } catch { /* ignore */ }
}
/** @deprecated D1's name; the same housekeeping (B3: by the attempt's end, not only by age). */
export const pruneExpiredJournals = (): void => pruneJournals();

/** How many copies of THIS student on the device still hold answers that may be sent (the sign-out asks before removing them). */
export function unsentJournalCount(studentId: string, now = Date.now()): number {
  const owner = copyOwner(studentId);
  if (!owner) return 0;
  try { return scan(store(), now).filter(c => c.owner === owner && c.needed).length; } catch { return 0; }
}
/**
 * O4 Review Fix 1 (L1) — how many OTHER tabs of this device say they keep unsent answers of THIS student (their presence markers, still
 * live): this tab cannot read them, so the sign-out asks first. A marker whose tab was closed meanwhile counts too (one question more).
 */
export function unsentOtherTabCount(studentId: string, now = Date.now()): number {
  const owner = copyOwner(studentId), s = store();
  if (!owner || !s) return 0;
  try {
    const t = tabStore(), here = t ? tabIdOf(t, false) : "", prefix = MARK_PREFIX + owner + ":";
    return keysWith(s, prefix).filter(k => k.slice(prefix.length) !== here && markLive(s.getItem(k), now)).length;
  } catch { return 0; }
}
/** O4 — how many of those are kept in this tab only (lab mode): they leave with the tab, so closing it asks first (StudentPortal). */
export function unsentTabCopyCount(studentId: string, now = Date.now()): number {
  const owner = copyOwner(studentId), t = tabStore();
  if (!owner || !t) return 0;
  try { return scan(store(), now).filter(c => c.in === t && c.owner === owner && c.needed).length; } catch { return 0; }
}

/**
 * The student's own sign-out: their copies leave the device with them, and so does every copy that is no longer needed. Another
 * student's copy that may still be sent stays for that student (B3 §3.3; an owner decision, §6). An unreadable student id → only
 * the housekeeping (that session could not have written a copy: no id, no copy).
 */
export function clearJournalsAtSignOut(studentId: string, now = Date.now()): void {
  const owner = copyOwner(studentId);
  try { for (const c of scan(store(), now)) if (!c.needed || (owner && c.owner === owner)) c.in.removeItem(c.key); } catch { /* ignore */ }
  pruneMarkers(now, owner);   // O4 Review Fix 1 — the student's presence markers (every tab's) leave with them
}
