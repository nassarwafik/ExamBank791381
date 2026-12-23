// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHash } from "node:crypto";
import { sha256Hex, copyBinding, copyOwner, mayStillBeNeeded, END_GRACE_MS, NO_END_BACKSTOP_MS } from "./deviceBinding";
import { writeJournal, readJournal, clearJournal, pruneJournals, unsentJournalCount, clearJournalsAtSignOut, JOURNAL_TTL_MS } from "./answerJournal";
import { rememberStrictExit, pendingStrictExit, clearStrictExit, pruneStrictExitMarkers } from "./strictExitMarker";
import { clearCopiesAtSignOut, unsentCopiesOfSession } from "./sharedDevice";

// B3 (docs/enterprise-shared-device-protection-b3.md) — the opaque binding, the retention by the attempt's end, the move of the copies
// written before B3, the durability answer of the marker and the sign-out scope. Synthetic ids only.
const DAY = 24 * 3600 * 1000;
const ID = { attemptNumber: 1, startedAt: "2026-01-01T10:00:00.000Z", attemptEpoch: 1 };
const entry = (studentId: string, assignmentId: string, endsInMs: number | null = null) =>
  ({ studentId, assignmentId, attempt: { attemptNumber: 1, startedAt: ID.startedAt }, generation: 0, base: {}, answers: { q1: { kind: "text", value: "ج" } }, endsInMs });
const everything = () => [localStorage, sessionStorage].flatMap(s => Array.from({ length: s.length }, (_, i) => s.key(i)! + "=" + s.getItem(s.key(i)!)));
const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("sha256Hex / the opaque binding", () => {
  it("matches SHA-256 (FIPS 180-4) on the standard vectors, several blocks and Arabic UTF-8", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    for (const t of ["a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(1000), "طالب‏ — أمر Cisco: show ip route", "x".repeat(119)]) {
      expect(sha256Hex(t)).toBe(createHash("sha256").update(t, "utf8").digest("hex"));
    }
  });
  it("one name per student and assignment; no shift between the two ids; nothing without both", () => {
    const names = [copyBinding("s1", "a1"), copyBinding("s1", "a2"), copyBinding("s2", "a1"), copyBinding("ab", "c"), copyBinding("a", "bc")];
    expect(new Set(names).size).toBe(names.length);
    expect(copyBinding("s1", "a1")).toBe(copyBinding("s1", "a1"));
    expect(copyBinding("s1", "a1")).toMatch(/^[0-9a-f]{32}$/);
    expect(copyBinding("", "a1")).toBe("");
    expect(copyBinding("s1", "")).toBe("");
    expect(copyOwner("s1")).not.toBe(copyOwner("s2"));
    expect(copyOwner("")).toBe("");
  });
  it("mayStillBeNeeded: until the attempt's end + 3 days; no known end → 30 days after the last edit (a marker: always)", () => {
    const now = 100 * DAY;
    expect(mayStillBeNeeded(now - 10 * DAY, now + 1, now)).toBe(true);
    expect(mayStillBeNeeded(now - 10 * DAY, now - END_GRACE_MS + 1, now)).toBe(true);
    expect(mayStillBeNeeded(now - 10 * DAY, now - END_GRACE_MS, now)).toBe(false);
    expect(mayStillBeNeeded(now - 1, now - 5 * DAY, now)).toBe(true);           // written after that end: counted from the write
    expect(NO_END_BACKSTOP_MS).toBe(30 * DAY);
    expect(mayStillBeNeeded(now - 30 * DAY + 3600000, 0, now)).toBe(true);             // 29 d 23 h after the last edit: kept
    expect(mayStillBeNeeded(now - 30 * DAY + 1, 0, now)).toBe(true);
    expect(mayStillBeNeeded(now - 30 * DAY, 0, now)).toBe(false);                      // 30 d: removed
    expect(mayStillBeNeeded(now - 400 * DAY, 0, now)).toBe(false);
    expect(mayStillBeNeeded(now - 400 * DAY, 0, now, Infinity)).toBe(true);            // a marker has no backstop
    // the backstop never touches a copy whose end is known: written 35 days ago, its attempt ends in 5 days → kept; and 2 days
    // after that end (37 days after the write) → still kept; 3 days after it → removed
    expect(mayStillBeNeeded(now - 35 * DAY, now + 5 * DAY, now)).toBe(true);
    expect(mayStillBeNeeded(now - 37 * DAY, now - 2 * DAY, now)).toBe(true);
    expect(mayStillBeNeeded(now - 38 * DAY, now - END_GRACE_MS, now)).toBe(false);
  });
});

