// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX, writeDraft } from "./csharpDrafts";
import { joinProject } from "./csharpProject";
import { readLabTrace } from "./labTrace";
import { hitParts, quickOpen, searchProject, SEARCH_HITS_MAX, SEARCH_LINE_MAX, SEARCH_QUERY_MAX } from "./csharpSearch";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";
import { resetStudioPrefsForTests } from "./csharpStudioPrefs";

// CE12 (docs/enterprise-csharp-editor-review-ce.md §22; owner request 2026-12-10, improvement 6) — in the C# studio:
//   1. «بحث» (Ctrl+Shift+F): the typed text in EVERY file, each match a button that opens its file with the caret on it;
//   2. quick open (Ctrl+P): a file chosen by typing part of its name.
// Only in the studio (never an exam's editor: no runner there, so no studio); nothing is sent.

const KEY = CSHARP_DRAFT_PREFIX + "ce12";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const runner = () => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
});
const files = [
  { name: "Program.cs", source: "using System;\n\npublic class Program\n{\n    public static void Main()\n    {\n        var s = new Student(\"Ali\");\n        Console.WriteLine(s.Name);\n    }\n}\n" },
  { name: "Student.cs", source: "public class Student\n{\n    public string Name;\n    public Student(string name) { Name = name; }\n}\n" },
  { name: "Course.cs", source: "public class Course\n{\n    public Student[] Students = new Student[0];\n}\n" },
];
const project = () => {
  expect(writeDraft(KEY, { source: joinProject(files).source, stdin: "", files }, false)).toBe(true);
  render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
};
const tabs = () => within(screen.getByRole("tablist", { name: "ملفات البرنامج" })).getAllByRole("tab");
const openTab = () => tabs().find(t => t.getAttribute("aria-selected") === "true")?.textContent;
const tool = () => screen.getByTestId("csharp-editor-tool");
const searchBox = () => screen.getByRole("searchbox", { name: "ابحث في ملفات البرنامج" }) as HTMLInputElement;
const count = () => screen.getByTestId("csharp-search-count").textContent;

