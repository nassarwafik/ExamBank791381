// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { copyBinding, copyOwner, END_GRACE_MS } from "./deviceBinding";
import { writeJournal, readJournal, clearJournal, pruneJournals, unsentJournalCount, unsentTabCopyCount, unsentOtherTabCount, clearJournalsAtSignOut } from "./answerJournal";
import { rememberStrictExit, pendingStrictExit } from "./strictExitMarker";
import {
  signOutQuestionOfSession, SIGN_OUT_LAB_LINE, SIGN_OUT_UNSENT_TEXT, SIGN_OUT_UNSENT_TAB_TEXT, SIGN_OUT_UNSENT_OTHER_TAB_TEXT, SIGN_OUT_OTHER_TAB_LINE,
  SIGN_OUT_MARKS_LINE, SIGN_OUT_DIAGRAM_TEXT, clearCopiesAtSignOut,
} from "./sharedDevice";
import { SOLVED_MARK_PREFIX, deviceDataOwner, projectDiagramDraftKey } from "../deviceData";

// O4 (docs/enterprise-school-lab-mode-o4.md) — «وضع مختبر المدرسة»: with the assignment's class in lab mode (`perTab`) the device copy of
// unsent answers is kept in this tab only (sessionStorage), never dropped when the tab cannot keep it, read and cleaned in both places,
// and closing the tab asks first while such a copy exists. Without lab mode nothing written to the device changes. Synthetic ids only.
const DAY = 24 * 3600 * 1000;
const KEY = (sid: string, aid: string) => "examBankAnswerJournal:v2:" + copyBinding(sid, aid);
const LEGACY = (sid: string, aid: string) => "examBankAnswerJournal:v1:" + sid + ":" + aid;
const ATTEMPT = { attemptNumber: 1, startedAt: "2026-01-01T10:00:00.000Z" };
const entry = (studentId: string, assignmentId: string, value: string, perTab?: boolean, endsInMs: number | null = null) =>
  ({ studentId, assignmentId, attempt: ATTEMPT, generation: 0, base: {}, answers: { q1: { kind: "text", value } }, endsInMs, ...(perTab === undefined ? {} : { perTab }) });