describe("answer copies: the copy written before B3 (v1, ids in its name)", () => {
  it("is still read for its student, then lives under the opaque name only, with no id left on the device", () => {
    localStorage.setItem("examBankAnswerJournal:v1:s1:a1", JSON.stringify({ v: 1, ...entry("s1", "a1"), at: Date.now() - DAY }));
    expect(readJournal("s2", "a1")).toBeNull();
    expect(localStorage.getItem("examBankAnswerJournal:v1:s1:a1")).not.toBeNull();   // another student's read leaves it alone
    const j = readJournal("s1", "a1");
    expect(j!.answers).toEqual({ q1: { kind: "text", value: "ج" } });
    expect(everything().filter(x => x.includes("s1") || x.includes("a1"))).toEqual([]);
    expect(readJournal("s1", "a1")!.answers).toEqual(j!.answers);
  });
  it("a v1 record whose content names another student is never read under this student's name, and is removed", () => {
    localStorage.setItem("examBankAnswerJournal:v1:s2:a1", JSON.stringify({ v: 1, ...entry("s1", "a1"), at: Date.now() }));
    expect(readJournal("s2", "a1")).toBeNull();
    expect(localStorage.length).toBe(0);
  });
  it("keeps its own 3-day lifetime: older → not read and removed by the housekeeping", () => {
    localStorage.setItem("examBankAnswerJournal:v1:s1:a1", JSON.stringify({ v: 1, ...entry("s1", "a1"), at: Date.now() - 3 * DAY - 1 }));
    localStorage.setItem("examBankAnswerJournal:v1:s2:a1", JSON.stringify({ v: 1, ...entry("s2", "a1"), at: Date.now() - DAY }));
    pruneJournals();
    expect(localStorage.getItem("examBankAnswerJournal:v1:s1:a1")).toBeNull();
    expect(readJournal("s2", "a1")).not.toBeNull();
  });
  it("its student's sign-out removes it too; another student's still-needed one stays", () => {
    localStorage.setItem("examBankAnswerJournal:v1:s1:a1", JSON.stringify({ v: 1, ...entry("s1", "a1"), at: Date.now() }));
    localStorage.setItem("examBankAnswerJournal:v1:s2:a1", JSON.stringify({ v: 1, ...entry("s2", "a1"), at: Date.now() }));
    expect(unsentJournalCount("s1")).toBe(1);
    clearJournalsAtSignOut("s1");
    expect(localStorage.getItem("examBankAnswerJournal:v1:s1:a1")).toBeNull();
    expect(readJournal("s2", "a1")).not.toBeNull();
  });
});

describe("answer copies: the 30-day backstop for a copy with no known end (owner decision O3, 2026-12-23)", () => {
  const writtenAgo = (ms: number, sid: string, aid: string, endsInMs: number | null = null) => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - ms);
    writeJournal(entry(sid, aid, endsInMs));
    clock.mockRestore();
  };
  it("no known end: kept (read, counted, not pruned) 29 d 23 h after the last edit; removed at 30 days", () => {
    writtenAgo(30 * DAY - 3600000, "s1", "a1");
    writtenAgo(30 * DAY, "s1", "a2");
    expect(unsentJournalCount("s1")).toBe(1);
    pruneJournals();
    expect(readJournal("s1", "a1")).not.toBeNull();
    expect(readJournal("s1", "a2")).toBeNull();
    expect(Object.keys(localStorage)).toEqual(["examBankAnswerJournal:v2:" + copyBinding("s1", "a1")]);
  });
  it("a known end beyond 30 days is never cut by the backstop: written 35 days ago for an attempt ending in 5 days → kept", () => {
    writtenAgo(35 * DAY, "s1", "a1", 40 * DAY);
    pruneJournals();
    expect(readJournal("s1", "a1")).not.toBeNull();
    expect(unsentJournalCount("s1")).toBe(1);
  });
  it("a known end passed less than 3 days ago, written 32 days ago: still within its grace → kept", () => {
    writtenAgo(32 * DAY, "s1", "a1", 30 * DAY);                                        // ended 2 days ago
    pruneJournals();
    expect(readJournal("s1", "a1")).not.toBeNull();
  });
  it("each edit restarts the 30 days (the backstop counts from the last edit)", () => {
    writtenAgo(40 * DAY, "s1", "a1");
    writtenAgo(29 * DAY, "s1", "a1");                                                  // edited again 29 days ago
    pruneJournals();
    expect(readJournal("s1", "a1")).not.toBeNull();
  });
  it("a strict-exit marker with no known end has no backstop: kept 31 days after it was written", () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 31 * DAY);
    rememberStrictExit("a1", ID, "s1");
    clock.mockRestore();
    sessionStorage.clear();
    pruneStrictExitMarkers();
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
  });
});

