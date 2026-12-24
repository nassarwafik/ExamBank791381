// @vitest-environment happy-dom
// B7 (docs/enterprise-student-code-editor-drafts-b7.md) — a STUDENT's code editors' drafts in the books (C# and «أمثلتي», SQL, XML,
// HTML + CSS, Regex, runtime; the C# trace table's columns): their opaque names, which draft each context keeps (decided at the source),
// the sign-out's own-data scope, its question and its flush / drop of an unwritten C# change, and the device-wide drafts (the teacher's
// book; every learner's before B7; the offline lab page), which no student's step reads, moves or removes. Synthetic ids only.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  deviceDataOwner, bookCSharpDraftPrefix, unsavedBookCodeEditors, clearStudentDeviceData, tidyLegacyDeviceData, STUDENT_CSHARP_DRAFT_PREFIX,
  STUDENT_CODE_DRAFT_PREFIXES, STUDENT_TRACE_STORE_KEY_PREFIX, type BookCodeEditor,
} from "./deviceData";
import { copyOwner } from "./exam/deviceBinding";
import { writeJournal } from "./exam/answerJournal";
import {
  bookCSharpDraftKey, toolBarCodeDraftKeys, DEVICE_CODE_DRAFT_KEYS, DEVICE_CSHARP_DRAFT_PREFIX, DEVICE_TRACE_STORE, STUDENT_CODE_DRAFT_PREFIXES as TOOLBAR_PREFIXES,
  STUDENT_CSHARP_DRAFT_PREFIX as TOOLBAR_CSHARP_PREFIX, STUDENT_TRACE_STORE_PREFIX,
} from "../studentTools/bookCodeDraftNames";
import { CSHARP_DRAFT_PREFIX } from "../studentTools/csharpDrafts";
import { REGEX_DRAFT_KEY, RUNTIME_DRAFT_KEY, SQL_DRAFT_KEY, WEB_DRAFT_KEY, XML_DRAFT_KEY } from "../studentTools/webLabDrafts";
import { holdPendingDraft } from "../studentTools/pendingDrafts";
import {
  clearCopiesAtSignOut, pruneSharedDeviceCopies, signOutCodeDraftsLine, signOutCodeDraftsText, signOutQuestionOfSession, unsavedCodeEditorsOfSession,
  BOOK_CODE_EDITOR_TOOLS, BOOK_TOOLS_BUTTON, CSHARP_FILES_PANEL, CSHARP_SAVE_FILE_BUTTON, SIGN_OUT_BOOK_DIAGRAM_TEXT, SIGN_OUT_MARKS_LINE, SIGN_OUT_NETWORK_BUILD_LINE,
  SIGN_OUT_NETWORK_LINE, SIGN_OUT_NETWORK_TEXT, SIGN_OUT_UNSENT_TEXT,
} from "./exam/sharedDevice";
import { bookDiagramDraftKey, networkLabDraftKey, solvedMarkKey, networkBuildDraftKeyOf } from "./deviceData";

