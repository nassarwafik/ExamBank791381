// @vitest-environment happy-dom
// WL-T (docs/enterprise-883589-web-languages-plan.md §16) — «قوالب جاهزة» of the tool bar's SQL, XML and HTML + CSS editors:
//   • every SQL script runs on a FRESH training database without a mistake and returns something — the groups the owner asked for
//     are there (with a parameter, compute and count, insert / update / delete …); the one marked `mistake` is refused by the
//     foreign key, and its own fix (the commented line) is accepted;
//   • every XML document is well-formed, except the one to fix, which has exactly the six mistakes it announces;
//   • every page is plain HTML that links style.css, and every theme styles every page with no note from the preview or the CSS
//     reader; nothing reaches outside the editor (no script, no url(), no @import);
//   • every title, group and note keeps its code left-to-right (the course's own guard, scripts/web-course/dsl.mjs);
//   • in the tools: a press loads the template and its result is there at once, folds the list and keeps the focus in the panel; a theme keeps the learner's page and opens
//     style.css; a page empties style.css; «تراجع» brings back what was there; a BOOK keeps the loaded text as its draft.
import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { render, cleanup, fireEvent, screen, act } from "@testing-library/react";
import SqlEditorTool from "./SqlEditorTool";
import XmlEditorTool from "./XmlEditorTool";
import WebEditorTool from "./WebEditorTool";
import { SQL_TEMPLATES } from "./webLabTemplates/sqlTemplates";
import { XML_TEMPLATES } from "./webLabTemplates/xmlTemplates";
import { CSS_THEMES, EMPTY_CSS, HTML_PAGES } from "./webLabTemplates/webTemplates";
import type { EditorTemplate } from "./webLabTemplates/types";
// the course generator's own guard (a plain .mjs script: loaded the way the course's proof test loads its units)
const { codeOutsideIsolates } = Object.values(import.meta.glob("../../scripts/web-course/dsl.mjs", { eager: true }))[0] as { codeOutsideIsolates: (text: string) => string[] };
import { freshChequeDb } from "../learning/webLab/sql/chequeDb.build";
import { runScript } from "../learning/webLab/sql/engine";
import { parseXml } from "../learning/webLab/xml/xmlParse";
import { buildPreview } from "../learning/webLab/web/webPreview";
import { runWebExercise, type WebConfig } from "../learning/webLab/web/webExercise";
import { readFilesDraft, readTextDraft, SQL_DRAFT_KEY, WEB_DRAFT_KEY } from "./webLabDrafts";

const tick = (ms = 10) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); });
const byTitle = (list: readonly EditorTemplate[], title: string) => list.find(t => t.title === title)!;
const textarea = (root: ParentNode = document) => root.querySelector("textarea.weblab-code-input") as HTMLTextAreaElement;
const pick = async (kind: string, id: string) => { await act(async () => { fireEvent.click(document.querySelector('[data-template="' + kind + ":" + id + '"]')!); }); await tick(); };

describe("the template lists", () => {
  it("each list: unique ids, a title, a one-line note and a text", () => {
    for (const list of [SQL_TEMPLATES, XML_TEMPLATES, HTML_PAGES, CSS_THEMES]) {
      expect(new Set(list.map(t => t.id)).size).toBe(list.length);
      for (const t of list) {
        expect(t.title.length, t.id).toBeGreaterThan(2);
        expect(t.note.length, t.id).toBeGreaterThan(8);
        expect(t.note.includes("\n"), t.id).toBe(false);
        expect(t.text.trim().length, t.id).toBeGreaterThan(20);
      }
    }
    expect([SQL_TEMPLATES.length, XML_TEMPLATES.length, HTML_PAGES.length, CSS_THEMES.length]).toEqual([33, 10, 7, 8]);
  });
});

describe("titles and notes are right-to-left lines: their code is kept left-to-right (WL-B, §18)", () => {
  it("no title, group or note holds code outside an isolate", () => {
    for (const t of [...SQL_TEMPLATES, ...XML_TEMPLATES, ...HTML_PAGES, ...CSS_THEMES]) for (const k of ["group", "title", "note"] as const) expect(codeOutsideIsolates(t[k]), t.id + "." + k).toEqual([]);
    expect(SQL_TEMPLATES.find(t => t.id === "param-village")!.note).toBe("غيّر قيمة \u2066@village\u2069 وشاهد النتيجة تتغيّر.");
  });
});