describe("CE12 — searchProject (pure)", () => {
  it("every match in every file, in tab order, line and column 1-based; case ignored unless asked; whole words when asked", () => {
    const r = searchProject(files, "student");
    expect(r.total).toBe(6);
    expect(r.files).toBe(3);
    const at = (file: number, line: number, word: string, nth = 0) => {
      const text = files[file].source.split("\n")[line - 1];
      let c = -1;
      for (let k = 0; k <= nth; k++) c = text.indexOf(word, c + 1);
      return [file, line, c + 1];
    };
    expect(r.hits.map(h => [h.file, h.line, h.column])).toEqual([
      at(0, 7, "Student"), at(1, 1, "Student"), at(1, 4, "Student"), at(2, 3, "Student"), at(2, 3, "Student", 1), at(2, 3, "Student", 2)]);
    expect(r.hits.every(h => h.length === 7)).toBe(true);
    expect(searchProject(files, "Student", { caseSensitive: true }).total).toBe(6);
    expect(searchProject(files, "student", { caseSensitive: true }).total).toBe(0);
    expect(searchProject(files, "Student", { wholeWord: true }).total).toBe(5);   // not «Students»
    expect(searchProject(files, "Name", { wholeWord: true, caseSensitive: true }).hits.map(h => [h.file, h.line])).toEqual([[0, 8], [1, 3], [1, 4]]);
    expect(searchProject(files, "name", { wholeWord: true }).total).toBe(5);
    expect(searchProject(files, "name", { caseSensitive: true }).total).toBe(2);
  });
  it("literal text (never a pattern); nothing for an empty, a too long or a two-line query; overlapping matches counted once each step", () => {
    expect(searchProject(files, "[0]").total).toBe(1);
    expect(searchProject(files, ".").total).toBeGreaterThan(0);
    expect(searchProject(files, "").total).toBe(0);
    expect(searchProject(files, "a\nb").total).toBe(0);
    expect(searchProject(files, "x".repeat(SEARCH_QUERY_MAX + 1)).total).toBe(0);
    expect(searchProject([{ name: "A.cs", source: "aaaa" }], "aa").total).toBe(2);
  });
  it("at most SEARCH_HITS_MAX listed; the count says them all", () => {
    const big = [{ name: "A.cs", source: "x;\n".repeat(SEARCH_HITS_MAX + 50) }];
    const r = searchProject(big, "x");
    expect(r.hits).toHaveLength(SEARCH_HITS_MAX);
    expect(r.total).toBe(SEARCH_HITS_MAX + 50);
    expect(r.clipped).toBe(true);
  });
  it("hitParts: the match between its line's text, leading spaces dropped, a long line cut around the match", () => {
    expect(hitParts({ file: 0, line: 1, column: 9, length: 3, text: "        var x = 1;" })).toEqual({ before: "", match: "var", after: " x = 1;" });
    const long = "a".repeat(300) + "MATCH" + "b".repeat(300);
    const p = hitParts({ file: 0, line: 1, column: 301, length: 5, text: long });
    expect(p.match).toBe("MATCH");
    expect(p.before.startsWith("…")).toBe(true);
    expect(p.after.endsWith("…")).toBe(true);
    expect((p.before + p.match + p.after).length).toBeLessThanOrEqual(SEARCH_LINE_MAX + 2);
  });
  it("quickOpen: a name that starts with it, then one that holds it, then letters in order (fewer gaps first); tab order on ties", () => {
    const fs = ["Program.cs", "Student.cs", "Course.cs", "StudentList.cs", "Stack.cs"].map(name => ({ name, source: "" }));
    expect(quickOpen(fs, "")).toEqual([0, 1, 2, 3, 4]);
    expect(quickOpen(fs, "stu")).toEqual([1, 3]);
    expect(quickOpen(fs, "list")).toEqual([3]);
    expect(quickOpen(fs, "STK")).toEqual([4]);
    expect(quickOpen(fs, "sc")).toEqual([1, 2, 3, 4]);   // letters apart, one gap each: tab order
    expect(quickOpen(fs, "zz")).toEqual([]);
    expect(quickOpen(fs, "s")).toEqual([1, 3, 4, 0, 2]);   // starts with «s» first (tab order), then holds «s»
  });
});

describe("CE12 — «بحث» in the studio", () => {
  it("Ctrl+Shift+F opens the panel with its box focused; the matches grouped by file; a match opens its file with the caret on it", async () => {
    project();
    expect(screen.queryByTestId("csharp-pane-search")?.hidden).toBe(true);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "كود C# — Program.cs" }), { key: "F", code: "KeyF", ctrlKey: true, shiftKey: true });
    expect(screen.getByTestId("csharp-pane-search").hidden).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(searchBox()));
    expect(count()).toContain("اكتب ما تبحث عنه");
    fireEvent.change(searchBox(), { target: { value: "Student" } });
    expect(count()).toBe("النتائج: 6، في 3 ملفات.");
    const results = screen.getByTestId("csharp-search-results");
    expect([...results.querySelectorAll(".stt-cs-hits-name bdi")].map(b => b.textContent)).toEqual(["Program.cs", "Student.cs", "Course.cs"]);
    expect(results.querySelectorAll("mark")).toHaveLength(6);
    fireEvent.click(within(results).getAllByRole("button", { name: /^Course\.cs، السطر 3،/ })[2]);
    expect(openTab()).toBe("Course.cs");
    const ta = screen.getByRole("textbox", { name: "كود C# — Course.cs" }) as HTMLTextAreaElement;
    await waitFor(() => expect(ta.selectionStart).toBe(ta.value.indexOf("new Student") + 4));
    expect(screen.getByTestId("csharp-where").textContent).toContain("Course.cs");
  });
  it("Aa and whole word narrow the matches; Enter in the box goes to the first; none found is said", async () => {
    project();
    fireEvent.click(screen.getByTestId("csharp-rail-search"));
    fireEvent.change(searchBox(), { target: { value: "name" } });
    const all = count();
    fireEvent.click(screen.getByRole("button", { name: "مطابقة حالة الأحرف" }));
    expect(screen.getByRole("button", { name: "مطابقة حالة الأحرف" }).getAttribute("aria-pressed")).toBe("true");
    expect(count()).not.toBe(all);
    fireEvent.click(screen.getByRole("button", { name: "كلمة كاملة فقط" }));
    expect(count()).toBe("النتائج: 2، في ملف واحد.");   // «string name» and «= name»
    fireEvent.keyDown(searchBox(), { key: "Enter" });
    expect(openTab()).toBe("Student.cs");
    fireEvent.change(searchBox(), { target: { value: "Nothing here" } });
    expect(count()).toBe("لا نتائج.");
    expect(screen.queryByTestId("csharp-search-results")).toBeNull();
  });
  it("searches the text as typed now (not the saved draft); an Arabic keyboard layout's Ctrl+Shift+F works by the key's place", () => {
    project();
    fireEvent.change(screen.getByRole("textbox", { name: "كود C# — Program.cs" }), { target: { value: "class Program { static void Main() { Zebra(); } }" } });
    fireEvent.keyDown(tool(), { key: "ب", code: "KeyF", ctrlKey: true, shiftKey: true });
    expect(screen.getByTestId("csharp-pane-search").hidden).toBe(false);
    fireEvent.change(searchBox(), { target: { value: "zebra" } });
    expect(count()).toBe("النتائج: 1، في ملف واحد.");
  });
});