describe("answer copies: retention and the sign-out", () => {
  it("unsentJournalCount counts only the student's copies that may still be sent", () => {
    writeJournal(entry("s1", "a1"));
    writeJournal(entry("s1", "a2", DAY));
    writeJournal(entry("s2", "a1"));
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 6 * DAY);
    writeJournal(entry("s1", "a3", DAY));                           // its attempt ended 5 days ago
    clock.mockRestore();
    expect(unsentJournalCount("s1")).toBe(2);
    expect(unsentJournalCount("s3")).toBe(0);
    expect(unsentJournalCount("")).toBe(0);
  });
  it("clearJournalsAtSignOut: own copies and those no longer needed; an unreadable entry is removed too", () => {
    writeJournal(entry("s1", "a1"));
    writeJournal(entry("s2", "a1"));
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 6 * DAY);
    writeJournal(entry("s2", "a2", DAY));
    clock.mockRestore();
    localStorage.setItem("examBankAnswerJournal:v2:garbage", "{");
    localStorage.setItem("examBankStrictExit:v2:x", "kept");
    clearJournalsAtSignOut("s1");
    expect(readJournal("s1", "a1")).toBeNull();
    expect(readJournal("s2", "a1")).not.toBeNull();
    expect(Object.keys(localStorage).sort()).toEqual(["examBankAnswerJournal:v2:" + copyBinding("s2", "a1"), "examBankStrictExit:v2:x"]);
  });
  it("a copy stored under a name that is not its own is never counted as the student's, and the housekeeping removes it", () => {
    writeJournal(entry("s1", "a1"));
    const raw = localStorage.getItem("examBankAnswerJournal:v2:" + copyBinding("s1", "a1"))!;
    localStorage.clear();
    localStorage.setItem("examBankAnswerJournal:v2:" + copyBinding("s1", "a2"), raw);
    expect(unsentJournalCount("s1")).toBe(0);
    pruneJournals();
    expect(localStorage.length).toBe(0);
  });
  it("a copy whose content claims another name (moved by hand) is never read and is removed", () => {
    writeJournal(entry("s1", "a1"));
    const raw = localStorage.getItem("examBankAnswerJournal:v2:" + copyBinding("s1", "a1"))!;
    localStorage.clear();
    localStorage.setItem("examBankAnswerJournal:v2:" + copyBinding("s2", "a1"), raw);
    expect(readJournal("s2", "a1")).toBeNull();
    expect(localStorage.length).toBe(0);
  });
});

