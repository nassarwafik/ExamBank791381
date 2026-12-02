// @vitest-environment happy-dom
// WL-R (docs/enterprise-883589-web-languages-plan.md §19) — «محرّر Regex» in the tool bar of the book 883589W:
//   • the contract: one id added to version 1 additively, no options, closed keys; NOT for an official exam; the book offers it after
//     the three editors; the catalog names it and states its risk; the risk note names a question about a regular expression;
//   • every ready template is proven: the simulator reads it, it accepts its «accept» values and rejects its «reject» values,
//     JavaScript's RegExp agrees, and its HTML form (no ^ $) is a valid `pattern` (compiled with the «v» flag, as the browser does)
//     that decides the same;
//   • the explanation reads a pattern piece by piece; the C# / HTML forms are exact;
//   • the tool: verdicts and a score at once; a bad pattern in Arabic; a template loads a pattern with its tests and «تراجع» brings
//     the work back; quick insert at the caret; the work is kept in a BOOK only, and a bad draft is ignored.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import RegexEditorTool from "./RegexEditorTool";
import { patternForCode, REGEX_TOOL_VALUES_MAX } from "./regexToolCode";
import { courseStudentTools } from "./courseTools";
import { defaultStudentToolConfig, isExamExcludedTool, STUDENT_TOOL_IDS, studentToolsForContext, validateStudentTools, type StudentToolsSpecV1 } from "./studentToolsSpec";
import { studentToolCatalogEntry, studentToolHasUi } from "./studentToolsCatalog";
import { questionRiskFor } from "./studentToolsRisk";
import { readRegexDraft, REGEX_DRAFT_KEY } from "./webLabDrafts";
import { REGEX_TEMPLATES } from "./webLabTemplates/regexTemplates";
import { findMatch, parseRegex } from "../learning/webLab/regex/regexEngine";
import { explainRegex, type RegexPiece } from "../learning/webLab/regex/regexExplain";

const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); });
const click = async (el: Element) => { fireEvent.click(el); await tick(); };
const change = async (el: Element, value: string) => { await act(async () => { fireEvent.change(el, { target: { value } }); }); };
const node = (p: string) => { const r = parseRegex(p); if (!r.ok) throw new Error(p + ": " + r.error.message); return r.node; };
const pattern = (root: HTMLElement) => root.querySelector("input.weblab-regex-input") as HTMLInputElement;
const lists = (root: HTMLElement) => [...root.querySelectorAll("textarea.weblab-regex-values")] as HTMLTextAreaElement[];
const score = (root: HTMLElement) => root.querySelector('[data-testid="regex-score"]')?.textContent;

describe("the contract", () => {
  it("adds «محرّر Regex» to version 1 additively, with no options and closed keys", () => {
    expect(STUDENT_TOOL_IDS.at(-2)).toBe("regexEditor");   // RT1 added «محرّر زمن التشغيل» after it, additively
    expect(defaultStudentToolConfig("regexEditor")).toEqual({ id: "regexEditor" });
    expect(validateStudentTools({ version: 1, tools: [{ id: "regexEditor" }] })).toEqual({ ok: true, value: { version: 1, tools: [{ id: "regexEditor" }] }, issues: [] });
    expect(validateStudentTools({ version: 1, tools: [{ id: "regexEditor", flags: "i" }] }).ok).toBe(false);
    expect(validateStudentTools({ version: 1, tools: [{ id: "regexEditor" }, { id: "regexEditor" }] }).ok).toBe(false);
    expect(studentToolHasUi("regexEditor")).toBe(true);
    expect(studentToolCatalogEntry("regexEditor").label).toBe("محرّر Regex");
    expect(studentToolCatalogEntry("regexEditor").answerRisk).toContain("ليس للامتحانات");
  });
  it("is training only: withheld from an official exam, kept in a training and an ordinary assignment", () => {
    expect(isExamExcludedTool("regexEditor")).toBe(true);
    const spec: StudentToolsSpecV1 = { version: 1, tools: [{ id: "regexEditor" }, { id: "scratchPad", drawing: true }] };
    expect(studentToolsForContext(spec, "exam")!.tools.map(t => t.id)).toEqual(["scratchPad"]);
    expect(studentToolsForContext(spec, undefined)!.tools.map(t => t.id)).toEqual(["scratchPad"]);
    expect(studentToolsForContext(spec, "training")).toBe(spec);
    expect(studentToolsForContext(spec, "homework")).toBe(spec);
  });
  it("the book 883589W offers it after the three editors; no other book does", () => {
    expect(courseStudentTools("883589w")!.tools.map(t => t.id).slice(0, 4)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor"]);
    for (const c of ["791381", "791381s", "899371", "899271", "899271d", "791283"]) expect(courseStudentTools(c)!.tools.some(t => t.id === "regexEditor"), c).toBe(false);
  });
  it("its risk note names a question about a regular expression, and not an ordinary one", () => {
    expect(questionRiskFor("regexEditor", { type: "open", prompt: "اكتب تعبيرًا نمطيًا لرقم هاتف" })).toBe(true);
    expect(questionRiskFor("regexEditor", { type: "open", prompt: "ما معنى Regex.IsMatch(phone, @\"^05\\d{8}$\")؟" })).toBe(true);
    expect(questionRiskFor("regexEditor", { type: "open", prompt: "ما الفرق بين INSERT و UPDATE؟" })).toBe(false);
  });
});

describe("the ready templates — every one proven", () => {
  it("are many, with unique ids, in groups", () => {
    expect(REGEX_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(REGEX_TEMPLATES.map(t => t.id)).size).toBe(REGEX_TEMPLATES.length);
    expect(new Set(REGEX_TEMPLATES.map(t => t.group)).size).toBeGreaterThanOrEqual(5);
  });
  it.each(REGEX_TEMPLATES.map(t => [t.title, t] as const))("%s", (_, t) => {
    const n = node(t.text);
    const native = new RegExp(t.text);
    const html = new RegExp("^(?:" + patternForCode(t.text).html.match(/pattern="([^"]*)"/)![1].replace(/&quot;/g, "\"").replace(/&amp;/g, "&") + ")$", "v");
    expect(t.accept.length).toBeGreaterThan(0);
    expect(t.reject.length).toBeGreaterThan(0);
    expect(t.accept.length + t.reject.length).toBeLessThanOrEqual(2 * REGEX_TOOL_VALUES_MAX);
    for (const v of t.accept) {
      expect(findMatch(n, v), t.id + " must accept «" + v + "»").toEqual({ start: 0, end: v.length });
      expect(native.test(v), "RegExp on «" + v + "»").toBe(true);
      expect(html.test(v), "HTML pattern on «" + v + "»").toBe(true);
    }
    for (const v of t.reject) {
      expect(findMatch(n, v), t.id + " must reject «" + v + "»").toBeNull();
      expect(native.test(v), "RegExp on «" + v + "»").toBe(false);
      expect(html.test(v), "HTML pattern on «" + v + "»").toBe(false);
    }
  });
});

