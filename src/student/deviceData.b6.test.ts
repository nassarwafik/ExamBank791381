// @vitest-environment happy-dom
// B6 (docs/enterprise-student-book-drafts-b6.md) — a STUDENT's book diagram draft and «ابنِ الشبكة» drafts: their opaque names, which
// draft each context keeps (decided at the source), the sign-out's own-data scope, its question and its flush / drop of an unwritten
// book drawing, and the device-wide drafts (the teacher's book; every learner's before B6), which no student's step reads, moves or
// removes. Synthetic ids only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  deviceDataOwner, bookDiagramDraftKey, networkBuildDraftKeyOf, unsavedBookDiagram, unsavedNetworkBuildCount, clearStudentDeviceData, tidyLegacyDeviceData,
  isDeviceDataOwner, networkLabDraftKey, projectDiagramDraftKey, solvedMarkKey, BOOK_DIAGRAM_DRAFT_KEY, STUDENT_BOOK_DIAGRAM_DRAFT_PREFIX, NETWORK_BUILD_DRAFT_PREFIX,
  LEGACY_NETWORK_BUILD_DRAFT_PREFIX,
} from "./deviceData";
import { copyOwner } from "./exam/deviceBinding";
import { writeJournal } from "./exam/answerJournal";
import { toolBarDiagramDraftKey, DEVICE_DIAGRAM_DRAFT_KEY, STUDENT_DIAGRAM_DRAFT_PREFIX } from "../studentTools/bookDiagramDraftName";
import { networkBuildDraftName } from "../learning/lab/networkBuildDraftName";
import { networkBuildDraftKey } from "../learning/lab/labConfig";
import { holdPendingDraft } from "../studentTools/pendingDrafts";
import {
  clearCopiesAtSignOut, pruneSharedDeviceCopies, signOutQuestionOfSession, unsavedBookDiagramOfSession, unsavedNetworkBuildsOfSession,
  SIGN_OUT_BOOK_DIAGRAM_LINE, SIGN_OUT_BOOK_DIAGRAM_TEXT, SIGN_OUT_DIAGRAM_TEXT, SIGN_OUT_MARKS_LINE, SIGN_OUT_NETWORK_BUILD_LINE, SIGN_OUT_NETWORK_BUILD_TEXT,
  SIGN_OUT_NETWORK_LINE, SIGN_OUT_NETWORK_TEXT, SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT, SIGN_OUT_UNSENT_TEXT, BOOK_TOOLS_BUTTON, DIAGRAM_EDITOR_TOOL, DIAGRAM_MORE_MENU,
  DIAGRAM_SAVE_FILE_BUTTON, NETWORK_BUILD_EXERCISES,
} from "./exam/sharedDevice";

const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";
const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A), OB = deviceDataOwner(B);
const BLOCK = "m29-l01-p01-build-lan", BLOCK2 = "m29-l01-p02-build-vlan";
const drawing = (n = 1) => JSON.stringify({ format: "tadris.diagram.draft", version: 1, current: "useCase",
  docs: n ? { useCase: { nodes: Array.from({ length: n }, (_, i) => ({ id: "n" + i })), edges: [] } } : {} });
/** A lab network as the lab writes it (networkLab.ts serializeLab): `n` devices. */
const network = (n = 1) => JSON.stringify({ format: "tadris-network-lab", version: 1,
  config: { v: 2, devices: Array.from({ length: n }, (_, i) => ({ id: "pc" + i, kind: "pc", label: "PC" + i, x: 0.5, y: 0.5 })), links: [] }, actions: [] });