describe("strict-exit marker (L9, L11)", () => {
  it("rememberStrictExit answers whether the durable copy is stored: yes; no without a student id; no when the storage refuses it", () => {
    expect(rememberStrictExit("a1", ID, "s1")).toBe(true);
    expect(rememberStrictExit("a1", ID)).toBe(false);
    const real = localStorage;
    vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k),
      removeItem: (k: string) => real.removeItem(k), setItem: () => { throw new DOMException("blocked", "SecurityError"); } });
    expect(rememberStrictExit("a2", ID, "s1")).toBe(false);
    expect(pendingStrictExit("a2", "s1")).toEqual(ID);                            // the per-tab copy still serves this tab
  });
  it("a storage that accepts the write but does not keep it (read back fails): not stored", () => {
    const real = localStorage;
    vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k),
      removeItem: (k: string) => real.removeItem(k), setItem: (k: string, v: string) => { if (!k.startsWith("examBankStrictExit:v")) real.setItem(k, v); } });
    expect(rememberStrictExit("a1", ID, "s1")).toBe(false);
  });
  it("full storage: the housekeeping frees what is no longer needed, then the marker is stored", () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 6 * DAY);
    writeJournal(entry("s9", "a9", DAY));                            // a copy of an attempt that ended 5 days ago
    clock.mockRestore();
    const real = localStorage;
    vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k),
      removeItem: (k: string) => real.removeItem(k),
      setItem: (k: string, v: string) => { if (Object.keys(real).some(x => x.startsWith("examBankAnswerJournal"))) throw new DOMException("full", "QuotaExceededError"); real.setItem(k, v); } });
    expect(rememberStrictExit("a1", ID, "s1")).toBe(true);
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
    expect(Object.keys(real).filter(k => k.startsWith("examBankAnswerJournal"))).toEqual([]);
  });
  it("B2's marker (ids in its name) is honoured for its student only, then moved to the opaque name by the housekeeping", () => {
    localStorage.setItem("examBankStrictExit:v1:s1:a1", JSON.stringify({ ...ID, studentId: "s1" }));
    expect(pendingStrictExit("a1", "s2")).toBeNull();
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
    pruneStrictExitMarkers();
    expect(everything().filter(x => x.includes("s1") || x.includes("a1"))).toEqual([]);
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
    clearStrictExit("a1", "s1");
    expect(localStorage.length).toBe(0);
  });
  it("a marker under this student's name whose content names another owner, or B2's naming another student, is never used", () => {
    rememberStrictExit("a1", ID, "s2");
    const theirs = JSON.parse(localStorage.getItem("examBankStrictExit:v2:" + copyBinding("s2", "a1"))!);
    localStorage.clear(); sessionStorage.clear();
    localStorage.setItem("examBankStrictExit:v2:" + copyBinding("s1", "a1"), JSON.stringify({ ...theirs, binding: copyBinding("s1", "a1") }));
    expect(pendingStrictExit("a1", "s1")).toBeNull();
    localStorage.clear();
    localStorage.setItem("examBankStrictExit:v1:s1:a1", JSON.stringify({ ...ID, studentId: "s2" }));
    expect(pendingStrictExit("a1", "s1")).toBeNull();
  });
  it("B2's per-tab copy naming its student is still read for that student only", () => {
    sessionStorage.setItem("examBankStrictExit:a1", JSON.stringify({ ...ID, studentId: "s1" }));
    expect(pendingStrictExit("a1", "s2")).toBeNull();
    clearStrictExit("a1", "s2");
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
  });
  it("prune: past its attempt's end + 3 days → removed; before → kept; no known end → kept; unreadable → removed", () => {
    const now = Date.now(), written = vi.spyOn(Date, "now").mockReturnValue(now - 5 * DAY);   // all three written 5 days ago
    rememberStrictExit("a1", ID, "s1", 5 * DAY - END_GRACE_MS - 1);
    rememberStrictExit("a2", ID, "s1", 5 * DAY - END_GRACE_MS + 60000);
    rememberStrictExit("a3", ID, "s1");
    written.mockRestore();
    localStorage.setItem("examBankStrictExit:v2:broken", "{");
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 1);
    pruneStrictExitMarkers();
    clock.mockRestore();
    sessionStorage.clear();
    expect(pendingStrictExit("a1", "s1")).toBeNull();
    expect(pendingStrictExit("a2", "s1")).toEqual(ID);
    expect(pendingStrictExit("a3", "s1")).toEqual(ID);
    expect(localStorage.getItem("examBankStrictExit:v2:broken")).toBeNull();
  });
});

describe("sharedDevice (the shell's sign-out)", () => {
  it("uses the portal's token (else the tab's session), removes the student's copies and keeps the markers", () => {
    writeJournal(entry("s1", "a1"));
    rememberStrictExit("a1", ID, "s1");
    expect(unsentCopiesOfSession(tokenFor("s1"))).toBe(1);
    sessionStorage.setItem("examBankBuilderToken", tokenFor("s1"));
    expect(unsentCopiesOfSession()).toBe(1);
    clearCopiesAtSignOut();
    expect(readJournal("s1", "a1")).toBeNull();
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
  });
  it("the sign-out also removes the markers no longer needed (their attempt's end + 3 days passed)", () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - 5 * DAY);
    rememberStrictExit("a9", ID, "s9", DAY);                                      // ended 4 days ago
    clock.mockRestore();
    sessionStorage.clear();
    clearCopiesAtSignOut(tokenFor("s1"));
    expect(pendingStrictExit("a9", "s9")).toBeNull();
    expect(localStorage.length).toBe(0);
  });
});

