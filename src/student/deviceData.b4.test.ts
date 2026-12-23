// @vitest-environment happy-dom
// B4 (docs/enterprise-student-device-data-b4.md) — deviceData.ts and the shell's sign-out helpers (sharedDevice.ts): the opaque names,
// the housekeeping of the entries written before B4, the sign-out's own-data scope and its question. Synthetic ids only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  deviceDataOwner, projectDiagramDraftKey, solvedMarkKey, visitedKey, readerPositionKey, unsavedProjectDiagramCount, clearStudentDeviceData,
  tidyLegacyDeviceData, BOOK_DIAGRAM_DRAFT_KEY, VISITED_PREFIX,
} from "./deviceData";
import * as readerNames from "./deviceDataNames";
import { copyOwner } from "./exam/deviceBinding";
import { writeJournal } from "./exam/answerJournal";
import { loadVisitedPages, recordVisited } from "../learning/reader/visitedPages";
import { loadReaderPosition, saveReaderPosition } from "./today/readerPosition";
import {
  clearCopiesAtSignOut, pruneSharedDeviceCopies, signOutQuestionOfSession, unsavedDraftsOfSession, SIGN_OUT_DIAGRAM_TEXT, SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT,
  SIGN_OUT_UNSENT_TEXT, SIGN_OUT_MARKS_LINE,
} from "./exam/sharedDevice";

const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";
const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A), OB = deviceDataOwner(B);
const drawing = (n = 1) => JSON.stringify({ format: "tadris.diagram.draft", version: 1, current: "useCase",
  docs: n ? { useCase: { nodes: Array.from({ length: n }, (_, i) => ({ id: "n" + i })), edges: [] } } : {} });
const everything = () => Object.keys(localStorage).map(k => k + "=" + localStorage.getItem(k)).join("\n");
const AT = "2026-03-01T10:00:00.000Z";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("the opaque names", () => {
  it("one owner per learner (32 hex digits, never the id, not B3's exam owner); nothing without an id", () => {
    expect(OA).toMatch(/^[0-9a-f]{32}$/);
    expect(OA).not.toBe(OB);
    expect(deviceDataOwner(A)).toBe(OA);
    expect(deviceDataOwner("")).toBe("");
    for (const blank of [" ", "\t", "  \n"]) expect(deviceDataOwner(blank)).toBe("");   // R4: a blank id is no id
    expect(projectDiagramDraftKey(" ", "p1")).toBe("");
    expect(OA).not.toBe(copyOwner(A));
  });
  it("each name is bound to its owner and to what it belongs to, with no shift between two ids; nothing without both", () => {
    const names = [projectDiagramDraftKey(A, "p1"), projectDiagramDraftKey(A, "p2"), projectDiagramDraftKey(B, "p1"),
      solvedMarkKey(OA, "c1", "q1"), solvedMarkKey(OA, "c1", "q2"), solvedMarkKey(OB, "c1", "q1"), solvedMarkKey(OA, "c1q", "1"), solvedMarkKey(OA, "c", "1q1"), solvedMarkKey(OA, "c|1", "q"), solvedMarkKey(OA, "c", "1|q"),
      visitedKey(OA, "c1"), visitedKey(OA, "c2"), visitedKey(OB, "c1"), readerPositionKey(OA), readerPositionKey(OB)];
    expect(new Set(names).size).toBe(names.length);
    // the Reader writes the visited marks' name itself (deviceDataNames.ts, no digest code at its first load): the same name
    expect(readerNames.VISITED_PREFIX).toBe(VISITED_PREFIX);
    for (const [o, c] of [[OA, "c1"], [OB, "899371"], [OA, "c:2"], ["", "c1"], [OA, ""]]) expect(readerNames.visitedKey(o, c)).toBe(visitedKey(o, c));
    // the visited marks' name holds its course (its value lists the course's page ids in clear anyway), never a student id
    expect(visitedKey(OA, "c1")).toBe("eb.learning.visited.v2:" + OA + ":c1");
    expect(projectDiagramDraftKey(A, "p1")).toBe("eb.projectDiagram.draft.v1:" + OA + ":" + projectDiagramDraftKey(A, "p1").split(":")[2]);
    expect(solvedMarkKey(OA, "c1", "q1").startsWith("eb.learning.solved.v2:" + OA + ":")).toBe(true);
    expect(names.filter(k => !k.startsWith("eb.learning.visited.v2:")).join("|")).not.toMatch(/student-|p1|p2|c1|q1/);
    expect(names.join("|")).not.toMatch(/student-/);
    for (const k of [projectDiagramDraftKey("", "p1"), projectDiagramDraftKey(A, ""), solvedMarkKey("", "c1", "q1"), solvedMarkKey(OA, "", "q1"),
      solvedMarkKey(OA, "c1", ""), visitedKey("", "c1"), visitedKey(OA, ""), readerPositionKey("")]) expect(k).toBe("");
  });
});

