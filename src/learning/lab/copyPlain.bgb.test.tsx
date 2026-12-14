// @vitest-environment happy-dom
// BGB3 review fix (docs/enterprise-bagrut-exam-books.md §12.5): an exercise's text wraps every command in invisible direction marks
// (U+2066 / U+2069) so it reads left to right inside Arabic. A command copied from the intro must reach the clipboard WITHOUT them —
// pasted into the lab's terminal with them, the line looks right and is refused.
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import NetworkBuildActivity from "./NetworkBuildActivity";
import type { LearningActivityProps } from "../activities/engine";

afterEach(() => { cleanup(); localStorage.clear(); });
const LRI = "⁦", PDI = "⁩";
const BLOCK = {
  id: "nb-copy", type: "simulation", origin: "teacher-enrichment", simulationType: "network-build", version: 1, title: "ابنِ",
  config: { task: { intro: `في R1 اكتب: ${LRI}router ospf 1${PDI} ثم ${LRI}network 192.168.10.0 0.0.0.255 area 0${PDI}.`, goals: [{ id: "a", label: `${LRI}R1${PDI} يتعلّم` }, { id: "b", label: "ب" }], kinds: ["router", "pc"], lab: true } },
} as unknown as LearningActivityProps["block"];
const mount = () => render(<NetworkBuildActivity {...({ block: BLOCK, commands: { reset: 0 }, emit: vi.fn(), check: vi.fn() } as unknown as LearningActivityProps)} />);
/** Select the whole text of `el` and fire a copy on it; what the page put on the clipboard (or nothing). */
function copy(el: HTMLElement): { put: string | undefined; prevented: boolean } {
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection()!;
  sel.removeAllRanges(); sel.addRange(range);
  let put: string | undefined;
  const clipboardData = { setData: (type: string, v: string) => { if (type === "text/plain") put = v; }, getData: () => "" };
  const prevented = !fireEvent.copy(el, { clipboardData });
  return { put, prevented };
}

describe("BGB3 — a command copied from the exercise's text has no hidden direction marks", () => {
  it("the intro: the clipboard gets the plain text", () => {
    mount();
    const intro = screen.getByTestId("network-build").querySelector(".learning-lab-intro") as HTMLElement;
    expect(intro.textContent).toContain(LRI);                                   // shown with the marks, as before
    const { put, prevented } = copy(intro);
    expect(prevented).toBe(true);
    expect(put).toBe("في R1 اكتب: router ospf 1 ثم network 192.168.10.0 0.0.0.255 area 0.");
  });
  it("a goal's label too", () => {
    mount();
    const goal = screen.getByTestId("network-build").querySelector(".learning-lab-goal-label") as HTMLElement;
    expect(copy(goal).put).toBe("R1 يتعلّم");
  });
});