// ── Review Fix 1 (the independent review of the first B3 head) ─────────────────────────────────────────────────────────────────
// A storage stub over the real one: `refuse(key)` → that write throws (full); `drop(key)` → that write is accepted but not kept.
function stubStorage(opts: { refuse?: (k: string) => boolean; drop?: (k: string) => boolean }) {
  const real = localStorage;
  vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k),
    removeItem: (k: string) => real.removeItem(k), clear: () => real.clear(),
    setItem: (k: string, v: string) => { if (opts.refuse?.(k)) throw new DOMException("full", "QuotaExceededError"); if (!opts.drop?.(k)) real.setItem(k, v); } });
  return real;
}
const V1 = "examBankAnswerJournal:v1:s1:a1";
const v1Copy = (at: number) => JSON.stringify({ v: 1, ...entry("s1", "a1"), at });
const ATTEMPT = { attemptNumber: 1, startedAt: ID.startedAt };   // the attempt identity entry() writes

describe("Review Fix 1 (F1) — the copy written before B3 is never lost while it is moved", () => {
  it("full storage: the v1 copy is still returned to its student, and stays on the device (not moved, not removed)", () => {
    localStorage.setItem(V1, v1Copy(Date.now() - DAY));
    const real = stubStorage({ refuse: k => k.startsWith("examBankAnswerJournal") });
    expect(readJournal("s1", "a1")?.answers).toEqual({ q1: { kind: "text", value: "ج" } });
    expect(real.getItem(V1)).not.toBeNull();
    expect(Object.keys(real).filter(k => k.startsWith("examBankAnswerJournal:v2:"))).toEqual([]);
  });
  it("a storage that accepts the moved copy but does not keep it: the v1 copy stays (removed only after the read-back)", () => {
    localStorage.setItem(V1, v1Copy(Date.now() - DAY));
    const real = stubStorage({ drop: k => k.startsWith("examBankAnswerJournal:v2:") });
    expect(readJournal("s1", "a1")).not.toBeNull();
    expect(real.getItem(V1)).not.toBeNull();
    writeJournal(entry("s1", "a1"));                                   // a new edit, dropped the same way
    expect(real.getItem(V1)).not.toBeNull();
  });
  it("a new edit on a full storage leaves the v1 copy in place; once a write is kept, the v1 copy goes", () => {
    localStorage.setItem(V1, v1Copy(Date.now() - DAY));
    const real = stubStorage({ refuse: k => k.startsWith("examBankAnswerJournal:v2:") });
    writeJournal(entry("s1", "a1"));
    expect(real.getItem(V1)).not.toBeNull();
    vi.unstubAllGlobals();
    writeJournal(entry("s1", "a1"));
    expect(localStorage.getItem(V1)).toBeNull();
    expect(readJournal("s1", "a1")).not.toBeNull();
  });
  it("the page's adoption of the server draft (clearJournal(…, false)) keeps the v1 copy; a sent copy (the default) removes it", () => {
    localStorage.setItem(V1, v1Copy(Date.now() - DAY));
    clearJournal("s1", "a1", false);
    expect(localStorage.getItem(V1)).not.toBeNull();
    clearJournal("s1", "a1");
    expect(localStorage.getItem(V1)).toBeNull();
  });
  it("RJ7: the moved copy keeps the v1 copy's 3-day lifetime (not the 30-day backstop): read 1 day later, gone after 3 days", () => {
    const now = Date.now();
    localStorage.setItem(V1, v1Copy(now - DAY));
    expect(readJournal("s1", "a1")!.until).toBe(now - DAY);
    expect(localStorage.getItem(V1)).toBeNull();                      // moved (read back intact)
    const clock = vi.spyOn(Date, "now").mockReturnValue(now - DAY + END_GRACE_MS - 60000);
    expect(readJournal("s1", "a1")).not.toBeNull();                   // 2 d 23 h 59 min after its last edit: still kept
    clock.mockReturnValue(now - DAY + END_GRACE_MS + 60000);
    pruneJournals();
    expect(Object.keys(localStorage)).toEqual([]);                     // 3 days after its last edit: removed, as D1 did
  });
});

