// @vitest-environment happy-dom
// WL (docs/enterprise-883589-web-languages-plan.md §14) — the SQL, XML and HTML + CSS editors as TOOLS of the tool bar:
//   • the contract: three ids added to version 1 additively, no options, closed keys; the catalog names each and states its risk;
//   • the book «883589W» offers them first in its bar, and the bar opens each in its own lazy chunk, with «ملء الشاشة»;
//   • each is the course's own editor, free: the result follows the typing, a mistake is said in Arabic with its line;
//   • a BOOK keeps what is typed as a draft in this browser and a new tool reads it back; «ابدأ من جديد» forgets it; an EXAM page
//     keeps no draft; a draft that is not what it should be is ignored;
//   • the answer-risk notes name a question that shows SQL, XML or HTML / CSS — and not one that only says «where» or «update».
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act, within } from "@testing-library/react";
import StudentToolDock from "./StudentToolDock";
import SqlEditorTool from "./SqlEditorTool";
import XmlEditorTool from "./XmlEditorTool";
import WebEditorTool from "./WebEditorTool";
import { courseStudentTools } from "./courseTools";
import { defaultStudentToolConfig, STUDENT_TOOL_IDS, validateStudentTools } from "./studentToolsSpec";
import { STUDENT_TOOLS_CATALOG, studentToolCatalogEntry, studentToolHasUi } from "./studentToolsCatalog";
import { questionRiskFor, studentToolAnswerRisks } from "./studentToolsRisk";
import { readFilesDraft, readTextDraft, SQL_DRAFT_KEY, WEB_DRAFT_KEY, writeFilesDraft, writeTextDraft, XML_DRAFT_KEY } from "./webLabDrafts";

const IDS = ["sqlEditor", "xmlEditor", "webEditor"] as const;
const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); });
const click = async (el: HTMLElement) => { fireEvent.click(el); await tick(); };
const type = async (root: HTMLElement, text: string) => { await act(async () => { fireEvent.change(root.querySelector("textarea.weblab-code-input")!, { target: { value: text } }); }); };
const grid = (root: HTMLElement) => [...root.querySelectorAll(".weblab-grid tbody tr")].map(tr => [...tr.querySelectorAll("td")].slice(1).map(td => td.textContent));
const code = (root: HTMLElement) => (root.querySelector("textarea.weblab-code-input") as HTMLTextAreaElement).value;

describe("the contract", () => {
  it("adds the three editors to version 1 additively, with no options", () => {
    expect(STUDENT_TOOL_IDS.slice(-5, -2)).toEqual([...IDS]);   // WL-R and RT1 added one editor each after them, additively
    expect(STUDENT_TOOL_IDS.length).toBe(22);   // + «محرّر Regex» after them (WL-R, regexTool.wl.test.tsx), + «محرّر زمن التشغيل» (RT1)
    for (const id of IDS) {
      expect(defaultStudentToolConfig(id)).toEqual({ id });
      expect(validateStudentTools({ version: 1, tools: [{ id }] })).toEqual({ ok: true, value: { version: 1, tools: [{ id }] }, issues: [] });
      expect(validateStudentTools({ version: 1, tools: [{ id, allowRun: true }] }).ok, id + ": an unknown key").toBe(false);
      expect(validateStudentTools({ version: 1, tools: [{ id }, { id }] }).ok, id + ": twice").toBe(false);
    }
    expect(validateStudentTools({ version: 1, tools: [{ id: "jsEditor" }] }).ok).toBe(false);
  });
  it("the catalog names each, says what it can answer, and ships its UI", () => {
    expect(STUDENT_TOOLS_CATALOG.map(e => e.id)).toEqual([...STUDENT_TOOL_IDS]);
    expect(IDS.map(id => studentToolCatalogEntry(id).label)).toEqual(["محرّر SQL", "محرّر XML", "محرّر HTML و CSS"]);
    for (const id of IDS) { expect(studentToolHasUi(id)).toBe(true); expect(studentToolCatalogEntry(id).answerRisk.length).toBeGreaterThan(40); expect(studentToolCatalogEntry(id).description.length).toBeGreaterThan(60); }
  });
});

