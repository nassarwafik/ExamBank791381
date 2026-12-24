// @vitest-environment happy-dom
// B7 review fix 1 — owner decision of 2026-12-24 (docs/enterprise-student-code-editor-drafts-b7.md §6, §7): «الخروج وحذفها» removes the
// C# editor's «أمثلتي» and the trace table's columns too, so the sign-out's question names them — in its one line about the code editors,
// only when they hold something of the signed-in student's, «C#» kept left to right, the save-a-.cs way to keep a program, «✓ حُلَّ» last.
// The columns alone still never ask (B7 §6). Synthetic ids only.
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { deviceDataOwner, bookCSharpExtras, clearStudentDeviceData, solvedMarkKey } from "./deviceData";
import { writeJournal } from "./exam/answerJournal";
import { bookCSharpDraftKey, toolBarCodeDraftKeys, DEVICE_CSHARP_DRAFT_PREFIX, DEVICE_TRACE_STORE } from "../studentTools/bookCodeDraftNames";
import { signOutQuestionOfSession, SIGN_OUT_MARKS_LINE, SIGN_OUT_UNSENT_TEXT } from "./exam/sharedDevice";

const tokenFor = (sub: string) => btoa(JSON.stringify({ sub })).replace(/=+$/, "") + ".sig";
const A = "student-a", B = "student-b";
const OA = deviceDataOwner(A), OB = deviceDataOwner(B);
const COURSE = "899371", COURSE2 = "899271d";
const CS_A = bookCSharpDraftKey(COURSE, OA);
const program = (source = "class A {}") => JSON.stringify({ v: 1, source, stdin: "" });
const EXAMPLES = JSON.stringify([{ name: "x", source: "class X {}", stdin: "", savedAt: 1 }]);
const SPEC = { v: 1, method: "Main", columns: [{ method: "Main", text: "total", on: true }], hide: [], rows: "change" };
const COLUMNS = JSON.stringify({ v: 1, programs: [{ key: "p1", specs: [SPEC] }] });
const NO_COLUMNS = JSON.stringify({ v: 1, programs: [] });
const traceKey = (o: string) => "examBankViewPref:" + toolBarCodeDraftKeys(true, o).trace!;
const plain = (t: string) => t.replace(/[\u2066\u2069]/g, "");
/** The C# entry of the list as the question writes it (isolates removed). */
const WITH_BOTH = "«محرر C#» (بما فيه «أمثلتي» وأعمدة «جدول التتبّع»)";
const WITH_EXAMPLES = "«محرر C#» (بما فيه «أمثلتي»)";
const WITH_COLUMNS = "«محرر C#» (بما فيه أعمدة «جدول التتبّع»)";
const COLUMNS_ONLY = "«محرر C#» (أعمدة «جدول التتبّع»)";
const SAVE_HINT = "واضغط «حفظ ملف \u200e.cs»";
/** B's and the device-wide C# work, «أمثلتي» and columns: never named in A's question. */
function seedOthers() {
  localStorage.setItem(bookCSharpDraftKey(COURSE, OB), program());
  localStorage.setItem(bookCSharpDraftKey(COURSE, OB) + ":examples", EXAMPLES);
  localStorage.setItem(traceKey(OB), COLUMNS);
  localStorage.setItem(DEVICE_CSHARP_DRAFT_PREFIX + COURSE, program());
  localStorage.setItem(DEVICE_CSHARP_DRAFT_PREFIX + COURSE + ":examples", EXAMPLES);
  localStorage.setItem("examBankViewPref:" + DEVICE_TRACE_STORE, COLUMNS);
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe("B7 RF1 — the sign-out's question names «أمثلتي» and the trace table's columns", () => {
  it("A's C# program with «أمثلتي» and columns: the C# entry names both, in the one line, with the save-a-.cs way; «C#» left to right; «✓ حُلَّ» last", () => {
    localStorage.setItem(CS_A, program());
    localStorage.setItem(CS_A + ":examples", EXAMPLES);
    localStorage.setItem(traceKey(OA), COLUMNS);
    localStorage.setItem(toolBarCodeDraftKeys(true, OA).sql!, JSON.stringify("SELECT 1"));
    localStorage.setItem(solvedMarkKey(OA, COURSE, "q1"), "1");
    const q = signOutQuestionOfSession(tokenFor(A));
    expect(plain(q)).toContain("ما كتبته في محرّرات الكتاب: " + WITH_BOTH + "، «محرّر SQL»، ولا يُحفظ إلا في هذا المتصفح.");
    expect(q).toContain(SAVE_HINT);
    expect(q.split("\u2066C#\u2069").length - 1).toBe(3);
    expect(q.replace(/\u2066C#\u2069/g, "")).not.toContain("C#");
    expect(q.endsWith(" " + SIGN_OUT_MARKS_LINE)).toBe(true);
    expect(q).not.toMatch(/student|[0-9a-f]{32}/);
  });
  it("only what holds something of A's: «أمثلتي» alone, the columns alone with a program; empty ones, B's and the device-wide ones are not named", () => {
    seedOthers();
    localStorage.setItem(CS_A, program());
    localStorage.setItem(CS_A + ":examples", "[]");
    localStorage.setItem(traceKey(OA), NO_COLUMNS);
    const bare = signOutQuestionOfSession(tokenFor(A));
    expect(bare).not.toContain("أمثلتي");
    expect(bare).not.toContain("جدول التتبّع");
    expect(plain(bare)).toContain("محرّرات الكتاب: «محرر C#»، ولا يُحفظ");
    localStorage.setItem(bookCSharpDraftKey(COURSE2, OA) + ":examples", EXAMPLES);       // «أمثلتي» of another book
    expect(plain(signOutQuestionOfSession(tokenFor(A)))).toContain(WITH_EXAMPLES + "، ولا يُحفظ");
    localStorage.removeItem(bookCSharpDraftKey(COURSE2, OA) + ":examples");
    localStorage.setItem(traceKey(OA), COLUMNS);
    expect(plain(signOutQuestionOfSession(tokenFor(A)))).toContain(WITH_COLUMNS + "، ولا يُحفظ");
    localStorage.setItem(traceKey(OA), "{not json");
    expect(signOutQuestionOfSession(tokenFor(A))).toBe(bare);
  });
  it("the columns alone never ask; asked anyway they are named — with another editor (no save-a-.cs way: no program), or as one more line", () => {
    localStorage.setItem(traceKey(OA), COLUMNS);
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    localStorage.setItem(toolBarCodeDraftKeys(true, OA).regex!, JSON.stringify({ pattern: "^a$", accept: "", reject: "" }));
    const q = plain(signOutQuestionOfSession(tokenFor(A)));
    expect(q).toContain("محرّرات الكتاب: " + COLUMNS_ONLY + "، «محرّر Regex»، ولا يُحفظ");
    expect(q).not.toContain("حفظ ملف");
    localStorage.removeItem(toolBarCodeDraftKeys(true, OA).regex!);
    writeJournal({ studentId: A, assignmentId: "asg1", attempt: { attemptNumber: 1, startedAt: "2026-03-01T10:00:00.000Z" }, generation: 0, base: {}, answers: { q1: "x" } });
    sessionStorage.setItem("examBankBuilderToken", tokenFor(A));
    expect(plain(signOutQuestionOfSession(tokenFor(A)))).toBe(SIGN_OUT_UNSENT_TEXT + " وسيُحذف أيضًا ما كتبته في محرّرات الكتاب: " + COLUMNS_ONLY + ".");
    localStorage.setItem(solvedMarkKey(OA, COURSE, "q1"), "1");                          // the «✓ حُلَّ» line stays last (mutation N17)
    expect(plain(signOutQuestionOfSession(tokenFor(A)))).toBe(SIGN_OUT_UNSENT_TEXT + " وسيُحذف أيضًا ما كتبته في محرّرات الكتاب: " + COLUMNS_ONLY + ". " + SIGN_OUT_MARKS_LINE);
  });
  it("what is named is what «الخروج وحذفها» removes: after it, nothing of A's is named; B's stay", () => {
    seedOthers();
    localStorage.setItem(CS_A + ":examples", EXAMPLES);
    localStorage.setItem(traceKey(OA), COLUMNS);
    expect(bookCSharpExtras(A)).toEqual({ examples: true, traceColumns: true });
    expect(bookCSharpExtras(B)).toEqual({ examples: true, traceColumns: true });
    clearStudentDeviceData(A);
    expect(bookCSharpExtras(A)).toEqual({ examples: false, traceColumns: false });
    expect(signOutQuestionOfSession(tokenFor(A))).toBe("");
    expect(bookCSharpExtras(B)).toEqual({ examples: true, traceColumns: true });
    for (const none of ["", " ", "student-c"]) expect(bookCSharpExtras(none)).toEqual({ examples: false, traceColumns: false });
  });
});