describe("CE12 — quick open (Ctrl+P)", () => {
  it("Ctrl+P opens the box; typing narrows the files; arrows and Enter open one; Esc closes; the browser's print is not opened", async () => {
    project();
    const ev = new KeyboardEvent("keydown", { key: "p", code: "KeyP", ctrlKey: true, bubbles: true, cancelable: true });
    screen.getByRole("textbox", { name: "كود C# — Program.cs" }).dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    const box = await screen.findByRole("combobox", { name: "اكتب جزءًا من اسم الملف" });
    expect(within(screen.getByRole("listbox")).getAllByRole("option").map(o => o.textContent)).toEqual(["Program.cs", "Student.cs", "Course.cs"]);
    fireEvent.change(box, { target: { value: "c" } });
    expect(within(screen.getByRole("listbox")).getAllByRole("option").map(o => o.textContent)).toEqual(["Course.cs", "Program.cs", "Student.cs"]);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(within(screen.getByRole("listbox")).getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(box, { key: "ArrowUp" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(openTab()).toBe("Course.cs");
    expect(screen.queryByTestId("csharp-quick")).toBeNull();
    fireEvent.click(screen.getByTestId("csharp-quick-open"));
    fireEvent.keyDown(screen.getByRole("combobox", { name: "اكتب جزءًا من اسم الملف" }), { key: "Escape" });
    expect(screen.queryByTestId("csharp-quick")).toBeNull();
    expect(openTab()).toBe("Course.cs");
  });
  it("a click on a file opens it; nothing matching is said", () => {
    project();
    fireEvent.click(screen.getByTestId("csharp-quick-open"));
    fireEvent.change(screen.getByRole("combobox", { name: "اكتب جزءًا من اسم الملف" }), { target: { value: "zz" } });
    expect(screen.getByText("لا ملف بهذا الاسم.")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "اكتب جزءًا من اسم الملف" }), { target: { value: "stud" } });
    fireEvent.click(screen.getByRole("option", { name: "Student.cs" }));
    expect(openTab()).toBe("Student.cs");
  });
});

describe("CE12 — never outside the studio", () => {
  it("the stacked editor (no full screen) and a write-only editor (an exam's tool bar): no «بحث», and Ctrl+Shift+F / Ctrl+P are left alone", () => {
    for (const ui of [<CSharpEditorTool runner={runner()} draftKey={KEY} />, <CSharpEditorTool full />, <CSharpEditorTool />]) {
      const { unmount } = render(ui);
      expect(screen.queryByTestId("csharp-rail-search")).toBeNull();
      const ev = new KeyboardEvent("keydown", { key: "p", code: "KeyP", ctrlKey: true, bubbles: true, cancelable: true });
      screen.getByRole("textbox", { name: "كود C#" }).dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
      expect(screen.queryByTestId("csharp-quick")).toBeNull();
      unmount();
    }
  });
});