describe("the sign-out: the student's own data only", () => {
  function seed() {
    for (const [sid, o] of [[A, OA], [B, OB]] as const) {
      localStorage.setItem(projectDiagramDraftKey(sid, "p1"), drawing());
      localStorage.setItem(projectDiagramDraftKey(sid, "p2"), drawing(0));
      localStorage.setItem(solvedMarkKey(o, "c1", "q1"), "1");
      recordVisited(o, "c1", "c1-m01-l00-p01");
      saveReaderPosition(sid, { courseId: "c1", pageId: "c1-m01-l00-p01" }, AT);
    }
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, drawing());               // the books' draft (CE5): never a student's
  }
  it("clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the book's draft stay", () => {
    seed();
    const before = Object.keys(localStorage).length;
    clearStudentDeviceData(A);
    expect(Object.keys(localStorage)).toHaveLength(before - 5);
    expect(localStorage.getItem(projectDiagramDraftKey(A, "p1"))).toBeNull();
    expect(localStorage.getItem(solvedMarkKey(OA, "c1", "q1"))).toBeNull();
    expect(loadVisitedPages(OA, "c1").size).toBe(0);
    expect(loadReaderPosition(A)).toBeNull();
    expect(localStorage.getItem(projectDiagramDraftKey(B, "p1"))).toBe(drawing());
    expect(localStorage.getItem(solvedMarkKey(OB, "c1", "q1"))).toBe("1");
    expect(loadVisitedPages(OB, "c1").size).toBe(1);
    expect(loadReaderPosition(B)?.pageId).toBe("c1-m01-l00-p01");
    expect(localStorage.getItem(BOOK_DIAGRAM_DRAFT_KEY)).toBe(drawing());
  });
  it("also removes A's entries still under a name from before B4; no id → nothing removed", () => {
    localStorage.setItem("examBankReaderPosition:v1:" + A, JSON.stringify({ courseId: "c1", pageId: "p", at: AT }));
    localStorage.setItem("eb.learning.visited.v1:student:" + A + ":c1", JSON.stringify(["p"]));
    localStorage.setItem("eb.learning.visited.v1:student:" + B + ":c1", JSON.stringify(["p"]));
    clearStudentDeviceData("");
    expect(Object.keys(localStorage)).toHaveLength(3);
    clearStudentDeviceData(A);
    expect(Object.keys(localStorage)).toEqual(["eb.learning.visited.v1:student:" + B + ":c1"]);
  });
  it("R2: never another student's entries under a name from before B4 — not B's position, not an id that A's id begins", () => {
    const A0 = A + "0";                                                        // "student-a0": A's id is the start of it
    for (const id of [A, B, A0]) {
      localStorage.setItem("examBankReaderPosition:v1:" + id, JSON.stringify({ courseId: "c1", pageId: "p-" + id, at: AT }));
      localStorage.setItem("eb.learning.visited.v1:student:" + id + ":c1", JSON.stringify(["p-" + id]));
    }
    clearStudentDeviceData(A);
    expect(Object.keys(localStorage).sort()).toEqual([
      "eb.learning.visited.v1:student:" + B + ":c1", "eb.learning.visited.v1:student:" + A0 + ":c1",
      "examBankReaderPosition:v1:" + B, "examBankReaderPosition:v1:" + A0].sort());
    expect(loadReaderPosition(B)?.pageId).toBe("p-" + B);
    expect(loadReaderPosition(A0)?.pageId).toBe("p-" + A0);
  });
  it("unsavedProjectDiagramCount: A's drafts that hold a drawing only (an empty or unreadable one, B's, the book's: not counted)", () => {
    seed();
    localStorage.setItem(projectDiagramDraftKey(A, "p3"), "{not json");
    localStorage.setItem(projectDiagramDraftKey(A, "p4"), drawing(3));
    // a draft whose sheets are all empty (another version may keep an empty sheet): no drawing
    localStorage.setItem(projectDiagramDraftKey(A, "p5"), JSON.stringify({ format: "tadris.diagram.draft", version: 1, current: "erd", docs: { erd: { nodes: [], edges: [] } } }));
    expect(unsavedProjectDiagramCount(A)).toBe(2);
    expect(unsavedProjectDiagramCount(B)).toBe(1);
    expect(unsavedProjectDiagramCount("student-c")).toBe(0);
    expect(unsavedProjectDiagramCount("")).toBe(0);
  });
  it("the shell's question: none; answers; a drawing; both — for the signed-in student only", () => {
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(projectDiagramDraftKey(B, "p1"), drawing());
    writeJournal({ studentId: B, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: AT }, generation: 0, base: {}, answers: { q1: "x" } });
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    writeJournal({ studentId: A, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: AT }, generation: 0, base: {}, answers: { q1: "x" } });
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT);
    localStorage.setItem(projectDiagramDraftKey(A, "p1"), drawing());
    expect(unsavedDraftsOfSession(tokenFor(A))).toBe(1);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT);
    clearCopiesAtSignOut(tokenFor(A));
    localStorage.setItem(projectDiagramDraftKey(A, "p1"), drawing());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_DIAGRAM_TEXT);
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));            // no portal token: this tab's session
    expect(signOutQuestionOfSession()).toBe(SIGN_OUT_DIAGRAM_TEXT);
  });
  it("owner decision B4-Q3: a question asked anyway says the student's «✓ حُلَّ» marks go too; marks alone never ask", () => {
    const journal = (sid: string) => writeJournal({ studentId: sid, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: AT }, generation: 0, base: {}, answers: { q1: "x" } });
    localStorage.setItem(solvedMarkKey(OA, "c1", "q1"), "1");
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");                         // marks only: no dialog, as before
    localStorage.setItem(projectDiagramDraftKey(A, "p1"), drawing());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_DIAGRAM_TEXT + " " + SIGN_OUT_MARKS_LINE);
    journal(A);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT + " " + SIGN_OUT_MARKS_LINE);
    localStorage.removeItem(projectDiagramDraftKey(A, "p1"));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT + " " + SIGN_OUT_MARKS_LINE);
    localStorage.removeItem(solvedMarkKey(OA, "c1", "q1"));
    localStorage.setItem(solvedMarkKey(OB, "c1", "q1"), "1");                     // B's marks are not A's
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT);
    expect(SIGN_OUT_MARKS_LINE).toContain("«✓ حُلَّ»");
  });
  it("clearCopiesAtSignOut (the shell's sign-out) removes the student's other data and moves the others' entries from before B4", () => {
    seed();
    localStorage.setItem("examBankReaderPosition:v1:student-c", JSON.stringify({ courseId: "c1", pageId: "pc", at: AT }));
    clearCopiesAtSignOut(tokenFor(A));
    expect(everything()).not.toMatch(/student-/);
    expect(unsavedProjectDiagramCount(A)).toBe(0);
    expect(localStorage.getItem(solvedMarkKey(OA, "c1", "q1"))).toBeNull();
    expect(loadVisitedPages(OA, "c1").size).toBe(0);
    expect(loadReaderPosition(A)).toBeNull();
    expect(unsavedProjectDiagramCount(B)).toBe(1);
    expect(loadReaderPosition("student-c")?.pageId).toBe("pc");
  });
});