describe("Review Fix 1 (R11) — a copy whose strict exit is still pending is exempt from the 30-day backstop", () => {
  const writtenAgo = (ms: number, fn: () => void) => { const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() - ms); fn(); clock.mockRestore(); };
  it("no known end, 31 days after the last edit, the same attempt's exit pending: kept (read, counted, not pruned)", () => {
    writtenAgo(31 * DAY, () => { writeJournal(entry("s1", "a1")); rememberStrictExit("a1", ATTEMPT, "s1"); });
    pruneJournals();
    expect(unsentJournalCount("s1")).toBe(1);
    expect(readJournal("s1", "a1")?.answers).toEqual({ q1: { kind: "text", value: "ج" } });
  });
  it("once the exit is answered (marker cleared) the backstop applies again: removed", () => {
    writtenAgo(31 * DAY, () => { writeJournal(entry("s1", "a1")); rememberStrictExit("a1", ATTEMPT, "s1"); });
    clearStrictExit("a1", "s1");
    pruneJournals();
    expect(readJournal("s1", "a1")).toBeNull();
  });
  it("a marker of ANOTHER attempt (number, start or epoch), or one whose content names another owner, gives no exemption", () => {
    for (const other of [{ ...ATTEMPT, attemptNumber: 2 }, { ...ATTEMPT, startedAt: "2026-01-01T09:00:00.000Z" }, { ...ATTEMPT, attemptEpoch: 3 }]) {
      localStorage.clear();
      writtenAgo(31 * DAY, () => { writeJournal(entry("s1", "a1")); rememberStrictExit("a1", other, "s1"); });
      pruneJournals();
      expect(readJournal("s1", "a1")).toBeNull();
    }
    localStorage.clear();
    writtenAgo(31 * DAY, () => { writeJournal(entry("s1", "a1")); rememberStrictExit("a1", ATTEMPT, "s2"); });
    const theirs = JSON.parse(localStorage.getItem("examBankStrictExit:v2:" + copyBinding("s2", "a1"))!);
    localStorage.setItem("examBankStrictExit:v2:" + copyBinding("s1", "a1"), JSON.stringify({ ...theirs, binding: copyBinding("s1", "a1") }));
    pruneJournals();
    expect(readJournal("s1", "a1")).toBeNull();
    localStorage.clear();                                                        // the same student's marker of ANOTHER assignment, renamed
    writtenAgo(31 * DAY, () => { writeJournal(entry("s1", "a1")); rememberStrictExit("a2", ATTEMPT, "s1"); });
    localStorage.setItem("examBankStrictExit:v2:" + copyBinding("s1", "a1"), localStorage.getItem("examBankStrictExit:v2:" + copyBinding("s1", "a2"))!);
    pruneJournals();
    expect(readJournal("s1", "a1")).toBeNull();
  });
  it("a marker past its own retention (its attempt ended more than 3 days ago) gives no exemption", () => {
    writtenAgo(31 * DAY, () => writeJournal(entry("s1", "a1")));                // no known end when the answers were written
    writtenAgo(10 * DAY, () => rememberStrictExit("a1", ATTEMPT, "s1", 5 * DAY));   // the exit knew an end: 5 days ago
    pruneJournals();
    expect(readJournal("s1", "a1")).toBeNull();
  });
  it("a known end still applies with the exit pending: copy and marker both leave 3 days after it", () => {
    writtenAgo(10 * DAY, () => { writeJournal(entry("s1", "a1", DAY)); rememberStrictExit("a1", ATTEMPT, "s1", DAY); });   // ended 9 days ago
    pruneJournals();
    pruneStrictExitMarkers();
    sessionStorage.clear();
    expect(readJournal("s1", "a1")).toBeNull();
    expect(pendingStrictExit("a1", "s1")).toBeNull();
  });
  it("the student's own sign-out still removes it (owner decision O1: after the page asked)", () => {
    writtenAgo(31 * DAY, () => { writeJournal(entry("s1", "a1")); rememberStrictExit("a1", ATTEMPT, "s1"); });
    clearJournalsAtSignOut("s1");
    expect(readJournal("s1", "a1")).toBeNull();
  });
});