describe("explain and code", () => {
  const flat = (ps: RegexPiece[]): [string, string][] => ps.flatMap(p => [[p.code, p.text] as [string, string], ...flat(p.children ?? [])]);
  it("reads a pattern piece by piece, merging plain text", () => {
    expect(flat(explainRegex(node("^05\\d{8}$")))).toEqual([
      ["^", "بداية القيمة: لا شيء قبلها"], ["05", "النص «05» كما هو"], ["\\d{8}", "رقم واحد (0–9) — بالضبط 8 مرات"], ["$", "نهاية القيمة: لا شيء بعدها"],
    ]);
    expect(flat(explainRegex(node("(050|052)-?[ء-ي ]{2,30}\\.")))).toEqual([
      ["(050|052)", "مجموعة"], ["050|052", "واحد من 2 بدائل"], ["050", "البديل"], ["050", "النص «050» كما هو"], ["052", "البديل"], ["052", "النص «052» كما هو"],
      ["-?", "الحرف «-» نفسه — اختياري (مرة واحدة أو لا شيء)"], ["[ء-ي ]{2,30}", "حرف عربي أو مسافة — من 2 إلى 30 مرات"], ["\\.", "الحرف «.» نفسه"],
    ]);
    expect(flat(explainRegex(node("[^@\\s]+")))).toEqual([["[^@\\s]+", "حرف واحد ليس من: «@»، مسافة (أو Tab) — مرة أو أكثر"]]);
    expect(explainRegex(node(""))).toEqual([]);
  });
  it("gives the pattern for C# (quotes doubled) and for HTML (no ^ $, attribute-safe)", () => {
    expect(patternForCode("^05\\d{8}$")).toEqual({ csharp: "Regex.IsMatch(value, @\"^05\\d{8}$\")", html: "<input type=\"text\" pattern=\"05\\d{8}\">" });
    expect(patternForCode("^a\"b&c$")).toEqual({ csharp: "Regex.IsMatch(value, @\"^a\"\"b&c$\")", html: "<input type=\"text\" pattern=\"a&quot;b&amp;c\">" });
    expect(patternForCode("\\d+\\$").html).toBe("<input type=\"text\" pattern=\"\\d+\\$\">");   // an escaped $ is the character, kept
  });
});

