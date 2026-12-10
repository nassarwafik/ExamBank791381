// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { readLabTrace } from "./labTrace";
import { getEditorEngineLoader, setEditorEngineLoader, type EditorEngine, type EditorEngineLoader } from "../coding/editor/editorEngine";
import type { Completer } from "../coding/editor/completion";
import { DEFAULT_STUDIO_PREFS, normalizeStudioPrefs, resetStudioPrefsForTests, STUDIO_PREFS_KEY } from "./csharpStudioPrefs";
import { studioEngineLoader } from "./studioEngineLoader";
import { bookDeviceRunner, plainDeviceRunner, readLabComplete } from "./deviceCSharpLab";
import type CodingEditorType from "../coding/CodingEditor";

// L4 (docs/enterprise-csharp-lab-live-plan.md §3; owner decisions 2026-12-10) — completion in the C# studio:
//   • only where the runner completes (the on-device lab, where the visual run is), only in the studio, off at first, turned on in «عرض»;
//   • the studio's own engine (the one with Monaco's suggest list) is asked for there and nowhere else;
//   • the compiler is asked about the WHOLE program (every file, the open one as typed), at the program's line of the caret;
//   • the lab's answer is read strictly.

type EditorProps = ComponentProps<typeof CodingEditorType>;
const seen: EditorProps[] = [];
vi.mock("../coding/CodingEditor", async importOriginal => {
  const real = (await importOriginal<{ default: typeof CodingEditorType }>()).default;
  return { default: (p: EditorProps) => { seen.push(p); return real(p); } };
});

const KEY = CSHARP_DRAFT_PREFIX + "l4";
beforeEach(() => { seen.length = 0; setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const runner = (over: Record<string, unknown> = {}) => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
  complete: vi.fn(async () => [{ label: "WriteLine", kind: "method" as const, detail: "void Console.WriteLine()" }]),
  ...over,
});
const last = () => seen[seen.length - 1];
const openView = () => { fireEvent.click(screen.getByRole("button", { name: /^عرض/ })); return screen.getByRole("menu", { name: "خيارات العرض" }); };
const COMPLETION = "الإكمال التلقائي";
const menu = () => screen.queryByRole("menu", { name: "خيارات العرض" }) ?? openView();
const turnOn = () => fireEvent.click(within(menu()).getByRole("menuitemcheckbox", { name: new RegExp(COMPLETION) }));   // on, or off again
/** With the rich editor: the menu opened first (outside act, so it is there), then the switch clicked inside act. */
const toggleRich = async () => { const m = menu(); await act(async () => { fireEvent.click(within(m).getByRole("menuitemcheckbox", { name: new RegExp(COMPLETION) })); }); };

