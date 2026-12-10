// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import { CSHARP_DRAFT_PREFIX } from "./csharpDrafts";
import { readLabTrace } from "./labTrace";
import { setEditorEngineLoader, type EditorEngine } from "../coding/editor/editorEngine";
import { editorPreferenceOptions } from "../coding/editor/editorOptions";
import { DEFAULT_EDITOR_PREFERENCES, type EditorPreferences } from "../coding/workspace/editorPreferences";
import { DEFAULT_STUDIO_PREFS, normalizeStudioPrefs, resetStudioPrefsForTests, STUDIO_PREFS_KEY } from "./csharpStudioPrefs";

// CE11c (docs/enterprise-csharp-editor-review-ce.md §21; owner request 2026-12-10, item 4) — the studio's «عرض» menu: long lines
// wrapped, the minimap, spaces and tabs shown. Kept on the device with the font and its size; presentation only.

const KEY = CSHARP_DRAFT_PREFIX + "ce11c";
beforeEach(() => { setEditorEngineLoader(null); resetStudioPrefsForTests(); });
afterEach(() => { cleanup(); setEditorEngineLoader(undefined); localStorage.clear(); resetStudioPrefsForTests(); vi.restoreAllMocks(); });

const runner = () => ({
  where: "device" as const,
  available: async () => true,
  run: vi.fn(async () => ({ status: "success" as const, stdout: "ok\n", stderr: "" })),
  trace: vi.fn(async (source: string, stdin: string) => readLabTrace({ status: "success", stdout: "", stderr: "", steps: [] }, source, stdin)),
});
const studio = () => render(<CSharpEditorTool runner={runner()} full draftKey={KEY} />);
const openView = () => { fireEvent.click(screen.getByRole("button", { name: /^عرض/ })); return screen.getByRole("menu", { name: "خيارات العرض" }); };
const option = (menu: HTMLElement, name: string) => within(menu).getByRole("menuitemcheckbox", { name: new RegExp(name) });

describe("CE11c — the studio's view options", () => {
  it("the menu: three check boxes, off at first; a click turns one on and the menu stays open; Esc closes it and the button has the focus", () => {
    studio();
    const button = screen.getByRole("button", { name: /^عرض/ });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    const menu = openView();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const items = within(menu).getAllByRole("menuitemcheckbox");
    expect(items.map(i => i.textContent)).toEqual(["التفاف الأسطر الطويلة", "الخريطة المصغّرة", "إظهار المسافات"]);
    expect(items.map(i => i.getAttribute("aria-checked"))).toEqual(["false", "false", "false"]);
    expect(document.activeElement).toBe(items[0]);
    fireEvent.click(items[1]);
    expect(screen.getByRole("menu", { name: "خيارات العرض" })).toBeTruthy();
    expect(option(screen.getByRole("menu", { name: "خيارات العرض" }), "الخريطة").getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(screen.getByRole("menu", { name: "خيارات العرض" }), { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "خيارات العرض" })).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("long lines wrapped in the editor; kept on the device (a new studio opens with them); turned off again", () => {
    studio();
    const code = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
    expect(code().getAttribute("wrap")).toBe("off");
    fireEvent.click(option(openView(), "التفاف"));
    expect(code().getAttribute("wrap")).toBe("soft");
    expect(JSON.parse(localStorage.getItem(STUDIO_PREFS_KEY)!)).toMatchObject({ wordWrap: true, minimap: false, whitespace: false });
    const kept = localStorage.getItem(STUDIO_PREFS_KEY)!;            // a new page: the memory forgotten, the device's storage kept
    cleanup(); resetStudioPrefsForTests(); localStorage.setItem(STUDIO_PREFS_KEY, kept);
    studio();
    expect(code().getAttribute("wrap")).toBe("soft");
    fireEvent.click(option(openView(), "التفاف"));
    expect(code().getAttribute("wrap")).toBe("off");
  });

  it("the rich editor is given the three choices, and given them back when they are turned off", async () => {
    const seen: EditorPreferences[] = [];
    const engine: EditorEngine = { kind: "fake", create(host, o) {
      host.appendChild(document.createElement("textarea"));
      let value = o.value;
      return { getValue: () => value, setValue(v: string) { value = v; }, setLanguage() {}, setReadOnly() {}, setLabel() {}, setInvalid() {}, focus() {}, hasFocus: () => false,
        setCursorOffset() {}, getCursorOffset: () => 0, layout() {}, dispose() {}, setPreferences(p: EditorPreferences) { seen.push(p); } } as never;
    } };
    setEditorEngineLoader(() => Promise.resolve(engine));
    studio();
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(seen.at(-1)).toMatchObject({ wordWrap: false, minimap: false, renderWhitespace: false });
    const menu = openView();
    await act(async () => { fireEvent.click(option(menu, "التفاف")); });
    await act(async () => { fireEvent.click(option(screen.getByRole("menu", { name: "خيارات العرض" }), "الخريطة")); });
    await act(async () => { fireEvent.click(option(screen.getByRole("menu", { name: "خيارات العرض" }), "المسافات")); });
    expect(seen.at(-1)).toMatchObject({ wordWrap: true, minimap: true, renderWhitespace: true });
    await act(async () => { fireEvent.click(option(screen.getByRole("menu", { name: "خيارات العرض" }), "المسافات")); });
    expect(seen.at(-1)).toMatchObject({ wordWrap: true, minimap: true, renderWhitespace: false });
  });

  it("the editor's options: spaces shown or hidden only when the studio says so; every other editor as before", () => {
    expect(editorPreferenceOptions(DEFAULT_EDITOR_PREFERENCES)).not.toHaveProperty("renderWhitespace");
    expect(editorPreferenceOptions({ ...DEFAULT_EDITOR_PREFERENCES, renderWhitespace: true }).renderWhitespace).toBe("all");
    expect(editorPreferenceOptions({ ...DEFAULT_EDITOR_PREFERENCES, renderWhitespace: false }).renderWhitespace).toBe("none");
    expect(editorPreferenceOptions({ ...DEFAULT_EDITOR_PREFERENCES, wordWrap: true, minimap: true })).toMatchObject({ wordWrap: "on", minimap: { enabled: true } });
  });

  it("stored values are checked: anything but true / false is the default (off)", () => {
    expect(normalizeStudioPrefs({ wordWrap: "yes", minimap: 1, whitespace: null })).toMatchObject({ wordWrap: false, minimap: false, whitespace: false });
    expect(normalizeStudioPrefs({ wordWrap: true, minimap: true, whitespace: true })).toMatchObject({ wordWrap: true, minimap: true, whitespace: true });
    expect(DEFAULT_STUDIO_PREFS).toMatchObject({ wordWrap: false, minimap: false, whitespace: false });
  });
});