describe("the tool", () => {
  it("opens from the book's bar in its own chunk, with its first example passing every test", async () => {
    render(<StudentToolDock studentTools={courseStudentTools("883589w")} labHandoff />);
    await click(screen.getByTestId("student-tools-button"));
    await click(screen.getByRole("button", { name: "محرّر Regex" }));
    const panel = await screen.findByTestId("tool-panel-regexEditor", {}, { timeout: 4000 });
    await screen.findByTestId("regex-score", {}, { timeout: 4000 });
    expect(score(panel)).toBe("✓ التعبير اجتاز كل الاختبارات: 5 من 5.");
    expect(panel.textContent).toContain("يُحفظ على هذا الجهاز فقط");
  });
  it("judges as the learner types: a weaker pattern fails a test, a bad one is said in Arabic", async () => {
    const { container } = render(<RegexEditorTool />);
    await change(pattern(container), "05\\d{7}");   // no ^ $, one digit short: «050123456» is now accepted
    expect(score(container)).toBe("اجتاز التعبير 4 من 5 اختبارات — الأسطر الحمراء لم تُحكم كما تريد.");
    expect([...container.querySelectorAll('.weblab-regex-line[data-right="false"] .weblab-regex-value')].map(e => e.textContent)).toEqual(["050123456"]);
    await change(pattern(container), "\\d+");
    expect(container.querySelectorAll('.weblab-regex-line[data-right="false"]').length).toBe(3);   // every «reject» value is now accepted
    await change(pattern(container), "(05");
    expect(container.querySelector(".weblab-error")?.textContent).toBe("عند الحرف 1: القوس ( لم يُغلق. أضف ) في المكان المناسب.");
    expect(score(container)).toBeUndefined();
    expect(container.querySelector(".stt-regex-explain")).toBeNull();
  });
  it("a value the pattern could not finish is never counted as passed — not even in the «reject» list", async () => {
    const { container } = render(<RegexEditorTool />);
    await change(pattern(container), "(a+)+$");
    await change(lists(container)[0], "");
    await change(lists(container)[1], "a".repeat(30) + "b");
    expect(container.querySelector(".weblab-regex-verdict")?.textContent).toMatch(/بلا نهاية/);
    expect(score(container)).toBe("اجتاز التعبير 0 من 1 اختبارات — الأسطر الحمراء لم تُحكم كما تريد.");
  });
  it("a template loads its pattern and both test lists; «تراجع» brings the work back", async () => {
    const { container } = render(<RegexEditorTool />);
    await change(pattern(container), "^\\d{3}$");
    await click(container.querySelector('[data-template="regex:email"]')!);
    const email = REGEX_TEMPLATES.find(t => t.id === "email")!;
    expect(pattern(container).value).toBe(email.text);
    expect(lists(container).map(l => l.value)).toEqual([email.accept.join("\n"), email.reject.join("\n")]);
    expect(score(container)).toBe("✓ التعبير اجتاز كل الاختبارات: " + (email.accept.length + email.reject.length) + " من " + (email.accept.length + email.reject.length) + ".");
    await click(screen.getByRole("button", { name: "تراجع" }));
    expect(pattern(container).value).toBe("^\\d{3}$");
  });
  it("quick insert puts the piece at the caret", async () => {
    const { container } = render(<RegexEditorTool />);
    await change(pattern(container), "^$");
    pattern(container).setSelectionRange(1, 1);
    await click(screen.getByRole("button", { name: "أدرج \\d: رقم" }));
    expect(pattern(container).value).toBe("^\\d$");
  });
  it("explains the pattern and gives its C# and HTML forms", () => {
    const { container } = render(<RegexEditorTool />);
    expect([...container.querySelectorAll(".stt-regex-explain-code")].map(e => e.textContent)).toEqual(["^", "05", "\\d{8}", "$"]);
    expect([...container.querySelectorAll(".stt-regex-code pre")].map(e => e.textContent)).toEqual(["Regex.IsMatch(value, @\"^05\\d{8}$\")", "<input type=\"text\" pattern=\"05\\d{8}\">"]);
  });
  it("a book keeps the work on this device and reads it back; «ابدأ من جديد» forgets it; outside a book nothing is kept", async () => {
    const first = render(<RegexEditorTool draft />);
    await change(pattern(first.container), "^\\d{7}$");
    await change(lists(first.container)[0], "3000100");
    expect(readRegexDraft(REGEX_DRAFT_KEY, 4000)).toMatchObject({ pattern: "^\\d{7}$", accept: "3000100" });
    first.unmount();
    const again = render(<RegexEditorTool draft />);
    expect(pattern(again.container).value).toBe("^\\d{7}$");
    await click(screen.getByRole("button", { name: "ابدأ من جديد" }));
    expect(localStorage.getItem(REGEX_DRAFT_KEY)).toBeNull();
    expect(pattern(again.container).value).toBe("^05\\d{8}$");
    again.unmount();
    const exam = render(<RegexEditorTool />);
    await change(pattern(exam.container), "^x$");
    expect(localStorage.length).toBe(0);
  });
  it("a draft that is not what it should be is ignored", () => {
    for (const bad of ["not json", JSON.stringify("^x$"), JSON.stringify({ pattern: "^x$", accept: "", reject: "", extra: 1 }), JSON.stringify({ pattern: 5, accept: "", reject: "" })]) {
      localStorage.setItem(REGEX_DRAFT_KEY, bad);
      const r = render(<RegexEditorTool draft />);
      expect(pattern(r.container).value, bad).toBe("^05\\d{8}$");
      r.unmount();
    }
  });
});