const AT = "2026-03-01T10:00:00.000Z";
const journal = (sid: string) => writeJournal({ studentId: sid, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: AT }, generation: 0, base: {}, answers: { q1: "x" } });
const everything = () => Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k)).join("\n");
const DIAGRAM_A = bookDiagramDraftKey(A), DIAGRAM_B = bookDiagramDraftKey(B);
const BUILD_A = networkBuildDraftKeyOf(OA, BLOCK), BUILD_A2 = networkBuildDraftKeyOf(OA, BLOCK2), BUILD_B = networkBuildDraftKeyOf(OB, BLOCK);
const DEVICE_BUILD = networkBuildDraftKey(BLOCK);

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("B6 — the names of a student's book drafts", () => {
  it("the book diagram draft: one per student, the opaque owner (never the id, not B3's owner), never the device-wide name; nothing without an id", () => {
    expect(DIAGRAM_A).toBe(STUDENT_BOOK_DIAGRAM_DRAFT_PREFIX + OA);
    expect(DIAGRAM_A).toMatch(/^eb\.diagramEditor\.draft\.v2:[0-9a-f]{32}$/);
    expect(DIAGRAM_A).not.toBe(DIAGRAM_B);
    expect(DIAGRAM_A).not.toContain(A);
    expect(DIAGRAM_A).not.toContain(copyOwner(A));
    expect(DIAGRAM_A).not.toBe(BOOK_DIAGRAM_DRAFT_KEY);
    for (const none of ["", " ", "\t\n"]) expect(bookDiagramDraftKey(none)).toBe("");
    // not another draft's name: the lab's, the project's
    expect(DIAGRAM_A).not.toBe(networkLabDraftKey(A));
    expect(DIAGRAM_A.startsWith("eb.projectDiagram.")).toBe(false);
  });
  it("the tool bar writes the same names as the sign-out reads: the prefix and the device-wide name are the same text in both modules", () => {
    expect(STUDENT_DIAGRAM_DRAFT_PREFIX).toBe(STUDENT_BOOK_DIAGRAM_DRAFT_PREFIX);
    expect(DEVICE_DIAGRAM_DRAFT_KEY).toBe(BOOK_DIAGRAM_DRAFT_KEY);
    expect(toolBarDiagramDraftKey(true, OA)).toBe(DIAGRAM_A);
    expect(toolBarDiagramDraftKey(true, OB)).toBe(DIAGRAM_B);
  });
  it("an exercise's draft: per owner and per exercise; neither the id nor the exercise in the name; nothing without both, or for anything that is not an opaque owner", () => {
    expect(BUILD_A).toMatch(new RegExp("^eb\\.networkBuild\\.v2:" + OA + ":[0-9a-f]{32}$"));
    expect(BUILD_A.startsWith(NETWORK_BUILD_DRAFT_PREFIX + OA + ":")).toBe(true);
    expect(new Set([BUILD_A, BUILD_A2, BUILD_B]).size).toBe(3);
    for (const k of [BUILD_A, BUILD_A2, BUILD_B]) { expect(k).not.toContain(A); expect(k).not.toContain(B); expect(k).not.toContain("m29"); expect(k).not.toContain("build"); }
    expect(networkBuildDraftKeyOf(OA, BLOCK)).toBe(BUILD_A);                 // stable
    for (const notOwner of ["", " ", A, "x", OA.toUpperCase(), OA + "0", OA.slice(1)]) expect(networkBuildDraftKeyOf(notOwner, BLOCK)).toBe("");
    expect(networkBuildDraftKeyOf(OA, "")).toBe("");
    expect(isDeviceDataOwner(OA)).toBe(true);
    expect(isDeviceDataOwner(A)).toBe(false);
    expect(DEVICE_BUILD).toBe(LEGACY_NETWORK_BUILD_DRAFT_PREFIX + BLOCK);
  });
});

describe("B6 — which draft each context keeps, decided at the source", () => {
  it("the tool bar's diagram editor: outside a book none, whatever owner is given; in a book the student's own, none for \"\" or a non-owner, the device-wide one only with no owner (the teacher's book)", () => {
    for (const owner of [OA, "", undefined, A, DEVICE_DIAGRAM_DRAFT_KEY]) expect(toolBarDiagramDraftKey(false, owner)).toBeUndefined();
    expect(toolBarDiagramDraftKey(true, OA)).toBe(DIAGRAM_A);
    expect(toolBarDiagramDraftKey(true, undefined)).toBe(BOOK_DIAGRAM_DRAFT_KEY);
    for (const none of ["", " ", A, "x", OA.toUpperCase(), OA + ":x"]) expect(toolBarDiagramDraftKey(true, none)).toBeUndefined();
  });
  it("an «ابنِ الشبكة» exercise: the student's own, none for \"\" or a non-owner (an exam's host passes \"\"), the device-wide one only with no owner (the teacher's book)", () => {
    expect(networkBuildDraftName(BLOCK, OA)).toBe(BUILD_A);
    expect(networkBuildDraftName(BLOCK, OB)).toBe(BUILD_B);
    expect(networkBuildDraftName(BLOCK, undefined)).toBe(DEVICE_BUILD);
    for (const none of ["", " ", A, "x"]) expect(networkBuildDraftName(BLOCK, none)).toBeUndefined();
  });
});