describe("L4 — where completion is offered", () => {
  it("the studio with a completing runner: the studio's engine is asked for, completion off at first; «عرض» turns it on, kept on the device", () => {
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    expect(last().engineLoader).toBe(studioEngineLoader);
    expect(last().complete).toBeNull();
    const item = within(openView()).getByRole("menuitemcheckbox", { name: new RegExp(COMPLETION) });
    expect(item.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(item);
    expect(typeof last().complete).toBe("function");
    expect(normalizeStudioPrefs(JSON.parse(localStorage.getItem(STUDIO_PREFS_KEY)!)).completion).toBe(true);
    fireEvent.click(within(screen.getByRole("menu", { name: "خيارات العرض" })).getByRole("menuitemcheckbox", { name: new RegExp(COMPLETION) }));
    expect(last().complete).toBeNull();
    expect(DEFAULT_STUDIO_PREFS.completion).toBe(false);
  });
  it("PIN: no completing runner, not the studio, or write only (an exam): no studio engine, no completer, no menu item", () => {
    const none = runner(); delete (none as Record<string, unknown>).complete;
    render(<CSharpEditorTool runner={none} full draftKey={KEY} />);
    expect(last().engineLoader).toBeUndefined();
    expect(last()).not.toHaveProperty("complete");
    expect(within(openView()).queryByRole("menuitemcheckbox", { name: new RegExp(COMPLETION) })).toBeNull();
    cleanup(); seen.length = 0;
    render(<CSharpEditorTool runner={runner()} draftKey={KEY} />);       // the tool bar's small editor: not the studio
    expect(seen.every(p => p.engineLoader === undefined && !("complete" in p))).toBe(true);
    cleanup(); seen.length = 0;
    render(<CSharpEditorTool />);                                          // write only
    expect(seen.every(p => p.engineLoader === undefined && !("complete" in p))).toBe(true);
  });
  it("the runners: the offline lab page's completes; the book's only where its visual run is", () => {
    expect(typeof plainDeviceRunner().complete).toBe("function");
    expect(typeof bookDeviceRunner("c1", {}, { visual: true }).complete).toBe("function");
    expect(bookDeviceRunner("c1", {}).complete).toBeUndefined();
  });
  it("the editor takes the studio's engine only when given it, and only where the rich editor may load", () => {
    const own: EditorEngineLoader = async () => ({ kind: "own" } as EditorEngine);
    setEditorEngineLoader(undefined);
    expect(getEditorEngineLoader(own)).toBeNull();                       // happy-dom lays nothing out: the native editor, whatever is given
    // a desktop browser: layout, no narrow screen, no touch-only pointer
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
    if (typeof ResizeObserver !== "function") vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(10);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(10);
    expect(getEditorEngineLoader(own)).toBe(own);
    const exam = getEditorEngineLoader();
    expect(exam).not.toBeNull();
    expect(exam).not.toBe(own);
    vi.unstubAllGlobals();
  });
});

describe("L4 — what the compiler is asked", () => {
  const fakeEngine = (completers: (Completer | null)[]): EditorEngine => ({ kind: "fake", create(host, o) {
    host.appendChild(document.createElement("textarea"));
    let value = o.value;
    return { getValue: () => value, setValue(v: string) { value = v; }, setLanguage() {}, setReadOnly() {}, setLabel() {}, setInvalid() {}, focus() {}, hasFocus: () => false,
      setCursorOffset() {}, getCursorOffset: () => 0, layout() {}, dispose() {}, setCompleter(c: Completer | null) { completers.push(c); } } as never;
  } });
  it("the rich editor is given the completer when it is turned on, and null when it is turned off", async () => {
    const completers: (Completer | null)[] = [];
    setEditorEngineLoader(() => Promise.resolve(fakeEngine(completers)));
    render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
    await waitFor(() => expect(screen.getByTestId("code-rich-host")).toBeTruthy());
    expect(completers).toEqual([]);   // off at first: the engine starts as an exam's does, nothing to give
    await toggleRich();
    expect(typeof completers.at(-1)).toBe("function");
    await toggleRich();
    expect(completers.at(-1)).toBeNull();
  });
  it("one file: the text as typed, the caret's line and column", async () => {
    const r = runner();
    render(<CSharpEditorTool runner={r} full draftKey={KEY} />);
    turnOn();
    const got = await last().complete!(3, 17, "class P { void M() { System.Console. } }");
    expect(r.complete).toHaveBeenCalledWith("class P { void M() { System.Console. } }", 3, 17);
    expect(got).toEqual([{ label: "WriteLine", kind: "method", detail: "void Console.WriteLine()" }]);
  });
  it("several files: the whole program, the open file as typed, the line mapped into the program; a lab failure offers nothing", async () => {
    const r = runner();
    render(<CSharpEditorTool runner={r} full draftKey={KEY} />);
    turnOn();
    fireEvent.click(screen.getByRole("button", { name: "أضف ملفًا" }));
    fireEvent.click(within(screen.getByRole("menu", { name: "نوع الملف الجديد" })).getByRole("menuitem", { name: "صنف (class)" }));
    fireEvent.keyDown(screen.getByRole("textbox", { name: "اسم الملف الجديد (صنف (class))" }), { key: "Enter" });
    const typed = "public class Class1\n{\n    public string Name;\n    void M() { Name. }\n}\n";
    await last().complete!(4, 22, typed);
    const [source, line, column] = r.complete.mock.calls[0] as unknown as [string, number, number];
    expect(source).toContain("public class Program");
    expect(source.split("\n")[line - 1]).toBe("    void M() { Name. }");
    expect(column).toBe(22);
    r.complete.mockRejectedValueOnce(new Error("lab"));
    expect(await last().complete!(4, 22, typed)).toBeNull();
  });
});

describe("L4 — the lab's answer, read strictly", () => {
  it("names with known kinds are read; anything else is left out or is no answer", () => {
    expect(readLabComplete({ status: "success", items: [{ label: "Name", kind: "field", detail: "string" }, { label: "@class", kind: "local" }, { label: "اسم", kind: "local", detail: "int" }] }))
      .toEqual([{ label: "Name", kind: "field", detail: "string" }, { label: "@class", kind: "local", detail: "" }, { label: "اسم", kind: "local", detail: "int" }]);
    expect(readLabComplete({ status: "success", items: [{ label: "a b", kind: "local" }, { label: "<script>", kind: "local" }, { label: "x", kind: "keyword" }, { label: "9x", kind: "local" }, null, [], "x"] })).toEqual([]);
    expect(readLabComplete({ status: "success", items: [{ label: "x", kind: "local", detail: "d".repeat(500) }] })![0].detail).toHaveLength(200);
    expect(readLabComplete({ status: "success", items: Array.from({ length: 400 }, (_, i) => ({ label: "n" + i, kind: "local" })) })).toHaveLength(300);
    for (const bad of [null, [], "x", { status: "compile-error", items: [] }, { status: "success" }, { status: "success", items: {} }]) expect(readLabComplete(bad)).toBeNull();
  });
});
