// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from "vitest";
import { rememberStrictExit, pendingStrictExit, clearStrictExit, sessionStillHolds } from "./strictExitMarker";
import { copyBinding, copyOwner } from "./deviceBinding";

// B2 Review Fix 3 — the strict-exit marker: a per-tab copy (Phase 7A, unchanged shape for an unreadable student id) and a durable copy
// bound to the student and the assignment (the key of the device answer copy), never read for another student.
const ID = { attemptNumber: 1, startedAt: "2026-01-01T10:00:00.000Z", attemptEpoch: 1 };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe("strictExitMarker (B2 Review Fix 3)", () => {
  it("without a student id: the per-tab copy only, in its Phase 7A shape", () => {
    rememberStrictExit("a1", ID);
    expect(JSON.parse(sessionStorage.getItem("examBankStrictExit:a1")!)).toEqual(ID);
    expect(localStorage.length).toBe(0);
    expect(pendingStrictExit("a1")).toEqual(ID);
    clearStrictExit("a1");
    expect(pendingStrictExit("a1")).toBeNull();
  });

  it("with a student id: also a durable copy for that student, which survives the tab (session storage cleared)", () => {
    rememberStrictExit("a1", ID, "s-a");
    sessionStorage.clear();
    expect(pendingStrictExit("a1", "s-a")).toEqual(ID);
    // B3 (L11): the opaque name and the opaque owner, never the student id.
    expect(JSON.parse(localStorage.getItem("examBankStrictExit:v2:" + copyBinding("s-a", "a1"))!)).toMatchObject({ ...ID, owner: copyOwner("s-a"), binding: copyBinding("s-a", "a1") });
    clearStrictExit("a1", "s-a");
    expect(pendingStrictExit("a1", "s-a")).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("another student never sees it, in the same tab or on the same device, and clearing for them leaves it alone", () => {
    rememberStrictExit("a1", ID, "s-a");
    expect(pendingStrictExit("a1", "s-b")).toBeNull();
    expect(pendingStrictExit("a1")).toBeNull();                          // an unreadable id does not read a bound copy either
    clearStrictExit("a1", "s-b");
    expect(pendingStrictExit("a1", "s-a")).toEqual(ID);
    expect(sessionStorage.getItem("examBankStrictExit:a1")).not.toBeNull();
  });

  it("an unreadable or partial entry is no marker", () => {
    localStorage.setItem("examBankStrictExit:v2:" + copyBinding("s-a", "a1"), "{");
    localStorage.setItem("examBankStrictExit:v1:s-a:a1", "{");
    sessionStorage.setItem("examBankStrictExit:a1", JSON.stringify({ startedAt: "x" }));
    expect(pendingStrictExit("a1", "s-a")).toBeNull();
  });

  it("sessionStillHolds: only while this tab's platform session is the given token", () => {
    expect(sessionStillHolds("t")).toBe(false);
    sessionStorage.setItem("examBankBuilderToken", "t");
    expect(sessionStillHolds("t")).toBe(true);
    expect(sessionStillHolds("other")).toBe(false);
    expect(sessionStillHolds("")).toBe(false);
  });
});