describe("Review Fix 1 — the marker's survivors of the review campaign", () => {
  it("RM4: full storage → the retry frees ONLY expired copies; another student's live copies (known end, no end) and live marker stay", () => {
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now - 6 * DAY);
    writeJournal(entry("s9", "a9", DAY));                                         // ended 5 days ago → expired
    vi.spyOn(Date, "now").mockReturnValue(now - DAY);
    writeJournal(entry("s2", "a1", 5 * DAY));                                     // B's copy, its attempt ends in 4 days
    writeJournal(entry("s2", "a2"));                                              // B's copy, no known end, a day old
    rememberStrictExit("a3", ATTEMPT, "s2", 5 * DAY);                             // B's pending exit, its attempt ends in 4 days
    vi.restoreAllMocks();
    sessionStorage.clear();
    const expired = "examBankAnswerJournal:v2:" + copyBinding("s9", "a9");
    const real = stubStorage({ refuse: () => localStorage.getItem(expired) !== null });   // full until something is freed
    expect(rememberStrictExit("a1", ID, "s1")).toBe(true);
    expect(real.getItem(expired)).toBeNull();
    vi.unstubAllGlobals();
    expect(readJournal("s2", "a1")).not.toBeNull();
    expect(readJournal("s2", "a2")).not.toBeNull();
    expect(pendingStrictExit("a3", "s2")).toEqual(ATTEMPT);
    expect(pendingStrictExit("a1", "s1")).toEqual(ID);
  });
  it("RM2: a write the storage drops while an OLDER marker of another attempt sits under the same name → not stored", () => {
    rememberStrictExit("a1", { ...ID, attemptNumber: 1, attemptEpoch: 1 }, "s1");
    stubStorage({ drop: k => k.startsWith("examBankStrictExit:v") });
    expect(rememberStrictExit("a1", { ...ID, attemptEpoch: 2 }, "s1")).toBe(false);          // only epoch 1 is on the device
    expect(rememberStrictExit("a1", { ...ID, attemptNumber: 2 }, "s1")).toBe(false);
    expect(rememberStrictExit("a1", ID, "s1")).toBe(true);                                   // the same attempt is really there
  });
  it("RM6: the housekeeping never moves B2's marker whose content names another student than its name: removed", () => {
    localStorage.setItem("examBankStrictExit:v1:s1:a1", JSON.stringify({ ...ID, studentId: "s2" }));
    pruneStrictExitMarkers();
    expect(localStorage.length).toBe(0);
    expect(pendingStrictExit("a1", "s1")).toBeNull();
    expect(pendingStrictExit("a1", "s2")).toBeNull();
  });
});

// B4 carries the non-blocking follow-ups of the independent re-review of B3 (RR1): its surviving mutants G6 and G10 get direct tests.
describe("B3 follow-ups (re-review RR1, carried by B4)", () => {
  it("G6: readJournal itself keeps the v1 copy's 3-day lifetime (no housekeeping first): read just before, refused and removed just after", () => {
    const now = Date.now();
    localStorage.setItem(V1, v1Copy(now - JOURNAL_TTL_MS + 60000));            // 2 d 23 h 59 min ago
    expect(readJournal("s1", "a1")?.answers).toEqual({ q1: { kind: "text", value: "ج" } });
    localStorage.clear();
    localStorage.setItem(V1, v1Copy(now - JOURNAL_TTL_MS - 1));                // 3 days + 1 ms ago
    expect(readJournal("s1", "a1")).toBeNull();
    expect(localStorage.length).toBe(0);
  });
  it("G10: a copy whose attempt is null (the legacy draft model) and with no known end is removed at 30 days, even beside a pending strict exit", () => {
    const legacy = (at: number) => JSON.stringify({ v: 2, binding: copyBinding("s1", "a1"), owner: copyOwner("s1"), attempt: null, generation: 0, base: {},
      answers: { q1: { kind: "text", value: "ج" } }, at });
    const KEY = "examBankAnswerJournal:v2:" + copyBinding("s1", "a1");
    rememberStrictExit("a1", ID, "s1");                                        // a live marker of the same binding and owner
    localStorage.setItem(KEY, legacy(Date.now() - 30 * DAY + 3600000));       // 29 d 23 h: kept
    pruneJournals();
    expect(readJournal("s1", "a1")?.attempt).toBeNull();
    expect(unsentJournalCount("s1")).toBe(1);
    localStorage.setItem(KEY, legacy(Date.now() - 30 * DAY));                  // 30 d: the backstop applies, no exemption
    expect(unsentJournalCount("s1")).toBe(0);
    pruneJournals();
    expect(localStorage.getItem(KEY)).toBeNull();
    localStorage.setItem(KEY, legacy(Date.now() - 30 * DAY));
    expect(readJournal("s1", "a1")).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