const valueOf = (sid: string, aid: string) => ((readJournal(sid, aid)?.answers.q1 as { value?: string } | undefined)?.value) ?? null;
const journalKeys = (s: Storage) => Object.keys(s).filter(k => k.startsWith("examBankAnswerJournal"));
const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";
const unload = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
// This tab's storage, refusing (throws) or dropping (accepted, never stored) the journal writes (the B3 tests' stub, for sessionStorage).
function stubTab(mode: "refuse" | "drop") {
  const real = sessionStorage;
  vi.stubGlobal("sessionStorage", { get length() { return real.length; }, key: (i: number) => real.key(i), getItem: (k: string) => real.getItem(k), removeItem: (k: string) => real.removeItem(k), clear: () => real.clear(),
    setItem: (k: string, v: string) => { if (k.startsWith("examBankAnswerJournal")) { if (mode === "refuse") throw new DOMException("full", "QuotaExceededError"); return; } real.setItem(k, v); } });
  return real;
}
// Review Fix 1 (L1) — another tab of the same browser: its own sessionStorage, the same localStorage.
function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { m.set(k, String(v)); }, removeItem: (k: string) => { m.delete(k); }, clear: () => m.clear() } as Storage;
}
let otherTab: Storage | null = null;
/** Runs `fn` as if in ANOTHER tab of the same browser (a tab with its own sessionStorage, kept between calls). */
function inOtherTab<T>(fn: () => T): T { otherTab ??= memoryStorage(); vi.stubGlobal("sessionStorage", otherTab); try { return fn(); } finally { vi.unstubAllGlobals(); } }
const markers = () => Object.keys(localStorage).filter(k => k.startsWith("examBankLabTab:"));
// Writes at a given device time (Date.now), then restores the clock.
function at<T>(ms: number, fn: () => T): T { const c = vi.spyOn(Date, "now").mockReturnValue(ms); try { return fn(); } finally { c.mockRestore(); } }

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); otherTab = null; });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe("O4 — where the copy is kept", () => {
  it("lab mode: the copy is kept in this tab only (sessionStorage); nothing on the device; it reads back for its student only", () => {
    writeJournal(entry("stu-a", "asg1", "في التبويب", true));
    expect(journalKeys(sessionStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(journalKeys(localStorage)).toEqual([]);
    expect(valueOf("stu-a", "asg1")).toBe("في التبويب");
    expect(valueOf("stu-b", "asg1")).toBeNull();
    const stored = JSON.parse(sessionStorage.getItem(KEY("stu-a", "asg1"))!);
    expect(stored).toMatchObject({ v: 2, binding: copyBinding("stu-a", "asg1"), owner: copyOwner("stu-a") });
    expect(JSON.stringify(stored)).not.toContain("stu-a");
    expect(JSON.stringify(stored)).not.toContain("asg1");
  });

  it("PIN — without lab mode (absent, false) the device record is byte-identical to the pre-O4 one, and the tab stays empty", () => {
    const now = 1_767_000_000_000;
    for (const perTab of [undefined, false]) {
      localStorage.clear();
      at(now, () => writeJournal(entry("stu-a", "asg1", "على الجهاز", perTab, 3600000)));
      expect(journalKeys(sessionStorage)).toEqual([]);
      expect(Object.keys(localStorage)).toEqual([KEY("stu-a", "asg1")]);
      expect(localStorage.getItem(KEY("stu-a", "asg1"))).toBe(JSON.stringify({ v: 2, binding: copyBinding("stu-a", "asg1"), owner: copyOwner("stu-a"),
        attempt: ATTEMPT, generation: 0, base: {}, answers: { q1: { kind: "text", value: "على الجهاز" } }, at: now, until: now + 3600000 }));
    }
  });

  it("only the exact `true` keeps it in the tab (a value that is not a boolean keeps it on the device: never less durable by mistake)", () => {
    for (const perTab of ["true", 1, "yes", null] as unknown[]) {
      localStorage.clear(); sessionStorage.clear();
      writeJournal({ ...entry("stu-a", "asg1", "x"), perTab } as never);
      expect(journalKeys(localStorage), JSON.stringify(perTab)).toEqual([KEY("stu-a", "asg1")]);
      expect(journalKeys(sessionStorage), JSON.stringify(perTab)).toEqual([]);
    }
  });

  it("lab mode turned on with a device copy present: the tab copy is written, read back, and only then the device copy (and an earlier-version copy) leave", () => {
    writeJournal(entry("stu-a", "asg1", "قديمة على الجهاز"));
    localStorage.setItem(LEGACY("stu-a", "asg1"), JSON.stringify({ v: 1, studentId: "stu-a", assignmentId: "asg1", attempt: ATTEMPT, generation: 0, base: {}, answers: {}, at: Date.now() }));
    writeJournal(entry("stu-a", "asg1", "جديدة في التبويب", true));
    expect(journalKeys(localStorage)).toEqual([]);
    expect(journalKeys(sessionStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(valueOf("stu-a", "asg1")).toBe("جديدة في التبويب");
  });

  it("lab mode turned off with a tab copy present: the device copy is written, read back, and the tab copy leaves", () => {
    writeJournal(entry("stu-a", "asg1", "في التبويب", true));
    writeJournal(entry("stu-a", "asg1", "على الجهاز الآن"));
    expect(journalKeys(sessionStorage)).toEqual([]);
    expect(journalKeys(localStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(valueOf("stu-a", "asg1")).toBe("على الجهاز الآن");
  });

  it("GRADING SAFETY — the tab refuses the write (full / blocked): the copy is kept on the device instead, never dropped", () => {
    const tab = stubTab("refuse");
    writeJournal(entry("stu-a", "asg1", "لا مكان في التبويب", true));
    expect(journalKeys(tab)).toEqual([]);
    expect(journalKeys(localStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(valueOf("stu-a", "asg1")).toBe("لا مكان في التبويب");
  });

  it("GRADING SAFETY — the tab drops the write silently (it does not read back): the copy is kept on the device instead", () => {
    const tab = stubTab("drop");
    writeJournal(entry("stu-a", "asg1", "لم تُحفظ في التبويب", true));
    expect(journalKeys(tab)).toEqual([]);
    expect(journalKeys(localStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(valueOf("stu-a", "asg1")).toBe("لم تُحفظ في التبويب");
  });

  it("neither the tab nor the device can keep the new copy: the device's earlier copy is never removed (nothing removed before it is replaced)", () => {
    writeJournal(entry("stu-a", "asg1", "الأقدم على الجهاز"));
    stubTab("refuse");
    const device = localStorage;
    vi.stubGlobal("localStorage", { get length() { return device.length; }, key: (i: number) => device.key(i), getItem: (k: string) => device.getItem(k), removeItem: (k: string) => device.removeItem(k),
      setItem: () => { throw new DOMException("full", "QuotaExceededError"); } });
    writeJournal(entry("stu-a", "asg1", "الأحدث", true));
    expect(valueOf("stu-a", "asg1")).toBe("الأقدم على الجهاز");
    expect(journalKeys(device)).toEqual([KEY("stu-a", "asg1")]);
  });
});

describe("O4 — reading, clearing and the housekeeping look in both places", () => {
  it("of a tab copy and a device copy of the same binding, the later write is restored (either way round)", () => {
    const t = 1_767_000_000_000;
    // device newer
    at(t, () => sessionStorage.setItem(KEY("stu-a", "asg1"), JSON.stringify({ v: 2, binding: copyBinding("stu-a", "asg1"), owner: copyOwner("stu-a"), attempt: ATTEMPT, generation: 0, base: {}, answers: { q1: { kind: "text", value: "تبويب" } }, at: t })));
    at(t + 1000, () => writeJournal(entry("stu-a", "asg1", "جهاز")));
    // (the device write removed the tab copy once read back; put one back, older, to prove the choice)
    sessionStorage.setItem(KEY("stu-a", "asg1"), JSON.stringify({ v: 2, binding: copyBinding("stu-a", "asg1"), owner: copyOwner("stu-a"), attempt: ATTEMPT, generation: 0, base: {}, answers: { q1: { kind: "text", value: "تبويب" } }, at: t }));
    expect(at(t + 2000, () => valueOf("stu-a", "asg1"))).toBe("جهاز");
    // tab newer
    sessionStorage.setItem(KEY("stu-a", "asg1"), JSON.stringify({ v: 2, binding: copyBinding("stu-a", "asg1"), owner: copyOwner("stu-a"), attempt: ATTEMPT, generation: 0, base: {}, answers: { q1: { kind: "text", value: "تبويب أحدث" } }, at: t + 1500 }));
    expect(at(t + 2000, () => valueOf("stu-a", "asg1"))).toBe("تبويب أحدث");
  });

  // Review Fix 1 (R19) — a tab copy that can no longer be sent (its end + 3 days passed) is never restored, and leaves at the read
  it("an expired tab copy is never restored and is removed on read", () => {
    at(Date.now() - 10 * DAY, () => writeJournal(entry("stu-a", "asg1", "انتهت", true, 1)));
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).not.toBeNull();
    expect(readJournal("stu-a", "asg1")).toBeNull();
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).toBeNull();
  });

  it("a malformed or foreign tab copy is never restored and is removed on read", () => {
    sessionStorage.setItem(KEY("stu-a", "asg1"), "{not json");
    expect(readJournal("stu-a", "asg1")).toBeNull();
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).toBeNull();
    sessionStorage.setItem(KEY("stu-a", "asg1"), JSON.stringify({ v: 2, binding: copyBinding("stu-a", "asg1"), owner: copyOwner("stu-b"), attempt: ATTEMPT, generation: 0, base: {}, answers: {}, at: Date.now() }));
    expect(readJournal("stu-a", "asg1")).toBeNull();
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).toBeNull();
  });

  it("clearJournal (sent / adopted) removes the tab copy too", () => {
    writeJournal(entry("stu-a", "asg1", "x", true));
    clearJournal("stu-a", "asg1");
    expect(journalKeys(sessionStorage)).toEqual([]);
    writeJournal(entry("stu-a", "asg1", "y", true));
    clearJournal("stu-a", "asg1", false);
    expect(journalKeys(sessionStorage)).toEqual([]);
  });

  it("the unsent count includes the tab's copies; the tab count counts only those of THIS student kept in the tab", () => {
    writeJournal(entry("stu-a", "asg1", "تبويب", true));
    writeJournal(entry("stu-a", "asg2", "جهاز"));
    writeJournal(entry("stu-b", "asg1", "طالب آخر في التبويب", true));
    expect(unsentJournalCount("stu-a")).toBe(2);
    expect(unsentTabCopyCount("stu-a")).toBe(1);
    expect(unsentTabCopyCount("stu-b")).toBe(1);
    expect(unsentTabCopyCount("stu-c")).toBe(0);
    expect(unsentTabCopyCount("")).toBe(0);
    clearJournal("stu-a", "asg1");
    expect(unsentTabCopyCount("stu-a")).toBe(0);
  });

  it("the housekeeping removes a tab copy no longer needed (its end + 3 days passed) and keeps a needed one", () => {
    const now = Date.now();
    at(now - 10 * DAY, () => writeJournal(entry("stu-a", "asg1", "انتهت", true, 1)));        // ended ~10 days ago
    writeJournal(entry("stu-a", "asg2", "ما زالت", true, DAY));
    pruneJournals();
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).toBeNull();
    expect(sessionStorage.getItem(KEY("stu-a", "asg2"))).not.toBeNull();
    // the grace after the end is B3's, unchanged (O4-Q3): 2 days after the end the copy stays, 3 days after it leaves
    sessionStorage.clear();
    at(now - 2 * DAY - 1000, () => writeJournal(entry("stu-a", "asg3", "بعد النهاية بيومين", true, 1000)));
    pruneJournals();
    expect(sessionStorage.getItem(KEY("stu-a", "asg3"))).not.toBeNull();
    at(now + END_GRACE_MS - 2 * DAY, () => pruneJournals());
    expect(sessionStorage.getItem(KEY("stu-a", "asg3"))).toBeNull();
  });

  it("the student's own sign-out removes their tab copies; another student's tab copy that may still be sent stays for that student", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    writeJournal(entry("stu-b", "asg1", "ب", true));
    writeJournal(entry("stu-b", "asg2", "ب على الجهاز"));
    clearJournalsAtSignOut("stu-b");
    expect(valueOf("stu-b", "asg1")).toBeNull();
    expect(valueOf("stu-b", "asg2")).toBeNull();
    expect(valueOf("stu-a", "asg1")).toBe("أ");
  });

  it("PIN — the sign-out keeps the strict-exit markers on the device in lab mode too (B2)", () => {
    writeJournal(entry("stu-b", "asg1", "ب", true));
    rememberStrictExit("asg1", { attemptNumber: 1, startedAt: ATTEMPT.startedAt, attemptEpoch: 1 }, "stu-b");
    sessionStorage.setItem("examBankBuilderToken", tokenFor("stu-b"));
    clearCopiesAtSignOut(tokenFor("stu-b"));
    expect(valueOf("stu-b", "asg1")).toBeNull();
    expect(pendingStrictExit("asg1", "stu-b")).not.toBeNull();
  });
});

describe("O4 — the sign-out's question", () => {
  // Review Fix 1 (I4): kept in this tab only → the question opens with the tab (not «على هذا الجهاز»)
  it("unsent answers kept in this tab only: the question opens with the tab and says they leave with it", () => {
    writeJournal(entry("stu-b", "asg1", "ب", true));
    expect(signOutQuestionOfSession(tokenFor("stu-b"))).toBe(SIGN_OUT_UNSENT_TAB_TEXT);
    expect(SIGN_OUT_UNSENT_TAB_TEXT).not.toContain("على هذا الجهاز");
  });
  it("unsent answers on the device AND in this tab: the B3 question plus the lab line", () => {
    writeJournal(entry("stu-b", "asg1", "ب في التبويب", true));
    writeJournal(entry("stu-b", "asg2", "ب على الجهاز"));
    expect(signOutQuestionOfSession(tokenFor("stu-b"))).toBe(SIGN_OUT_UNSENT_TEXT + " " + SIGN_OUT_LAB_LINE);
  });
  it("«✓ حُلَّ» stays the last line of a lab question", () => {
    writeJournal(entry("stu-b", "asg1", "ب", true));
    localStorage.setItem(SOLVED_MARK_PREFIX + deviceDataOwner("stu-b") + ":x", "1");
    expect(signOutQuestionOfSession(tokenFor("stu-b"))).toBe(SIGN_OUT_UNSENT_TAB_TEXT + " " + SIGN_OUT_MARKS_LINE);
  });
  it("PIN — unsent answers on the device only: exactly the B3 question (no lab line)", () => {
    writeJournal(entry("stu-b", "asg1", "ب"));
    expect(signOutQuestionOfSession(tokenFor("stu-b"))).toBe(SIGN_OUT_UNSENT_TEXT);
  });
  it("another student's tab copy never adds the line, and never asks the signing-out student", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    expect(signOutQuestionOfSession(tokenFor("stu-b"))).toBe("");
  });
});

describe("O4 — closing the tab asks first while it keeps unsent answers (lab mode only)", () => {
  it("a tab copy that may still be sent → the browser asks (any screen, even with no exam page); once sent or removed → it does not", () => {
    writeJournal(entry("stu-a", "asg1", "لم تُرسل", true));
    expect(unload()).toBe(true);
    clearJournal("stu-a", "asg1");
    expect(unload()).toBe(false);
    writeJournal(entry("stu-a", "asg1", "مرة أخرى", true));
    clearJournalsAtSignOut("stu-a");
    expect(unload()).toBe(false);
  });
  it("a tab copy that can no longer be sent (its end + 3 days passed) does not make the tab ask", () => {
    at(Date.now() - 10 * DAY, () => writeJournal(entry("stu-a", "asg1", "انتهت منذ أيام", true, 1)));
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).not.toBeNull();
    expect(unload()).toBe(false);
  });
  it("a device copy (no lab mode) never makes the tab ask", () => {
    writeJournal(entry("stu-a", "asg1", "على الجهاز"));
    expect(unload()).toBe(false);
  });
  // Review Fix 1 (R24) — the lab write itself registers the question (no read or housekeeping needed first)
  it("a lab write registers the tab's question once (fresh module), with no read or housekeeping before it", async () => {
    vi.resetModules();
    const spy = vi.spyOn(window, "addEventListener");
    const m = await import("./answerJournal");
    m.writeJournal(entry("stu-a", "asg1", "في التبويب", true));
    expect(spy.mock.calls.filter(c => c[0] === "beforeunload")).toHaveLength(1);
    m.writeJournal(entry("stu-a", "asg1", "مرة أخرى", true));
    expect(spy.mock.calls.filter(c => c[0] === "beforeunload")).toHaveLength(1);
  });
  it("PIN — without lab mode the module never even registers a beforeunload listener (fresh module)", async () => {
    vi.resetModules();
    const spy = vi.spyOn(window, "addEventListener");
    const m = await import("./answerJournal");
    m.writeJournal(entry("stu-a", "asg1", "على الجهاز"));
    m.readJournal("stu-a", "asg1");
    m.pruneJournals();
    m.unsentJournalCount("stu-a");
    m.clearJournalsAtSignOut("stu-a");
    expect(spy.mock.calls.filter(c => c[0] === "beforeunload")).toEqual([]);
    // and a tab copy found after a reload (no write in this module yet) registers it at the first read / housekeeping
    sessionStorage.setItem(KEY("stu-a", "asg9"), JSON.stringify({ v: 2, binding: copyBinding("stu-a", "asg9"), owner: copyOwner("stu-a"), attempt: ATTEMPT, generation: 0, base: {}, answers: {}, at: Date.now() }));
    m.pruneJournals();
    expect(spy.mock.calls.filter(c => c[0] === "beforeunload")).toHaveLength(1);
  });
});

describe("O4 Review Fix 1 (L1) — another open tab of the same student keeps unsent answers", () => {
  it("tab A's lab copy leaves a presence marker on the device: no answer, no id; tab B's sign-out of that student asks, another student's does not", () => {
    writeJournal(entry("stu-a", "asg1", "سرّ في التبويب أ", true));
    expect(markers()).toHaveLength(1);
    const [key] = markers();
    expect(key.startsWith("examBankLabTab:v1:" + copyOwner("stu-a") + ":")).toBe(true);
    const raw = localStorage.getItem(key)!;
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["upTo", "v"]);
    for (const secret of ["سرّ", "stu-a", "asg1", copyBinding("stu-a", "asg1")]) expect(key + raw).not.toContain(secret);
    expect(journalKeys(localStorage)).toEqual([]);
    // in tab A: its own copy, no other tab
    expect(unsentOtherTabCount("stu-a")).toBe(0);
    expect(signOutQuestionOfSession(tokenFor("stu-a"))).toBe(SIGN_OUT_UNSENT_TAB_TEXT);
    // in tab B: nothing of A's here, but the marker says another tab keeps some
    expect(inOtherTab(() => unsentOtherTabCount("stu-a"))).toBe(1);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-a")))).toBe(SIGN_OUT_UNSENT_OTHER_TAB_TEXT);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-b")))).toBe("");
  });

  it("answers in tab B too (device or tab): the question adds one line for the other tab", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    expect(inOtherTab(() => { writeJournal(entry("stu-a", "asg2", "ب", true)); return signOutQuestionOfSession(tokenFor("stu-a")); }))
      .toBe(SIGN_OUT_UNSENT_TAB_TEXT + " " + SIGN_OUT_OTHER_TAB_LINE);
    expect(inOtherTab(() => { writeJournal(entry("stu-a", "asg3", "ج على الجهاز")); return signOutQuestionOfSession(tokenFor("stu-a")); }))
      .toBe(SIGN_OUT_UNSENT_TEXT + " " + SIGN_OUT_LAB_LINE + " " + SIGN_OUT_OTHER_TAB_LINE);
  });

  it("once tab A's answers are sent (or the copy can no longer be sent), its marker leaves and tab B no longer asks", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    writeJournal(entry("stu-a", "asg2", "أ2", true));
    clearJournal("stu-a", "asg1");
    expect(markers()).toHaveLength(1);                         // asg2 still unsent in tab A
    clearJournal("stu-a", "asg2");
    expect(markers()).toEqual([]);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-a")))).toBe("");
    // a device write of the same binding (lab mode turned off) moves the copy out of the tab: the marker follows
    writeJournal(entry("stu-a", "asg1", "أ", true));
    writeJournal(entry("stu-a", "asg1", "أ على الجهاز"));
    expect(markers()).toEqual([]);
  });

  it("a stale marker (tab A closed) costs at most one question: nothing is removed or blocked by it, and the sign-out removes it", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    writeJournal(entry("stu-c", "asg1", "ج على الجهاز"));
    sessionStorage.clear();                                     // tab A closed: its copy is gone, its marker is not
    expect(markers()).toHaveLength(1);
    inOtherTab(() => {
      expect(signOutQuestionOfSession(tokenFor("stu-a"))).toBe(SIGN_OUT_UNSENT_OTHER_TAB_TEXT);
      sessionStorage.setItem("examBankBuilderToken", tokenFor("stu-a"));
      clearCopiesAtSignOut(tokenFor("stu-a"));                  // «الخروج وحذفها»
      expect(signOutQuestionOfSession(tokenFor("stu-a"))).toBe("");
    });
    expect(markers()).toEqual([]);
    expect(valueOf("stu-c", "asg1")).toBe("ج على الجهاز");      // another student's copy is untouched
  });

  it("after tab B's sign-out removed it, tab A writes its marker again when it next reads or writes its copy", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    inOtherTab(() => clearJournalsAtSignOut("stu-a"));
    expect(markers()).toEqual([]);
    expect(valueOf("stu-a", "asg1")).toBe("أ");                 // tab A's copy is in tab A: never removed from another tab
    expect(markers()).toHaveLength(1);
    expect(inOtherTab(() => unsentOtherTabCount("stu-a"))).toBe(1);
  });

  it("the housekeeping removes a marker past its limit or unreadable (never counted); a live one stays", () => {
    const now = Date.now();
    writeJournal(entry("stu-a", "asg1", "أ", true, DAY));
    const [live] = markers();
    const upTo = JSON.parse(localStorage.getItem(live)!).upTo as number;
    expect(upTo).toBeGreaterThan(now + DAY);
    localStorage.setItem("examBankLabTab:v1:" + copyOwner("stu-a") + ":00000000000000aa", JSON.stringify({ v: 1, upTo: now - 1 }));
    localStorage.setItem("examBankLabTab:v1:" + copyOwner("stu-a") + ":00000000000000bb", "{broken");
    expect(inOtherTab(() => unsentOtherTabCount("stu-a"))).toBe(1);
    pruneJournals();
    expect(markers()).toEqual([live]);
    // past its own limit, the live one is not counted any more either, and the housekeeping removes it
    expect(at(upTo + 1, () => inOtherTab(() => unsentOtherTabCount("stu-a")))).toBe(0);
    at(upTo + 1, () => inOtherTab(() => pruneJournals()));
    expect(markers()).toEqual([]);
  });

  it("PIN — without lab mode no marker and no tab name are ever written", () => {
    writeJournal(entry("stu-a", "asg1", "على الجهاز"));
    readJournal("stu-a", "asg1");
    pruneJournals();
    unsentOtherTabCount("stu-a");
    clearJournal("stu-a", "asg1");
    writeJournal(entry("stu-a", "asg1", "على الجهاز"));
    clearJournalsAtSignOut("stu-a");
    expect(markers()).toEqual([]);
    expect(Object.keys(sessionStorage)).toEqual([]);
  });
});