describe("SQL: every script runs on the training database", () => {
  it("the groups the owner asked for are there", () => {
    expect([...new Set(SQL_TEMPLATES.map(t => t.group))]).toEqual(["استعلام وعرض", "حساب وعدّ", "ربط جداول", "مع بارامتر (متغيّر)", "إضافة وتعديل وحذف", "إنشاء جدول"]);
    const words = (g: string) => SQL_TEMPLATES.filter(t => t.group === g).map(t => t.text).join("\n");
    for (const verb of ["INSERT INTO", "UPDATE", "DELETE FROM"]) expect(words("إضافة وتعديل وحذف"), verb).toContain(verb);
    expect(SQL_TEMPLATES.filter(t => t.group === "مع بارامتر (متغيّر)").every(t => t.text.includes("DECLARE @"))).toBe(true);
    expect(words("حساب وعدّ")).toMatch(/COUNT\(\*\)[\s\S]*WHERE/);
  });
  it("each one, on a fresh copy, without a mistake — and it returns something", () => {
    for (const t of SQL_TEMPLATES.filter(t => !t.mistake)) {
      const r = runScript(freshChequeDb(), t.text);
      expect(r.error, t.id + ": " + r.error?.message).toBeUndefined();
      expect(r.results.some(x => x.kind === "rows" && x.rows.length > 0), t.id + " shows rows").toBe(true);
    }
  });
  it("a change shows what it changed: INSERT, UPDATE and DELETE each touch at least one row", () => {
    for (const id of ["insert-bank", "insert-person", "update", "update-param", "delete"]) {
      const r = runScript(freshChequeDb(), SQL_TEMPLATES.find(t => t.id === id)!.text);
      expect(r.results.some(x => x.kind === "changed" && x.count > 0), id).toBe(true);
    }
  });
  it("the one marked `mistake` is refused by the foreign key, and its own commented fix is accepted", () => {
    const t = SQL_TEMPLATES.find(t => t.mistake)!;
    expect(SQL_TEMPLATES.filter(x => x.mistake).map(x => x.id)).toEqual(["delete-fk"]);
    const refused = runScript(freshChequeDb(), t.text);
    expect(refused.error?.message).toContain("المفتاح الأجنبي");
    const fixed = runScript(freshChequeDb(), t.text.replace("-- DELETE FROM cheque", "DELETE FROM cheque"));
    expect(fixed.error).toBeUndefined();
    expect(fixed.results.map(x => x.kind)).toEqual(["changed", "changed"]);
  });
});

describe("XML: every example is well-formed; the one to fix has exactly its six mistakes", () => {
  it("each example", () => {
    for (const t of XML_TEMPLATES.filter(t => !t.mistake)) { const r = parseXml(t.text); expect(r.ok, t.id + (r.ok ? "" : ": " + r.error.message)).toBe(true); }
    expect([...new Set(XML_TEMPLATES.map(t => t.group))]).toEqual(["قوائم سجلّات (تظهر جدولًا أيضًا)", "أشكال مختلفة", "للتصحيح"]);
  });
  it("fixing the six mistakes one by one: a different message each time, then well-formed", () => {
    const broken = XML_TEMPLATES.find(t => t.mistake)!;
    expect(broken.note).toContain("ستة أخطاء");
    const fixes: [string, string][] = [["id=S01", 'id="S01"'], ["</name>", "</Name>"], ["جنى & ريم", "جنى &amp; ريم"], ["<Age>17\n", "<Age>17</Age>\n"], ["<2Student id=\"S03\">", "<Student id=\"S03\">"], ["</2Student>", "</Student>"], ["</Students>\n<Teachers/>", "</Students>"]];
    let text = broken.text;
    const messages: string[] = [];
    for (const [from, to] of fixes) {
      const r = parseXml(text);
      expect(r.ok, "still broken before «" + from + "»").toBe(false);
      if (!r.ok) messages.push(r.error.message);
      expect(text.includes(from), from).toBe(true);
      text = text.replace(from, to);
    }
    expect(parseXml(text).ok).toBe(true);
    // seven replacements, six mistakes: the element named «2Student» is one mistake (its opening tag is the one reported)
    expect(new Set(messages).size).toBe(7);
  });
});

