// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { studentIdFromToken, writeJournal, readJournal, clearJournal, clearJournalsAtSignOut, pruneExpiredJournals } from "./answerJournal";
import { copyBinding, END_GRACE_MS } from "./deviceBinding";

// D1 — the device copy of unsent exam answers: keyed per student + assignment, validated on read, expired after a bounded time,
// removed by an explicit logout. Storage failures never throw into the exam page.
// B3 (docs/enterprise-shared-device-protection-b3.md): the key is the opaque binding (no id in clear), the expiry is counted from the
// attempt's last known end (a copy without a known end: 30 days after its last edit), and a sign-out removes the student's own copies and
// those no longer needed — the B3 cases are in deviceCopies.b3.test.ts; the cases below changed only where B3 changed the rule.

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const entry = (over: Record<string, unknown> = {}) => ({ studentId: "s1", assignmentId: "a1", attempt: { attemptNumber: 1, startedAt: "2026-01-01T00:00:00.000Z" }, generation: 0, base: {}, answers: { q1: { kind: "text", value: "x" } }, ...over });
const KEY = "examBankAnswerJournal:v2:" + copyBinding("s1", "a1");   // B3: the opaque name

beforeEach(() => { localStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("studentIdFromToken", () => {
  it("reads sub from the token payload (base64url, Arabic display fields included)", () => {
    expect(studentIdFromToken(b64url(JSON.stringify({ sub: "u-42", name: "سارة" })) + ".sig")).toBe("u-42");
  });
  it("anything unreadable, a missing / non-string sub, or a sub that could break the key → \"\" (no journal)", () => {
    for (const t of ["", "garbage", "!!!.sig", b64url("null") + ".s", b64url(JSON.stringify({ sub: 7 })) + ".s", b64url(JSON.stringify({ sub: "a:b" })) + ".s"]) {
      expect(studentIdFromToken(t)).toBe("");
    }
  });
});

describe("write / read / clear", () => {
  it("round-trips the entry for the same student + assignment only", () => {
    writeJournal(entry());
    const e = entry();                                                   // B3: the record keeps no id (its name binds it)
    expect(readJournal("s1", "a1")).toMatchObject({ attempt: e.attempt, generation: e.generation, base: e.base, answers: e.answers });
    expect(readJournal("s2", "a1")).toBeNull();
    expect(readJournal("s1", "a2")).toBeNull();
    clearJournal("s1", "a1");
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("no student id → nothing written, nothing read", () => {
    writeJournal(entry({ studentId: "" }));
    expect(localStorage.length).toBe(0);
    expect(readJournal("", "a1")).toBeNull();
  });
  it("a malformed or foreign-shaped record is never returned and is removed", () => {
    writeJournal(entry());
    const good = localStorage.getItem(KEY)!;
    const bad = [
      "{not json",
      JSON.stringify({ ...JSON.parse(good), v: 1 }),
      JSON.stringify({ ...JSON.parse(good), owner: "another-owner" }),                 // B3: the owner replaces the clear student id
      JSON.stringify({ ...JSON.parse(good), binding: copyBinding("s2", "a1") }),
      JSON.stringify({ ...JSON.parse(good), answers: [] }),
      JSON.stringify({ ...JSON.parse(good), attempt: { attemptNumber: "1" } }),
      JSON.stringify({ ...JSON.parse(good), generation: "0" })
    ];
    for (const raw of bad) {
      localStorage.setItem(KEY, raw);
      expect(readJournal("s1", "a1")).toBeNull();
    }
    expect(localStorage.getItem(KEY) === null || localStorage.getItem(KEY) === "{not json").toBe(true);
  });
  it("a legacy record (attempt null) is valid", () => {
    writeJournal(entry({ attempt: null }));
    expect(readJournal("s1", "a1")!.attempt).toBeNull();
  });
  it("an expired copy is not returned and is removed (B3: expired = its attempt's known end + the grace has passed)", () => {
    vi.useFakeTimers({ now: 1_000_000 });
    writeJournal({ ...entry(), endsInMs: 0 });                          // B3: its attempt ends now
    vi.setSystemTime(1_000_000 + END_GRACE_MS);
    expect(readJournal("s1", "a1")).toBeNull();
    expect(localStorage.getItem(KEY)).toBeNull();
  });
  it("blocked storage never throws", () => {
    const fail = () => { throw new Error("SecurityError"); };
    vi.stubGlobal("localStorage", { setItem: fail, getItem: fail, removeItem: fail, key: fail, get length() { return fail(); } });
    expect(() => writeJournal(entry())).not.toThrow();
    expect(readJournal("s1", "a1")).toBeNull();
    expect(() => clearJournalsAtSignOut("s1")).not.toThrow();
    expect(() => pruneExpiredJournals()).not.toThrow();
  });
});

describe("sign-out / pruneExpiredJournals", () => {
  it("logout removes the student's own copies and nothing else of theirs (B3: another student's copy still needed stays)", () => {
    writeJournal(entry());
    writeJournal(entry({ studentId: "s2", assignmentId: "a9" }));
    localStorage.setItem("examBankStrictExit:a1", "{}");
    localStorage.setItem("other", "1");
    clearJournalsAtSignOut("s1");
    expect(readJournal("s1", "a1")).toBeNull();
    expect(readJournal("s2", "a9")).not.toBeNull();
    expect(localStorage.getItem("examBankStrictExit:a1")).toBe("{}");
    expect(localStorage.getItem("other")).toBe("1");
  });
  it("prune removes only expired or unreadable copies", () => {
    vi.useFakeTimers({ now: 5_000_000 });
    writeJournal({ ...entry({ studentId: "old" }), endsInMs: 0 });
    vi.setSystemTime(5_000_000 + END_GRACE_MS);
    writeJournal({ ...entry({ studentId: "fresh" }), endsInMs: 0 });
    localStorage.setItem("examBankAnswerJournal:v2:broken", "{");
    localStorage.setItem("other", "1");
    pruneExpiredJournals();
    expect(Object.keys(localStorage).sort()).toEqual(["examBankAnswerJournal:v2:" + copyBinding("fresh", "a1"), "other"]);
  });
});