describe("the book «883589W» offers them", () => {
  it("first in its bar, before the diagram editor, the scratch pad and the calculator", () => {
    expect(courseStudentTools("883589w")!.tools.map(t => t.id)).toEqual(["sqlEditor", "xmlEditor", "webEditor", "regexEditor", "diagramEditor", "scratchPad", "calculator"]);
    expect(validateStudentTools(courseStudentTools("883589w")).ok).toBe(true);
    for (const c of ["791381", "899371", "899271", "899271d", "791283"]) expect(courseStudentTools(c)!.tools.some(t => (IDS as readonly string[]).includes(t.id)), c).toBe(false);
  });
  it("the tool bar opens each one in its own chunk, with «ملء الشاشة», and the result is there at once", async () => {
    render(<StudentToolDock studentTools={courseStudentTools("883589w")} labHandoff />);
    await click(screen.getByTestId("student-tools-button"));
    await click(screen.getByRole("button", { name: "محرّر SQL" }));
    const sql = await screen.findByTestId("tool-panel-sqlEditor", {}, { timeout: 4000 });
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    await screen.findByText(/النتيجة — 10 صفوف/, {}, { timeout: 4000 });
    expect(within(sql).getByTestId("tool-fullscreen")).toBeTruthy();
    expect(grid(sql).length).toBe(10);
    expect(sql.textContent).toContain("يُحفظ على هذا الجهاز فقط");
    await click(screen.getByTestId("student-tools-button"));
    await click(screen.getByRole("button", { name: "محرّر XML" }));
    const xml = await screen.findByTestId("tool-panel-xmlEditor", {}, { timeout: 4000 });
    await within(xml).findByText(/الوثيقة سليمة/, {}, { timeout: 4000 });
    await click(screen.getByTestId("student-tools-button"));
    await click(screen.getByRole("button", { name: "محرّر HTML و CSS" }));
    const web = await screen.findByTestId("tool-panel-webEditor", {}, { timeout: 4000 });
    await within(web).findByTitle(/معاينة الصفحة/, {}, { timeout: 4000 });
    const frame = web.querySelector("iframe.weblab-frame")!;
    expect(frame.getAttribute("sandbox")).toBe("");
    expect(frame.getAttribute("srcdoc")).toContain("<h1>مرحبًا</h1>");
    expect(frame.getAttribute("srcdoc")).toContain("default-src 'none'");
  });
});

describe("each tool is the course's editor, free", () => {
  it("SQL: the result follows the typing; a mistake is said with its line; no task, no goals", async () => {
    const r = render(<SqlEditorTool />);
    expect(code(r.container)).toBe("SELECT *\nFROM Persons");
    expect(r.container.querySelector(".weblab-exercise")).toBeNull();
    await type(r.container, "SELECT bankName FROM Banks WHERE bankCode = 46");
    expect(grid(r.container)).toEqual([["بنك مساد"]]);
    await type(r.container, "SELECT bankName\nFROM Bank");
    expect(r.container.querySelector(".weblab-error")?.textContent).toMatch(/^السطر 2: الجدول «Bank» غير موجود\. هل قصدت «Banks»؟/);
    expect(r.container.querySelectorAll(".weblab-schema-table").length).toBe(5);
  });
  it("XML: well-formed or why not; the table of a list of records", async () => {
    const r = render(<XmlEditorTool />);
    expect(r.container.querySelector(".weblab-ok")?.textContent).toContain("الوثيقة سليمة");
    await click(within(r.container).getByRole("button", { name: "جدول" }));
    expect(grid(r.container)).toEqual([["10", "بنك لئومي"], ["12", "بنك هبوعليم"]]);
    await type(r.container, "<a><b></a>");
    expect(r.container.querySelector(".weblab-error")?.textContent).toMatch(/^السطر 1: /);
  });
  it("HTML + CSS: two files, the page redrawn on every change, scripts never drawn", async () => {
    const r = render(<WebEditorTool />);
    expect(r.container.querySelectorAll(".weblab-tab-file").length).toBe(2);
    await type(r.container, "<!DOCTYPE html><html lang=\"ar\" dir=\"rtl\"><head><title>x</title></head><body><h1>جديد</h1><script>alert(1)</script></body></html>");
    const srcdoc = r.container.querySelector("iframe.weblab-frame")!.getAttribute("srcdoc")!;
    expect(srcdoc).toContain("<h1>جديد</h1>");
    expect(srcdoc).not.toContain("<script");
    expect(r.container.querySelector(".weblab-notes")?.textContent).toContain("<script> لا يعمل");
  });
});