const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";
const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A), OB = deviceDataOwner(B);
const COURSE = "899371", COURSE2 = "899271d";
const CS_A = bookCSharpDraftKey(COURSE, OA), CS_A2 = bookCSharpDraftKey(COURSE2, OA), CS_B = bookCSharpDraftKey(COURSE, OB);
const DEVICE_CS = DEVICE_CSHARP_DRAFT_PREFIX + COURSE, OFFLINE_LAB = DEVICE_CSHARP_DRAFT_PREFIX + "offline-lab";
const TEXT_EDITORS = ["sql", "xml", "web", "regex", "runtime"] as const;
const own = (o: string) => toolBarCodeDraftKeys(true, o);
const program = (source = "class A {}") => JSON.stringify({ v: 1, source, stdin: "" });
const DRAFT: Record<(typeof TEXT_EDITORS)[number], string> = {
  sql: JSON.stringify("SELECT 1"), xml: JSON.stringify("<a/>"), web: JSON.stringify({ html: "<p>x</p>", css: "" }),
  regex: JSON.stringify({ pattern: "^a$", accept: "", reject: "" }), runtime: JSON.stringify("for (int i = 0; i < n; i++) x++;"),
};
const EMPTY: Record<(typeof TEXT_EDITORS)[number], string> = {
  sql: JSON.stringify(""), xml: JSON.stringify(""), web: JSON.stringify({ html: "", css: "" }), regex: JSON.stringify({ pattern: "", accept: "", reject: "" }), runtime: JSON.stringify(""),
};
const traceKey = (o: string) => "examBankViewPref:" + STUDENT_TRACE_STORE_PREFIX + o;
const TRACE = JSON.stringify({ v: 1, programs: [] });
const AT = "2026-03-01T10:00:00.000Z";
const journal = (sid: string) => writeJournal({ studentId: sid, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: AT }, generation: 0, base: {}, answers: { q1: "x" } });
const everything = () => Object.keys(localStorage).sort().map(k => k + "=" + localStorage.getItem(k)).join("\n");
/** Every code draft of `o` (each editor, two books' C# drafts and «أمثلتي», the trace columns). */
function seed(o: string) {
  localStorage.setItem(bookCSharpDraftKey(COURSE, o), program("class " + o.slice(0, 4) + " {}"));
  localStorage.setItem(bookCSharpDraftKey(COURSE, o) + ":examples", JSON.stringify([{ name: "x", source: "class X {}", stdin: "", savedAt: 1 }]));
  localStorage.setItem(bookCSharpDraftKey(COURSE2, o), program());
  for (const e of TEXT_EDITORS) localStorage.setItem(own(o)[e]!, DRAFT[e]);
  localStorage.setItem(traceKey(o), TRACE);
}
/** The device-wide drafts: the teacher's book (and every learner's before B7), the offline lab page, the teacher's trace columns. */
function seedDevice() {
  localStorage.setItem(DEVICE_CS, program("class Teacher {}"));
  localStorage.setItem(DEVICE_CS + ":examples", JSON.stringify([{ name: "t", source: "class T {}", stdin: "", savedAt: 1 }]));
  localStorage.setItem(OFFLINE_LAB, program("class Offline {}"));
  for (const e of TEXT_EDITORS) localStorage.setItem(DEVICE_CODE_DRAFT_KEYS[e], DRAFT[e]);
  localStorage.setItem("examBankViewPref:" + DEVICE_TRACE_STORE, TRACE);
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); sessionStorage.clear(); });

describe("B7 — the names of a student's code drafts", () => {
  it("one per student (and per book for C#), the opaque owner — never the id, not B3's owner, never a device-wide name", () => {
    expect(CS_A).toBe("eb.csharpEditor.draft.v2:" + OA + ":" + COURSE);
    expect(CS_A).not.toBe(CS_B);
    expect(CS_A).not.toBe(CS_A2);
    for (const e of TEXT_EDITORS) {
      expect(own(OA)[e]).toMatch(new RegExp("^eb\\." + e + "Editor\\.draft\\.v2:[0-9a-f]{32}$"));
      expect(own(OA)[e]).not.toBe(own(OB)[e]);
      expect(own(OA)[e]).not.toBe(DEVICE_CODE_DRAFT_KEYS[e]);
    }
    expect(own(OA).trace).toBe("labTraceTables.v2:" + OA);
    const names = [CS_A, ...Object.values(own(OA))].join("\n");
    expect(names).not.toContain(A);
    expect(names).not.toContain(copyOwner(A));
    expect(bookCSharpDraftPrefix(A)).toBe("eb.csharpEditor.draft.v2:" + OA + ":");
    for (const none of ["", " ", "\t\n"]) expect(bookCSharpDraftPrefix(none)).toBe("");
  });
  it("the tool bar writes the same names as the sign-out reads, and the same device-wide names as the editors (pinned pairs)", () => {
    expect(TOOLBAR_CSHARP_PREFIX).toBe(STUDENT_CSHARP_DRAFT_PREFIX);
    expect(TOOLBAR_PREFIXES).toEqual(STUDENT_CODE_DRAFT_PREFIXES);
    expect("examBankViewPref:" + STUDENT_TRACE_STORE_PREFIX).toBe(STUDENT_TRACE_STORE_KEY_PREFIX);
    expect(DEVICE_CSHARP_DRAFT_PREFIX).toBe(CSHARP_DRAFT_PREFIX);
    expect(DEVICE_CODE_DRAFT_KEYS).toEqual({ sql: SQL_DRAFT_KEY, xml: XML_DRAFT_KEY, web: WEB_DRAFT_KEY, regex: REGEX_DRAFT_KEY, runtime: RUNTIME_DRAFT_KEY });
    expect(DEVICE_TRACE_STORE).toBe("labTraceTables");
    expect(bookCSharpDraftPrefix(A)).toBe(STUDENT_CSHARP_DRAFT_PREFIX + OA + ":");
  });
});