describe("B6 — what counts as unsaved work", () => {
  it("the book drawing: only A's own draft with a component — an empty or unreadable one, B's, the device-wide one, no id: no", () => {
    expect(unsavedBookDiagram(A)).toBe(false);
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, drawing());
    localStorage.setItem(DIAGRAM_B, drawing());
    expect(unsavedBookDiagram(A)).toBe(false);
    localStorage.setItem(DIAGRAM_A, drawing(0));
    expect(unsavedBookDiagram(A)).toBe(false);
    localStorage.setItem(DIAGRAM_A, "{not json");
    expect(unsavedBookDiagram(A)).toBe(false);
    localStorage.setItem(DIAGRAM_A, drawing(2));
    expect(unsavedBookDiagram(A)).toBe(true);
    expect(unsavedBookDiagram("")).toBe(false);
    expect(unsavedBookDiagramOfSession(tokenFor(A))).toBe(true);
    expect(unsavedBookDiagramOfSession(tokenFor("student-c"))).toBe(false);
  });
  it("«ابنِ الشبكة»: A's own drafts holding a device count — an empty or unreadable one, B's, the device-wide ones, no id: none", () => {
    localStorage.setItem(DEVICE_BUILD, network(2));
    localStorage.setItem(BUILD_B, network(1));
    expect(unsavedNetworkBuildCount(A)).toBe(0);
    localStorage.setItem(BUILD_A, network(0));
    localStorage.setItem(BUILD_A2, "{");
    expect(unsavedNetworkBuildCount(A)).toBe(0);
    expect(unsavedNetworkBuildsOfSession(tokenFor(A))).toBe(false);
    localStorage.setItem(BUILD_A, network(1));
    expect(unsavedNetworkBuildCount(A)).toBe(1);
    localStorage.setItem(BUILD_A2, network(3));
    expect(unsavedNetworkBuildCount(A)).toBe(2);
    expect(unsavedNetworkBuildCount("")).toBe(0);
    expect(unsavedNetworkBuildsOfSession(tokenFor(A))).toBe(true);
    expect(unsavedNetworkBuildsOfSession(tokenFor("student-c"))).toBe(false);
  });
});

describe("B6 — the sign-out removes the student's own book drafts only", () => {
  it("A's book drawing and exercise networks go; B's and the device-wide drafts stay; no id → nothing removed", () => {
    const seed = () => {
      localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, drawing(3));
      localStorage.setItem(DEVICE_BUILD, network(3));
      localStorage.setItem(DIAGRAM_A, drawing()); localStorage.setItem(DIAGRAM_B, drawing());
      localStorage.setItem(BUILD_A, network()); localStorage.setItem(BUILD_A2, network(0)); localStorage.setItem(BUILD_B, network());
    };
    seed();
    const before = everything();
    clearStudentDeviceData("");
    clearStudentDeviceData(" ");
    expect(everything()).toBe(before);
    clearStudentDeviceData(A);
    expect(localStorage.getItem(DIAGRAM_A)).toBeNull();
    expect(localStorage.getItem(BUILD_A)).toBeNull();
    expect(localStorage.getItem(BUILD_A2)).toBeNull();
    expect(localStorage.getItem(DIAGRAM_B)).toBe(drawing());
    expect(localStorage.getItem(BUILD_B)).toBe(network());
    expect(localStorage.getItem(BOOK_DIAGRAM_DRAFT_KEY)).toBe(drawing(3));
    expect(localStorage.getItem(DEVICE_BUILD)).toBe(network(3));
    expect(Object.keys(localStorage).sort()).toEqual([BOOK_DIAGRAM_DRAFT_KEY, DEVICE_BUILD, DIAGRAM_B, BUILD_B].sort());
  });
  it("clearCopiesAtSignOut (the shell's sign-out) removes A's; the housekeeping never moves or removes a device-wide draft, nor a student's", () => {
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, drawing(3));
    localStorage.setItem(DEVICE_BUILD, network(3));
    localStorage.setItem(DIAGRAM_A, drawing()); localStorage.setItem(BUILD_A, network());
    localStorage.setItem(DIAGRAM_B, drawing()); localStorage.setItem(BUILD_B, network());
    const before = everything();
    pruneSharedDeviceCopies();
    tidyLegacyDeviceData();
    expect(everything()).toBe(before);
    clearCopiesAtSignOut(tokenFor(A));
    expect(Object.keys(localStorage).sort()).toEqual([BOOK_DIAGRAM_DRAFT_KEY, DEVICE_BUILD, DIAGRAM_B, BUILD_B].sort());
    expect(localStorage.getItem(BOOK_DIAGRAM_DRAFT_KEY)).toBe(drawing(3));
    expect(localStorage.getItem(DEVICE_BUILD)).toBe(network(3));
  });
  it("blocked storage: nothing throws, nothing counts", () => {
    vi.stubGlobal("localStorage", { get length() { throw new Error("blocked"); }, getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); },
      removeItem: () => { throw new Error("blocked"); }, key: () => { throw new Error("blocked"); }, clear: () => undefined });
    expect(unsavedBookDiagram(A)).toBe(false);
    expect(unsavedNetworkBuildCount(A)).toBe(0);
    expect(() => clearStudentDeviceData(A)).not.toThrow();
    expect(() => signOutQuestionOfSession(tokenFor(A))).not.toThrow();
  });
});

