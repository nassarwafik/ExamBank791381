// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import CSharpEditorTool from "./CSharpEditorTool";
import type { CSharpToolRunner } from "./csharpToolRun";
import { followLines } from "./breakpointLines";
import { setEditorEngineLoader } from "../coding/editor/editorEngine";

// CE8b (docs/enterprise-csharp-editor-review-ce.md §18) — a breakpoint follows its line of code when the program is edited (before
// CE8b it stayed on its NUMBER, so a line added above moved it onto another statement).

const S = (...n: number[]) => new Set(n);
const P = ["a", "b", "c", "d", "e"].join("\n");

describe("CE8b — followLines", () => {
  it("a line added or removed above: the breakpoints below move with their lines; above, they stay", () => {
    expect([...followLines(P, ["a", "NEW", "b", "c", "d", "e"].join("\n"), S(1, 3, 5))]).toEqual([1, 4, 6]);
    expect([...followLines(P, ["a", "c", "d", "e"].join("\n"), S(1, 3, 5))]).toEqual([1, 2, 4]);
  });
  it("its own line removed: the breakpoint goes; its line typed into or split: it stays on it", () => {
    expect([...followLines(P, ["a", "b", "d", "e"].join("\n"), S(3, 4))]).toEqual([3]);
    expect([...followLines(P, ["a", "b", "d", "e"].join("\n"), S(3))]).toEqual([]);           // alone on the removed line: gone
    expect([...followLines(P, ["a", "b", "c + 1", "d", "e"].join("\n"), S(3))]).toEqual([3]);
    expect([...followLines(P, ["a", "b", "c1", "c2", "d", "e"].join("\n"), S(3, 4))]).toEqual([3, 5]);
  });
  it("a new line at the very start or end; Enter at a line's end or start", () => {
    expect([...followLines(P, ["NEW", ...P.split("\n")].join("\n"), S(1, 5))]).toEqual([2, 6]);
    expect([...followLines(P, [...P.split("\n"), "NEW"].join("\n"), S(1, 5))]).toEqual([1, 5]);
    expect([...followLines(P, ["a", "b", "", "c", "d", "e"].join("\n"), S(3))]).toEqual([4]);   // Enter at the start of «c»
    expect([...followLines(P, ["a", "b", "c", "", "d", "e"].join("\n"), S(3, 4))]).toEqual([3, 5]);
  });
  it("nothing changed: the same set; never a line past the end", () => {
    const s = S(2);
    expect(followLines(P, P, s)).toBe(s);
    expect([...followLines(P, "a", S(1, 2, 5))]).toEqual([1]);
  });
});

describe("CE8b — in the editor", () => {
  beforeEach(() => setEditorEngineLoader(null));
  afterEach(() => { cleanup(); setEditorEngineLoader(undefined); vi.restoreAllMocks(); });
  const runner = (): CSharpToolRunner => ({ available: async () => true, run: async () => ({ status: "success", stdout: "", stderr: "" }), trace: async () => ({ status: "success", stdout: "", stderr: "", clipped: false, trace: null }) });
  const gutter = (n: number) => document.querySelector<HTMLElement>(`.cx-gutter-line[data-line="${n}"]`)!;
  const input = () => screen.getByRole("textbox", { name: "كود C#" }) as HTMLTextAreaElement;
  it("a line added above the breakpoint: the breakpoint stays on its statement", async () => {
    render(<CSharpEditorTool runner={runner()} />);
    await waitFor(() => expect((screen.getByRole("button", { name: "تشغيل" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(gutter(7));                                                              // Console.WriteLine("مرحبا");
    const lines = input().value.split("\n");
    fireEvent.change(input(), { target: { value: [...lines.slice(0, 6), "        int x = 1;", ...lines.slice(6)].join("\n") } });
    expect(gutter(7).classList.contains("is-breakpoint")).toBe(false);
    expect(gutter(8).classList.contains("is-breakpoint")).toBe(true);
    expect(input().value.split("\n")[7]).toContain("Console.WriteLine");
  });
});