describe("B7 — which draft each context keeps, decided at the source", () => {
  it("the tool bar's code editors: outside a book none, whatever owner is given; in a book the student's own, none for \"\" or a non-owner, the device-wide ones only with no owner (the teacher's book)", () => {
    for (const owner of [OA, "", undefined, A, DEVICE_CODE_DRAFT_KEYS.sql]) expect(toolBarCodeDraftKeys(false, owner)).toEqual({});
    expect(toolBarCodeDraftKeys(true, undefined)).toEqual({ ...DEVICE_CODE_DRAFT_KEYS, trace: DEVICE_TRACE_STORE });
    expect(toolBarCodeDraftKeys(true, OA)).toEqual({ ...Object.fromEntries(TEXT_EDITORS.map(e => [e, STUDENT_CODE_DRAFT_PREFIXES[e] + OA])), trace: STUDENT_TRACE_STORE_PREFIX + OA });
    for (const bad of ["", " ", A, OA.toUpperCase(), OA.slice(1), OA + "0", OA + ":x", "g".repeat(32)]) expect(toolBarCodeDraftKeys(true, bad)).toEqual({});
  });
  it("the C# draft (CourseToolDock): the student's own per book, none for \"\" or a non-owner or no book, the device-wide one only with no owner", () => {
    expect(bookCSharpDraftKey(COURSE, OA)).toBe(CS_A);
    expect(bookCSharpDraftKey(COURSE, undefined)).toBe(DEVICE_CS);
    for (const bad of ["", " ", A, OA.toUpperCase(), OA.slice(1), "g".repeat(32)]) expect(bookCSharpDraftKey(COURSE, bad)).toBe("");
    for (const owner of [OA, undefined]) expect(bookCSharpDraftKey("", owner)).toBe("");
  });
});

describe("B7 — what counts as unsaved code", () => {
  it("only A's own drafts that hold something, in the tool bar's order — empty or unreadable ones, B's, the device-wide ones, no id: none", () => {
    expect(unsavedBookCodeEditors(A)).toEqual([]);
    seedDevice(); seed(OB);
    for (const e of TEXT_EDITORS) localStorage.setItem(own(OA)[e]!, EMPTY[e]);
    localStorage.setItem(CS_A, JSON.stringify({ v: 1, source: "", stdin: "" }));
    localStorage.setItem(CS_A + ":examples", "[]");
    localStorage.setItem(traceKey(OA), TRACE);                                  // the columns alone are not code
    expect(unsavedBookCodeEditors(A)).toEqual([]);
    localStorage.setItem(own(OA).regex!, "{not json");
    localStorage.setItem(CS_A2, JSON.stringify({ v: 2, source: "class A {}" }));
    expect(unsavedBookCodeEditors(A)).toEqual([]);
    localStorage.setItem(own(OA).runtime!, DRAFT.runtime);
    localStorage.setItem(own(OA).sql!, DRAFT.sql);
    expect(unsavedBookCodeEditors(A)).toEqual(["sql", "runtime"]);
    localStorage.setItem(CS_A2 + ":examples", JSON.stringify([{ name: "x" }]));   // «أمثلتي» of another book alone
    expect(unsavedBookCodeEditors(A)).toEqual(["csharp", "sql", "runtime"]);
    localStorage.removeItem(CS_A2 + ":examples");
    localStorage.setItem(CS_A, program());
    localStorage.setItem(own(OA).web!, JSON.stringify({ html: "", css: "p{}" }));
    localStorage.setItem(own(OA).regex!, JSON.stringify({ pattern: "", accept: "x", reject: "" }));
    localStorage.setItem(own(OA).xml!, DRAFT.xml);
    expect(unsavedBookCodeEditors(A)).toEqual(["csharp", "sql", "xml", "web", "regex", "runtime"]);
    expect(unsavedBookCodeEditors(B)).toEqual(["csharp", "sql", "xml", "web", "regex", "runtime"]);
    for (const none of ["", " "]) expect(unsavedBookCodeEditors(none)).toEqual([]);
    expect(unsavedBookCodeEditors("student-c")).toEqual([]);
    // no owner never reads a bare prefix as a name (mutation M31)
    for (const e of TEXT_EDITORS) localStorage.setItem(STUDENT_CODE_DRAFT_PREFIXES[e], DRAFT[e]);
    localStorage.setItem(STUDENT_CSHARP_DRAFT_PREFIX + ":" + COURSE, program());
    for (const none of ["", " "]) expect(unsavedBookCodeEditors(none)).toEqual([]);
  });
});