describe("the draft: in a book only, on this device only", () => {
  it("a book keeps what is typed and a new tool reads it back; «ابدأ من جديد» forgets it", async () => {
    const first = render(<SqlEditorTool draft />);
    await type(first.container, "SELECT COUNT(*) FROM cheque");
    expect(localStorage.getItem(SQL_DRAFT_KEY)).toBe(JSON.stringify("SELECT COUNT(*) FROM cheque"));
    first.unmount();
    const again = render(<SqlEditorTool draft />);
    expect(code(again.container)).toBe("SELECT COUNT(*) FROM cheque");
    expect(grid(again.container)).toEqual([["220"]]);
    await click(within(again.container).getByRole("button", { name: "ابدأ من جديد" }));
    expect(code(again.container)).toBe("SELECT *\nFROM Persons");
    expect(localStorage.getItem(SQL_DRAFT_KEY)).toBeNull();
  });
  it("the XML and the web editor keep theirs too — the page with both its files", async () => {
    const xml = render(<XmlEditorTool draft />);
    await type(xml.container, "<a>1</a>");
    expect(readTextDraft(XML_DRAFT_KEY, 100)).toBe("<a>1</a>");
    xml.unmount();
    const web = render(<WebEditorTool draft />);
    await type(web.container, "<p>صفحتي</p>");
    await click(within(web.container).getByRole("button", { name: "style.css" }));
    await type(web.container, "p { color: red; }");
    expect(readFilesDraft(WEB_DRAFT_KEY, 100)).toEqual({ html: "<p>صفحتي</p>", css: "p { color: red; }" });
    web.unmount();
    const back = render(<WebEditorTool draft />);
    expect(code(back.container)).toBe("<p>صفحتي</p>");
  });
  it("an exam page keeps nothing: not through the tool, not through the bar", async () => {
    const r = render(<SqlEditorTool />);
    await type(r.container, "SELECT 1");
    expect(r.container.textContent).not.toContain("يُحفظ على هذا الجهاز");
    r.unmount();
    render(<StudentToolDock studentTools={{ version: 1, tools: [{ id: "sqlEditor" }, { id: "xmlEditor" }, { id: "webEditor" }] }} />);
    await click(screen.getByTestId("student-tools-button"));
    await click(screen.getByRole("button", { name: "محرّر SQL" }));
    const sql = await screen.findByTestId("tool-panel-sqlEditor", {}, { timeout: 4000 });
    await within(sql).findByText(/النتيجة — 10 صفوف/, {}, { timeout: 4000 });
    await type(sql, "SELECT 2");
    expect(localStorage.length).toBe(0);
  });
  it("a draft that is not what it should be is ignored, and a text too long is not written", () => {
    localStorage.setItem(SQL_DRAFT_KEY, "not json");
    expect(readTextDraft(SQL_DRAFT_KEY, 100)).toBeNull();
    localStorage.setItem(SQL_DRAFT_KEY, JSON.stringify({ text: "x" }));
    expect(readTextDraft(SQL_DRAFT_KEY, 100)).toBeNull();
    localStorage.setItem(SQL_DRAFT_KEY, JSON.stringify("x".repeat(101)));
    expect(readTextDraft(SQL_DRAFT_KEY, 100)).toBeNull();
    for (const bad of [null, [], "x", { html: "a" }, { html: "a", css: 5 }, { html: "a", css: "b", js: "c" }, { html: "x".repeat(101), css: "" }]) {
      localStorage.setItem(WEB_DRAFT_KEY, JSON.stringify(bad));
      expect(readFilesDraft(WEB_DRAFT_KEY, 100), JSON.stringify(bad)).toBeNull();
    }
    localStorage.clear();
    writeTextDraft(SQL_DRAFT_KEY, "x".repeat(101), 100);
    writeFilesDraft(WEB_DRAFT_KEY, { html: "x".repeat(101), css: "" }, 100);
    expect(localStorage.length).toBe(0);
    localStorage.setItem(SQL_DRAFT_KEY, JSON.stringify("SELECT 1"));
    expect(code(render(<SqlEditorTool draft />).container)).toBe("SELECT 1");
  });
});

describe("answer-risk notes", () => {
  const q = (text: string) => ({ id: "q", text });
  it("name a question that shows SQL, XML or HTML / CSS", () => {
    expect(questionRiskFor("sqlEditor", q("ما نتيجة: SELECT Name FROM Students ORDER BY Age؟"))).toBe(true);
    expect(questionRiskFor("sqlEditor", q("اكتب استعلام يعرض أسماء الطلاب"))).toBe(true);
    expect(questionRiskFor("xmlEditor", q("هل الوثيقة سليمة؟ <a><b></a></b>"))).toBe(true);
    expect(questionRiskFor("webEditor", q("كيف يظهر: <h1>مرحبا</h1>؟"))).toBe(true);
    expect(questionRiskFor("webEditor", q("ما الخاصية في CSS التي تغيّر اللون؟"))).toBe(true);
  });
  it("do not name an ordinary question", () => {
    for (const id of IDS) expect(questionRiskFor(id, q("ما عاصمة الدولة؟ Where is it? Please update and select your answer.")), id).toBe(false);
  });
  it("are listed per enabled tool for the teacher", () => {
    const exam = { sections: [{ id: "s1", questions: [{ id: "q1", text: "SELECT * FROM T" }, { id: "q2", text: "<p>نص</p>" }] }] };
    const risks = studentToolAnswerRisks(exam, { version: 1, tools: [{ id: "sqlEditor" }, { id: "webEditor" }, { id: "xmlEditor" }] });
    // (a question is named by its place in its section: the first shows SQL, the second a tag)
    expect(risks.map(r => [r.tool, r.hits.map(h => h.questionId)])).toEqual([["sqlEditor", ["0"]], ["webEditor", ["1"]], ["xmlEditor", ["1"]]]);
  });
});