// O4 Review Fix 2 — PINS (the re-review's R-L1): behaviour of the presence marker and of the lab sign-out wording that was already right
// on the head, now held in place by a test each (the re-review's mutants M01, M02, M04, M08, M09, M10, M12, M14 survived the suite).
describe("O4 Review Fix 2 — pins of the marker and of the lab sign-out question", () => {
  // the B4 test's drawing (deviceData.b4.test.ts): a project diagram draft that holds one node
  const drawing = JSON.stringify({ format: "tadris.diagram.draft", version: 1, current: "useCase", docs: { useCase: { nodes: [{ id: "n0" }], edges: [] } } });

  it("PIN (M10) — answers in this tab only + a project drawing on the device: the tab opening, then B4's drawing sentence", () => {
    localStorage.setItem(projectDiagramDraftKey("stu-b", "p1"), drawing);
    writeJournal(entry("stu-b", "asg1", "ب", true));
    expect(signOutQuestionOfSession(tokenFor("stu-b"))).toBe(SIGN_OUT_UNSENT_TAB_TEXT + " " + SIGN_OUT_DIAGRAM_TEXT);
  });

  it("PIN (M09) — answers in another tab only + a project drawing on the device: the other-tab question, then B4's drawing sentence", () => {
    writeJournal(entry("stu-b", "asg1", "ب في تبويب آخر", true));
    localStorage.setItem(projectDiagramDraftKey("stu-b", "p1"), drawing);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-b")))).toBe(SIGN_OUT_UNSENT_OTHER_TAB_TEXT + " " + SIGN_OUT_DIAGRAM_TEXT);
  });

  it("PIN (M04) — a student's sign-out removes their own markers only: another student's live marker stays and still asks", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    writeJournal(entry("stu-c", "asg1", "ج", true));
    expect(markers()).toHaveLength(2);
    inOtherTab(() => clearJournalsAtSignOut("stu-a"));
    expect(markers()).toHaveLength(1);
    expect(markers()[0].startsWith("examBankLabTab:v1:" + copyOwner("stu-c") + ":")).toBe(true);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-c")))).toBe(SIGN_OUT_UNSENT_OTHER_TAB_TEXT);
  });

  it("PIN (M01) — a tab's marker of a student follows THAT student's copies only (another student's copy in the tab never keeps it)", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    writeJournal(entry("stu-b", "asg1", "ب", true));
    clearJournal("stu-a", "asg1");                              // stu-a's answers sent; stu-b's copy is still in the tab
    expect(markers().filter(k => k.startsWith("examBankLabTab:v1:" + copyOwner("stu-a") + ":"))).toEqual([]);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-a")))).toBe("");
    expect(inOtherTab(() => unsentOtherTabCount("stu-b"))).toBe(1);
  });

  it("PIN (M14) — a device storage that refuses the marker never breaks the lab write: the copy is kept in the tab", () => {
    const device = localStorage;
    vi.stubGlobal("localStorage", { get length() { return device.length; }, key: (i: number) => device.key(i), getItem: (k: string) => device.getItem(k),
      removeItem: (k: string) => device.removeItem(k), clear: () => device.clear(),
      setItem: (k: string, v: string) => { if (k.startsWith("examBankLabTab:")) throw new DOMException("full", "QuotaExceededError"); device.setItem(k, v); } });
    expect(() => writeJournal(entry("stu-a", "asg1", "في التبويب رغم امتلاء الجهاز", true))).not.toThrow();
    expect(journalKeys(sessionStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(valueOf("stu-a", "asg1")).toBe("في التبويب رغم امتلاء الجهاز");
    expect(Object.keys(device).filter(k => k.startsWith("examBankLabTab:"))).toEqual([]);
  });

  it("PIN (M02) — a marker of another version is never counted, and the housekeeping removes it", () => {
    const key = "examBankLabTab:v1:" + copyOwner("stu-a") + ":00000000000000cc";
    localStorage.setItem(key, JSON.stringify({ v: 2, upTo: 0 }));
    expect(unsentOtherTabCount("stu-a")).toBe(0);
    expect(signOutQuestionOfSession(tokenFor("stu-a"))).toBe("");
    pruneJournals();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("PIN (M08) — a lab write the tab refuses falls back to the device, and this tab's marker leaves with the tab copy it replaced", () => {
    writeJournal(entry("stu-a", "asg1", "في التبويب", true));
    expect(markers()).toHaveLength(1);
    stubTab("refuse");
    writeJournal(entry("stu-a", "asg1", "على الجهاز بعد الرفض", true));
    expect(journalKeys(localStorage)).toEqual([KEY("stu-a", "asg1")]);
    expect(journalKeys(sessionStorage)).toEqual([]);
    expect(valueOf("stu-a", "asg1")).toBe("على الجهاز بعد الرفض");
    expect(markers()).toEqual([]);
  });

  it("PIN (M12) — the housekeeping brings this tab's own marker in step: a tab copy that turned unreadable leaves, and so does its marker", () => {
    writeJournal(entry("stu-a", "asg1", "أ", true));
    expect(markers()).toHaveLength(1);
    sessionStorage.setItem(KEY("stu-a", "asg1"), "{broken");     // the tab's copy can no longer be read (nothing to send)
    pruneJournals();
    expect(sessionStorage.getItem(KEY("stu-a", "asg1"))).toBeNull();
    expect(markers()).toEqual([]);
    expect(inOtherTab(() => signOutQuestionOfSession(tokenFor("stu-a")))).toBe("");
  });
});