describe("the housekeeping of the entries written before B4", () => {
  it("«✓ حُلَّ» marks before B4 (one per question for every learner) are removed; the marks since B4 stay", () => {
    localStorage.setItem("eb.learning.solved.v1.899371.c02-p-q3", "1");
    localStorage.setItem("eb.learning.solved.v1.899371.c02-p-q4", "1");
    localStorage.setItem(solvedMarkKey(OA, "899371", "c02-p-q3"), "1");
    pruneSharedDeviceCopies();
    expect(Object.keys(localStorage)).toEqual([solvedMarkKey(OA, "899371", "c02-p-q3")]);
  });
  it("a reader position named by a student id moves to its owner's name; an unreadable one or one naming no one is removed", () => {
    const pos = JSON.stringify({ courseId: "c1", pageId: "pa", at: AT });
    localStorage.setItem("examBankReaderPosition:v1:" + A, pos);
    localStorage.setItem("examBankReaderPosition:v1:" + B, "{not json");
    localStorage.setItem("examBankReaderPosition:v1:", pos);
    localStorage.setItem("examBankReaderPosition:v1:student-c", JSON.stringify({ courseId: "c1" }));
    tidyLegacyDeviceData();
    expect(Object.keys(localStorage)).toEqual([readerPositionKey(OA)]);
    expect(localStorage.getItem(readerPositionKey(OA))).toBe(pos);
  });
  it("a position written since B4 is the newer one: the earlier one is dropped, not moved over it", () => {
    saveReaderPosition(A, { courseId: "c1", pageId: "new" }, AT);
    localStorage.setItem("examBankReaderPosition:v1:" + A, JSON.stringify({ courseId: "c1", pageId: "old", at: AT }));
    tidyLegacyDeviceData();
    expect(loadReaderPosition(A)?.pageId).toBe("new");
    expect(everything()).not.toMatch(/student-a/);
  });
  it("visited marks named by a student id move to the owner's name and join the marks already there; another scope stays", () => {
    recordVisited(OA, "c1", "p-new");
    localStorage.setItem("eb.learning.visited.v1:student:" + A + ":c1", JSON.stringify(["p-old"]));
    localStorage.setItem("eb.learning.visited.v1:student:" + B + ":c:2", JSON.stringify(["q"]));
    localStorage.setItem("eb.learning.visited.v1:teacher:x:c1", JSON.stringify(["t"]));
    tidyLegacyDeviceData();
    expect([...loadVisitedPages(OA, "c1")].sort()).toEqual(["p-new", "p-old"]);
    expect([...loadVisitedPages(OB, "c:2")]).toEqual(["q"]);
    expect(Object.keys(localStorage).filter(k => k.includes("v1"))).toEqual(["eb.learning.visited.v1:teacher:x:c1"]);
  });
  it("full storage: nothing written before B4 is lost (it stays under its name until a move reads back)", () => {
    const pos = JSON.stringify({ courseId: "c1", pageId: "pa", at: AT }), seen = JSON.stringify(["p"]);
    localStorage.setItem("examBankReaderPosition:v1:" + A, pos);
    localStorage.setItem("eb.learning.visited.v1:student:" + A + ":c1", seen);
    const real = localStorage;
    const stub = (setItem: (k: string, v: string) => void) => vi.stubGlobal("localStorage", { get length() { return real.length; }, key: (i: number) => real.key(i),
      getItem: (k: string) => real.getItem(k), removeItem: (k: string) => real.removeItem(k), setItem });
    stub(() => { throw new DOMException("full", "QuotaExceededError"); });
    tidyLegacyDeviceData();
    expect(real.getItem("examBankReaderPosition:v1:" + A)).toBe(pos);
    expect(real.getItem("eb.learning.visited.v1:student:" + A + ":c1")).toBe(seen);
    stub(() => {});                                                          // accepts the write but does not keep it
    tidyLegacyDeviceData();
    expect(real.getItem("examBankReaderPosition:v1:" + A)).toBe(pos);
    expect(real.getItem("eb.learning.visited.v1:student:" + A + ":c1")).toBe(seen);
    // R3: an entry already under the new name is not the moved one — the earlier entry stays until its own value reads back
    real.setItem(visitedKey(OA, "c1"), JSON.stringify(["p-new"]));
    tidyLegacyDeviceData();
    expect(real.getItem("eb.learning.visited.v1:student:" + A + ":c1")).toBe(seen);
    expect(real.getItem(visitedKey(OA, "c1"))).toBe(JSON.stringify(["p-new"]));
    expect(loadReaderPosition(A)?.pageId).toBe("pa");                         // still read for its own student
    vi.unstubAllGlobals();
  });
  it("blocked storage: nothing throws", () => {
    const boom = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { get length() { return 1; }, key: boom, getItem: boom, setItem: boom, removeItem: boom });
    expect(() => { tidyLegacyDeviceData(); clearStudentDeviceData(A); }).not.toThrow();
    expect(unsavedProjectDiagramCount(A)).toBe(0);
    vi.unstubAllGlobals();
  });
});