describe("HTML + CSS: plain pages, and themes that fit every page", () => {
  const config: WebConfig = { mode: "example", hints: [], goals: [], fragment: false, height: 300, html: "", css: "" };
  const notes = (html: string, css: string) => [...runWebExercise(config, { html, css }).notes, ...buildPreview({ html, css }).notes];
  it("every page is plain HTML that links style.css, and gives no note", () => {
    for (const p of HTML_PAGES) {
      expect(p.text, p.id).toContain('<link rel="stylesheet" href="style.css">');
      expect(/<style|style="|<script/i.test(p.text), p.id + ": no styling, no script").toBe(false);
      expect(notes(p.text, EMPTY_CSS), p.id).toEqual([]);
    }
  });
  it("every theme on every page: no note from the preview or the CSS reader, and the rules reach the frame", () => {
    for (const t of CSS_THEMES) {
      expect(/url\(|@import|expression\(/i.test(t.text), t.id + ": nothing outside the editor").toBe(false);
      for (const p of HTML_PAGES) {
        expect(notes(p.text, t.text), t.id + " on " + p.id).toEqual([]);
        expect(buildPreview({ html: p.text, css: t.text }).srcdoc, t.id).toContain(t.text.split("\n")[0]);
      }
    }
  });
});

describe("in the tools", () => {
  it("SQL: a press loads the script and its result is there at once; «تراجع» brings back what was there", async () => {
    render(<SqlEditorTool />);
    expect(screen.getByTestId("weblab-templates").querySelector("summary")!.textContent).toBe("قوالب ChequeDB الجاهزة (33)");
    await act(async () => { fireEvent.change(textarea(), { target: { value: "SELECT bankName FROM Banks" } }); });
    const list = screen.getByTestId("weblab-templates") as HTMLDetailsElement, heading = list.querySelector("summary")!;
    list.open = true;
    await pick("sql", "count-where");
    expect(list.open).toBe(false);                    // folded: on a phone the list would cover the result
    expect(document.activeElement).toBe(heading);     // the focus stays in the tool's panel (Escape still closes it)
    expect(textarea().value).toBe(byTitle(SQL_TEMPLATES, "عدد السجلات التي تحقّق شرطًا").text);
    const cells = [...document.querySelectorAll(".weblab-grid tbody td")].map(td => td.textContent);
    expect(cells.at(-1)).toMatch(/^\d+$/);
    expect(screen.getByRole("status").textContent).toContain("حُمّل «عدد السجلات التي تحقّق شرطًا» في المحرّر.");
    const undo = screen.getByRole("button", { name: "تراجع" });
    undo.focus();                                     // a keyboard user is on «تراجع» when pressing it
    await act(async () => { fireEvent.click(undo); });
    await tick();
    expect(textarea().value).toBe("SELECT bankName FROM Banks");
    expect(screen.queryByRole("status")).toBeNull();
    expect(document.activeElement).toBe(heading);     // «تراجع» is gone: the focus is not dropped to the page
  });
  it("SQL in a BOOK: the loaded script is the draft; in an exam nothing is kept", async () => {
    render(<SqlEditorTool draft />);
    await pick("sql", "param-village");
    expect(readTextDraft(SQL_DRAFT_KEY, 100000)).toBe(SQL_TEMPLATES.find(t => t.id === "param-village")!.text);
    cleanup();
    render(<SqlEditorTool draft />);
    expect(textarea().value).toContain("DECLARE @village");
    cleanup(); localStorage.clear();
    render(<SqlEditorTool />);
    await pick("sql", "delete");
    expect(localStorage.length).toBe(0);
  });
  it("XML: an example is well-formed at once; the document to fix says its first mistake", async () => {
    render(<XmlEditorTool />);
    await pick("xml", "library");
    expect(document.querySelector(".weblab-ok")!.textContent).toContain("الوثيقة سليمة");
    await pick("xml", "broken");
    expect(screen.getByRole("alert").textContent).toContain("السطر 4");
    expect(document.querySelector(".stt-tpl-flag")).not.toBeNull();
  });
  it("HTML + CSS: a theme keeps the learner's page and opens style.css; a page empties style.css; «تراجع» brings both back", async () => {
    render(<WebEditorTool draft />);
    const mine = "<!DOCTYPE html><html><head><link rel=\"stylesheet\" href=\"style.css\"></head><body><h1>صفحتي أنا</h1></body></html>";
    await act(async () => { fireEvent.change(textarea(), { target: { value: mine } }); });
    await pick("css", "dark");
    const dark = byTitle(CSS_THEMES, "ليلي داكن").text;
    expect(textarea().value).toBe(dark);                                                  // style.css is open, with the theme
    expect(screen.getByRole("button", { name: "style.css" }).getAttribute("aria-pressed")).toBe("true");
    const frame = () => document.querySelector("iframe.weblab-frame")!.getAttribute("srcdoc")!;
    expect(frame()).toContain("صفحتي أنا");
    expect(frame()).toContain("#121826");                                                 // the page, styled at once
    expect(readFilesDraft(WEB_DRAFT_KEY, 100000)).toEqual({ html: mine, css: dark });
    await pick("page", "form");
    expect(textarea().value).toBe(byTitle(HTML_PAGES, "نموذج تسجيل").text);              // index.html is open, with the page
    expect(readFilesDraft(WEB_DRAFT_KEY, 100000)).toEqual({ html: byTitle(HTML_PAGES, "نموذج تسجيل").text, css: EMPTY_CSS });
    expect(frame()).not.toContain("#121826");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "تراجع" })); });
    await tick();
    expect(readFilesDraft(WEB_DRAFT_KEY, 100000)).toEqual({ html: mine, css: dark });
    expect(frame()).toContain("صفحتي أنا");
  });
});