describe("B6 — the sign-out asks first when a book drawing or an exercise network is the student's own", () => {
  it("each alone: its own question; nothing, empty drafts, another student's or the device-wide drafts: no question", () => {
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, drawing());
    localStorage.setItem(DEVICE_BUILD, network());
    localStorage.setItem(DIAGRAM_B, drawing()); localStorage.setItem(BUILD_B, network());
    localStorage.setItem(DIAGRAM_A, drawing(0)); localStorage.setItem(BUILD_A, network(0));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(DIAGRAM_A, drawing());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_BOOK_DIAGRAM_TEXT);
    localStorage.setItem(DIAGRAM_A, drawing(0));
    localStorage.setItem(BUILD_A, network(2));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_NETWORK_BUILD_TEXT);
  });
  it("together, and with the questions before them: one question, the first asked about in full and every later one as a line; the «✓ حُلَّ» line last", () => {
    localStorage.setItem(DIAGRAM_A, drawing()); localStorage.setItem(BUILD_A, network());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_BOOK_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_BUILD_LINE);
    localStorage.setItem(networkLabDraftKey(A), network());                  // B5: the lab's network comes first
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_NETWORK_TEXT + " " + SIGN_OUT_BOOK_DIAGRAM_LINE + " " + SIGN_OUT_NETWORK_BUILD_LINE);
    localStorage.setItem(projectDiagramDraftKey(A, "899373"), drawing());     // B4: a project drawing
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_LINE + " " + SIGN_OUT_BOOK_DIAGRAM_LINE + " " + SIGN_OUT_NETWORK_BUILD_LINE);
    journal(A);                                                             // B3: unsent answers
    localStorage.setItem(solvedMarkKey(OA, "791381", "q1"), "1");           // B4: «✓ حُلَّ»
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_LINE + " " + SIGN_OUT_BOOK_DIAGRAM_LINE + " "
      + SIGN_OUT_NETWORK_BUILD_LINE + " " + SIGN_OUT_MARKS_LINE);
    localStorage.removeItem(networkLabDraftKey(A));
    localStorage.removeItem(projectDiagramDraftKey(A, "899373"));
    localStorage.removeItem(DIAGRAM_A);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT + " " + SIGN_OUT_NETWORK_BUILD_LINE + " " + SIGN_OUT_MARKS_LINE);
  });
  it("PIN: without a book drawing or an exercise network, B4's and B5's questions are exactly as before", () => {
    localStorage.setItem(BOOK_DIAGRAM_DRAFT_KEY, drawing());
    localStorage.setItem(DEVICE_BUILD, network());
    localStorage.setItem(networkLabDraftKey(A), network());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_NETWORK_TEXT);
    journal(A);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT + " " + SIGN_OUT_NETWORK_LINE);
    localStorage.removeItem(networkLabDraftKey(A));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT);
  });
  it("the words: Arabic; the book drawing named with the labels the student sees and how to keep it; the exercises named; nothing about an id", () => {
    for (const label of [BOOK_TOOLS_BUTTON, DIAGRAM_EDITOR_TOOL, DIAGRAM_MORE_MENU, DIAGRAM_SAVE_FILE_BUTTON]) {
      expect(SIGN_OUT_BOOK_DIAGRAM_TEXT).toContain("«" + label + "»");
      expect(SIGN_OUT_BOOK_DIAGRAM_LINE).toContain("«" + label + "»");
    }
    expect(SIGN_OUT_BOOK_DIAGRAM_TEXT).toMatch(/إذا خرجت الآن فستُحذف من هذا الجهاز\.$/);
    expect(SIGN_OUT_BOOK_DIAGRAM_LINE).toMatch(/^وستُحذف أيضًا مسودتك/);
    for (const t of [SIGN_OUT_NETWORK_BUILD_TEXT, SIGN_OUT_NETWORK_BUILD_LINE]) {
      expect(t).toContain("«" + NETWORK_BUILD_EXERCISES + "»");
      expect(t).toContain("وما سُجِّل من إنجازك في نقاط القوة يبقى");
    }
    expect(SIGN_OUT_NETWORK_BUILD_TEXT).toContain("إذا خرجت الآن فسيُحذف من هذا الجهاز");
    expect(SIGN_OUT_NETWORK_BUILD_LINE).toMatch(/^وسيُحذف أيضًا/);
    for (const t of [SIGN_OUT_BOOK_DIAGRAM_TEXT, SIGN_OUT_BOOK_DIAGRAM_LINE, SIGN_OUT_NETWORK_BUILD_TEXT, SIGN_OUT_NETWORK_BUILD_LINE]) {
      expect(t).toMatch(/[\u0600-\u06FF]/);
      expect(t).not.toMatch(/[A-Za-z]/);
    }
  });
});