describe("B7 — the sign-out removes the student's own code drafts only", () => {
  it("A's drafts of every editor and book, «أمثلتي» and trace columns go; B's, the device-wide ones and the offline lab page's stay; no id → nothing removed", () => {
    seed(OA); seed(OB); seedDevice();
    const before = everything();
    for (const none of ["", " "]) clearStudentDeviceData(none);
    expect(everything()).toBe(before);
    clearStudentDeviceData(A);
    expect(everything()).not.toContain(OA);
    const left = before.split("\n").filter(l => !l.includes(OA)).join("\n");
    expect(everything()).toBe(left);
    expect(localStorage.getItem(OFFLINE_LAB)).toBe(program("class Offline {}"));
    expect(localStorage.getItem(DEVICE_CS)).toBe(program("class Teacher {}"));
    expect(everything()).toContain(OB);
  });
  it("clearCopiesAtSignOut (the shell's sign-out) removes A's; the housekeeping never moves or removes a device-wide draft, nor a student's", () => {
    seed(OA); seed(OB); seedDevice();
    const before = everything();
    pruneSharedDeviceCopies();
    tidyLegacyDeviceData();
    expect(everything()).toBe(before);
    clearCopiesAtSignOut(tokenFor(A));
    expect(everything()).toBe(before.split("\n").filter(l => !l.includes(OA)).join("\n"));
  });
});

