// @vitest-environment happy-dom
// B5 (docs/enterprise-student-network-lab-draft-b5.md) — the network lab's draft of a STUDENT: its opaque name, the sign-out's own-data
// scope, the sign-out's question when it holds a network, and the device-wide draft (the teacher's book; every learner's before B5),
// which no student's step reads, moves or removes. Synthetic ids only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  deviceDataOwner, networkLabDraftKey, unsavedNetworkLab, clearStudentDeviceData, tidyLegacyDeviceData, projectDiagramDraftKey, solvedMarkKey, readerPositionKey,
  BOOK_NETWORK_LAB_DRAFT_KEY, NETWORK_LAB_DRAFT_PREFIX,
} from "./deviceData";
import { copyOwner } from "./exam/deviceBinding";
import { writeJournal } from "./exam/answerJournal";
import {
  clearCopiesAtSignOut, pruneSharedDeviceCopies, signOutQuestionOfSession, unsavedNetworkOfSession, SIGN_OUT_DIAGRAM_TEXT, SIGN_OUT_MARKS_LINE, SIGN_OUT_NETWORK_LINE,
  SIGN_OUT_NETWORK_TEXT, SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT, SIGN_OUT_UNSENT_TEXT,
} from "./exam/sharedDevice";

const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";
const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A);
/** A lab draft as the lab writes it (networkLab.ts serializeLab): `n` devices. */
const network = (n = 1) => JSON.stringify({ format: "tadris-network-lab", version: 1,
  config: { v: 2, devices: Array.from({ length: n }, (_, i) => ({ id: "pc" + i, kind: "pc", label: "PC" + i, x: 0.5, y: 0.5 })), links: [] }, actions: [] });
const drawing = () => JSON.stringify({ format: "tadris.diagram.draft", version: 1, current: "useCase", docs: { useCase: { nodes: [{ id: "n0" }], edges: [] } } });
const AT = "2026-03-01T10:00:00.000Z";
const journal = (sid: string) => writeJournal({ studentId: sid, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: AT }, generation: 0, base: {}, answers: { q1: "x" } });

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("B5 — the name of a student's network-lab draft", () => {
  it("one per student: the opaque owner (never the id, not B3's exam owner), never the device-wide name; nothing without an id", () => {
    expect(networkLabDraftKey(A)).toBe(NETWORK_LAB_DRAFT_PREFIX + OA);
    expect(networkLabDraftKey(A)).toBe("eb.networkLab.draft.v2:" + OA);
    expect(networkLabDraftKey(A)).toBe(networkLabDraftKey(A));
    expect(networkLabDraftKey(B)).not.toBe(networkLabDraftKey(A));
    expect(networkLabDraftKey(A)).not.toContain(copyOwner(A));
    expect([networkLabDraftKey(A), networkLabDraftKey(B)].join("|")).not.toMatch(/student-/);
    for (const id of ["", " ", "\t", "  \n"]) expect(networkLabDraftKey(id), JSON.stringify(id)).toBe("");
    expect(BOOK_NETWORK_LAB_DRAFT_KEY).toBe("eb.networkLab.draft.v1");
    expect([networkLabDraftKey(A), networkLabDraftKey(B)]).not.toContain(BOOK_NETWORK_LAB_DRAFT_KEY);
    // never the name of another kind of the student's data
    expect([projectDiagramDraftKey(A, "p1"), readerPositionKey(OA), solvedMarkKey(OA, "c1", "q1")]).not.toContain(networkLabDraftKey(A));
  });
});

describe("B5 — whether a student's lab draft holds a network", () => {
  it("only A's own draft with a device counts — an empty, unreadable or device-less one, B's and the device-wide one do not", () => {
    expect(unsavedNetworkLab(A)).toBe(false);
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, network(3));               // the teacher's book, or anyone's before B5
    localStorage.setItem(networkLabDraftKey(B), network(2));
    expect(unsavedNetworkLab(A)).toBe(false);
    expect(unsavedNetworkLab(B)).toBe(true);
    for (const raw of ["{not json", "null", "[]", JSON.stringify({ config: { devices: [] } }), JSON.stringify({ config: {} }), JSON.stringify({ devices: [{}] }),
      JSON.stringify({ config: { devices: "pc" } }), network(0)]) {
      localStorage.setItem(networkLabDraftKey(A), raw);
      expect(unsavedNetworkLab(A), raw).toBe(false);
    }
    localStorage.setItem(networkLabDraftKey(A), network(1));
    expect(unsavedNetworkLab(A)).toBe(true);
    expect(unsavedNetworkLab("")).toBe(false);
    expect(unsavedNetworkLab(" ")).toBe(false);
    expect(unsavedNetworkLab("student-c")).toBe(false);
  });
});