describe("B6 — a book drawing the editor has not written yet (0.4 s after a change)", () => {
  /** An open editor's unwritten change, as DiagramEditorTool holds it (keepOnClose). */
  const pendingFor = (key: string, value: string) => {
    const p = { write: vi.fn(() => localStorage.setItem(key, value)), drop: vi.fn() };
    const release = holdPendingDraft({ key, write: () => { p.write(); release(); }, drop: () => { p.drop(); release(); } });
    return p;
  };
  it("is written before the question, so it is asked about — only the signed-in student's own; another's and the teacher's are left pending", () => {
    const own = pendingFor(DIAGRAM_A, drawing()), other = pendingFor(DIAGRAM_B, drawing()), teacher = pendingFor(BOOK_DIAGRAM_DRAFT_KEY, drawing());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_BOOK_DIAGRAM_TEXT);
    expect(own.write).toHaveBeenCalledTimes(1);
    expect(other.write).not.toHaveBeenCalled();
    expect(teacher.write).not.toHaveBeenCalled();
    other.drop(); teacher.drop();
  });
  it("is dropped by the clean-up before A's data goes, never written after it — only A's own", () => {
    const own = pendingFor(DIAGRAM_A, drawing()), other = pendingFor(DIAGRAM_B, drawing());
    clearCopiesAtSignOut(tokenFor(A));
    expect(own.drop).toHaveBeenCalledTimes(1);
    expect(own.write).not.toHaveBeenCalled();
    expect(other.drop).not.toHaveBeenCalled();
    expect(localStorage.getItem(DIAGRAM_A)).toBeNull();
    other.drop();
  });
  it("no readable student: nothing is written or dropped — never every pending draft", () => {
    const a = pendingFor(DIAGRAM_A, drawing()), teacher = pendingFor(BOOK_DIAGRAM_DRAFT_KEY, drawing());
    expect(signOutQuestionOfSession("")).toBe("");
    clearCopiesAtSignOut("");
    expect(a.write).not.toHaveBeenCalled();
    expect(a.drop).not.toHaveBeenCalled();
    expect(teacher.write).not.toHaveBeenCalled();
    expect(teacher.drop).not.toHaveBeenCalled();
    a.drop(); teacher.drop();
  });
});

describe("B6 Review Fix 1 — the exercise digest is pinned (review mutant R03)", () => {
  it("PIN: the name of a known synthetic exercise is exactly B4's itemName scheme over the owner AND the exercise", () => {
    expect(OA).toBe("40df248db81636858ae039c7fc917584");
    // sha256("tadris-device-data|v1|network-build|" + len:owner + "|" + len:blockId), first 32 hex (computed apart from the code)
    expect(networkBuildDraftKeyOf(OA, BLOCK)).toBe("eb.networkBuild.v2:40df248db81636858ae039c7fc917584:7a6bcb7e431b4897f76371acf5cbf785");
  });
  it("PIN: two exercises of one student, and one exercise of two students, never share a digest", () => {
    const digestOf = (k: string) => k.slice(k.lastIndexOf(":") + 1);
    expect(digestOf(BUILD_A)).not.toBe(digestOf(BUILD_A2));
    expect(digestOf(BUILD_A)).not.toBe(digestOf(BUILD_B));                  // the owner is in the digest, not only in the prefix
  });
});