describe("B7 — the sign-out asks first when the student's own code editors hold something", () => {
  it("alone: its own question naming the editors that hold some; nothing, empty drafts, the columns alone, another student's or the device-wide drafts: no question", () => {
    seedDevice(); seed(OB);
    for (const e of TEXT_EDITORS) localStorage.setItem(own(OA)[e]!, EMPTY[e]);
    localStorage.setItem(traceKey(OA), TRACE);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(own(OA).sql!, DRAFT.sql);
    localStorage.setItem(own(OA).web!, DRAFT.web);
    expect(unsavedCodeEditorsOfSession(tokenFor(A))).toEqual(["sql", "web"]);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(signOutCodeDraftsText(["sql", "web"]));
    localStorage.setItem(CS_A, program());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(signOutCodeDraftsText(["csharp", "sql", "web"]));
  });
  it("after the questions before it: one more line; the «✓ حُلَّ» line last", () => {
    localStorage.setItem(own(OA).regex!, DRAFT.regex);
    journal(A);
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_UNSENT_TEXT + " " + signOutCodeDraftsLine(["regex"]));
    localStorage.setItem(networkLabDraftKey(A), JSON.stringify({ config: { devices: [{ id: "pc" }] } }));
    localStorage.setItem(bookDiagramDraftKey(A), JSON.stringify({ docs: { useCase: { nodes: [{ id: "n" }] } } }));
    localStorage.setItem(networkBuildDraftKeyOf(OA, "blk"), JSON.stringify({ config: { devices: [{ id: "pc" }] } }));
    localStorage.setItem(solvedMarkKey(OA, COURSE, "q1"), "1");
    const q = signOutQuestionOfSession(tokenFor(A));
    expect(q.endsWith(signOutCodeDraftsLine(["regex"]) + " " + SIGN_OUT_MARKS_LINE)).toBe(true);
    expect(q.indexOf(SIGN_OUT_NETWORK_LINE)).toBeLessThan(q.indexOf(SIGN_OUT_NETWORK_BUILD_LINE));
    expect(q.indexOf(SIGN_OUT_NETWORK_BUILD_LINE)).toBeLessThan(q.indexOf(signOutCodeDraftsLine(["regex"])));
  });
  it("PIN: without code drafts, the questions before B7 are exactly as before", () => {
    localStorage.setItem(networkLabDraftKey(A), JSON.stringify({ config: { devices: [{ id: "pc" }] } }));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_NETWORK_TEXT);
    localStorage.clear();
    localStorage.setItem(bookDiagramDraftKey(A), JSON.stringify({ docs: { useCase: { nodes: [{ id: "n" }] } } }));
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(SIGN_OUT_BOOK_DIAGRAM_TEXT);
  });
  it("the words: Arabic; the editors named as the menu names them; C#'s way to keep it only with C#; «C#» kept left to right; nothing about an id", () => {
    const all: BookCodeEditor[] = ["csharp", "sql", "xml", "web", "regex", "runtime"];
    const plain = (t: string) => t.replace(/[\u2066\u2069]/g, "");
    const text = signOutCodeDraftsText(all), line = signOutCodeDraftsLine(all);
    for (const t of [text, line]) {
      expect(t).toMatch(/[\u0600-\u06ff]/);
      for (const e of all) expect(plain(t)).toContain("«" + BOOK_CODE_EDITOR_TOOLS[e] + "»");
      for (const label of [BOOK_TOOLS_BUTTON, CSHARP_FILES_PANEL, CSHARP_SAVE_FILE_BUTTON]) expect(t).toContain("«" + label + "»");
      expect(t).toContain("\u2066C#\u2069");
      expect(t.replace(/\u2066C#\u2069/g, "")).not.toContain("C#");
      expect(t).not.toMatch(/student|[0-9a-f]{32}/);
    }
    expect(text).toMatch(/فسيُحذف من هذا الجهاز\.$/);
    expect(line.startsWith("وسيُحذف أيضًا")).toBe(true);
    expect(line.endsWith("قبل الخروج.")).toBe(true);
    for (const t of [signOutCodeDraftsText(["sql", "runtime"]), signOutCodeDraftsLine(["sql", "runtime"])]) {
      expect(t).not.toContain(CSHARP_SAVE_FILE_BUTTON);
      expect(t).not.toContain("C#");
      expect(plain(t)).toContain("«محرّر SQL»، «محرّر زمن التشغيل»");
    }
    expect(signOutCodeDraftsLine(["sql"]).endsWith("«محرّر SQL».")).toBe(true);
  });
});

describe("B7 — a C# change the editor has not written yet (0.4 s after a change)", () => {
  const pending = (key: string, value: string) => {
    const p = { key, write: vi.fn(() => { localStorage.setItem(key, value); release(); }), drop: vi.fn(() => release()) };
    const release = holdPendingDraft(p);
    return p;
  };
  it("is written before the question, so it is asked about — only the signed-in student's own; another's and the teacher's stay pending", () => {
    const a = pending(CS_A, program()), a2 = pending(CS_A2 + "", program()), b = pending(CS_B, program()), t = pending(DEVICE_CS, program());
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(signOutCodeDraftsText(["csharp"]));
    expect([a.write, a2.write].map(f => f.mock.calls.length)).toEqual([1, 1]);
    expect([b.write, t.write].map(f => f.mock.calls.length)).toEqual([0, 0]);
    for (const p of [b, t]) p.drop();
  });
  it("is dropped by the clean-up before A's data goes, never written after it — only A's own", () => {
    const a = pending(CS_A, program()), b = pending(CS_B, program()), t = pending(DEVICE_CS, program());
    clearCopiesAtSignOut(tokenFor(A));
    expect([a.drop.mock.calls.length, a.write.mock.calls.length]).toEqual([1, 0]);
    expect([b.drop, t.drop].map(f => f.mock.calls.length)).toEqual([0, 0]);
    expect(localStorage.getItem(CS_A)).toBeNull();
    for (const p of [b, t]) p.drop();
  });
  it("no readable student: nothing is written or dropped — never every pending draft", () => {
    const a = pending(CS_A, program()), t = pending(DEVICE_CS, program());
    for (const token of ["", "garbage", tokenFor(""), tokenFor("  ")]) {
      sessionStorage.clear();
      expect(signOutQuestionOfSession(token)).toBe("");
      clearCopiesAtSignOut(token);
    }
    expect([a.write, a.drop, t.write, t.drop].map(f => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
    for (const p of [a, t]) p.drop();
  });
});