describe("B5 — the sign-out removes the student's own lab draft only", () => {
  it("A's goes; B's and the device-wide draft stay; no id → nothing removed", () => {
    localStorage.setItem(networkLabDraftKey(A), network());
    localStorage.setItem(networkLabDraftKey(B), network(2));
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, network(3));
    clearStudentDeviceData("");
    clearStudentDeviceData(" ");
    expect(Object.keys(localStorage)).toHaveLength(3);
    clearStudentDeviceData(A);
    expect(localStorage.getItem(networkLabDraftKey(A))).toBeNull();
    expect(localStorage.getItem(networkLabDraftKey(B))).toBe(network(2));
    expect(localStorage.getItem(BOOK_NETWORK_LAB_DRAFT_KEY)).toBe(network(3));
  });
  it("clearCopiesAtSignOut (the shell's sign-out) removes A's lab draft; the housekeeping never moves or removes the device-wide one", () => {
    localStorage.setItem(networkLabDraftKey(A), network());
    localStorage.setItem(networkLabDraftKey(B), network(2));
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, network(3));
    pruneSharedDeviceCopies();
    tidyLegacyDeviceData();
    expect(Object.keys(localStorage).sort()).toEqual([BOOK_NETWORK_LAB_DRAFT_KEY, networkLabDraftKey(A), networkLabDraftKey(B)].sort());
    clearCopiesAtSignOut(tokenFor(A));
    expect(Object.keys(localStorage).sort()).toEqual([BOOK_NETWORK_LAB_DRAFT_KEY, networkLabDraftKey(B)].sort());
    expect(localStorage.getItem(BOOK_NETWORK_LAB_DRAFT_KEY)).toBe(network(3));
  });
  it("blocked storage: nothing throws, nothing counts", () => {
    const boom = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { get length() { return 1; }, key: boom, getItem: boom, setItem: boom, removeItem: boom });
    expect(() => { clearStudentDeviceData(A); tidyLegacyDeviceData(); }).not.toThrow();
    expect(unsavedNetworkLab(A)).toBe(false);
  });
});

describe("B5 — the sign-out asks first when the student's lab holds a network", () => {
  it("a network only: its own question; nothing, an empty lab or another student's network: no question", () => {
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(networkLabDraftKey(B), network());
    localStorage.setItem(BOOK_NETWORK_LAB_DRAFT_KEY, network());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(networkLabDraftKey(A), network(0));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(networkLabDraftKey(A), network(2));
    expect(unsavedNetworkOfSession(tokenFor(A))).toBe(true);
    expect(unsavedNetworkOfSession(tokenFor(B))).toBe(true);
    expect(unsavedNetworkOfSession(tokenFor("student-c"))).toBe(false);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_NETWORK_TEXT);
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));            // no portal token: this tab's session
    expect(signOutQuestionOfSession()).toBe(SIGN_OUT_NETWORK_TEXT);
    expect(signOutQuestionOfSession("not-a-token")).toBe("");
  });
  it("with a question asked anyway (answers, a drawing, both) the network is one more line; the «✓ حُلَّ» line stays last", () => {
    localStorage.setItem(networkLabDraftKey(A), network());
    journal(A);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT + " " + SIGN_OUT_NETWORK_LINE);
    localStorage.setItem(projectDiagramDraftKey(A, "p1"), drawing());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_LINE);
    localStorage.setItem(solvedMarkKey(OA, "c1", "q1"), "1");
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_AND_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_LINE + " " + SIGN_OUT_MARKS_LINE);
    clearCopiesAtSignOut(tokenFor(A));
    localStorage.setItem(projectDiagramDraftKey(A, "p1"), drawing());
    localStorage.setItem(networkLabDraftKey(A), network());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_DIAGRAM_TEXT + " " + SIGN_OUT_NETWORK_LINE);
    localStorage.removeItem(projectDiagramDraftKey(A, "p1"));
    localStorage.setItem(solvedMarkKey(OA, "c1", "q1"), "1");
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_NETWORK_TEXT + " " + SIGN_OUT_MARKS_LINE);
    localStorage.removeItem(networkLabDraftKey(A));                            // without a network, B4's questions are unchanged
    localStorage.setItem(projectDiagramDraftKey(A, "p1"), drawing());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_DIAGRAM_TEXT + " " + SIGN_OUT_MARKS_LINE);
  });
  it("the words: Arabic, the lab named, what happens on leaving, and no id", () => {
    for (const t of [SIGN_OUT_NETWORK_TEXT, SIGN_OUT_NETWORK_LINE]) {
      expect(t).toContain("«مختبر الشبكات»");
      expect(t).toContain("«احفظ في ملف»");
      expect(t).not.toMatch(/[A-Za-z]/);
    }
    expect(SIGN_OUT_NETWORK_TEXT).toContain("إذا خرجت الآن فستُحذف من هذا الجهاز.");
    expect(SIGN_OUT_NETWORK_LINE.startsWith("وستُحذف أيضًا شبكتك")).toBe(true);
  });
});
