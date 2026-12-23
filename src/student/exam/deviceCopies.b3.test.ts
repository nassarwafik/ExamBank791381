// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createHash } from "node:crypto";
import { sha256Hex, copyBinding, copyOwner, mayStillBeNeeded, END_GRACE_MS, NO_END_BACKSTOP_MS } from "./deviceBinding";
import { writeJournal, readJournal, pruneJournals, unsentJournalCount, clearJournalsAtSignOut } from "./answerJournal";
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
