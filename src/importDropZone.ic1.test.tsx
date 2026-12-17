// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent } from "@testing-library/react";
import ImportQuestionsPanel from "./ImportQuestionsPanel";
import { createEmptyImportSession } from "./importSession";

// IC1 (owner request 2026-12-17) — «أو اضغط لاختيار الملفات»: a click anywhere on the drop zone opens the file picker (the same
// hidden input as «اختيار ملفات»); the button still opens it once, and the cover and the type chips are decoration.
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function mount() {
  globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, topics: [], duplicates: {} }) } as Response)) as unknown as typeof fetch;
  const { container } = render(<ImportQuestionsPanel token="t" topicsCatalog={[]} hasOpenDraft={false} currentExamQuestionCount={0}
    session={createEmptyImportSession()} onSessionChange={() => {}} onBuildNewExam={() => {}} onAppendToExam={() => {}} />);
  const zone = container.querySelector(".import-drop-zone") as HTMLElement;
  const input = zone.querySelector("input[type=file]") as HTMLInputElement;
  const picks = vi.spyOn(input, "click").mockImplementation(() => {});
  return { container, zone, picks };
}

describe("IC1 — the import drop zone", () => {
  it("a click on the zone's text opens the file picker", () => {
    const { zone, picks } = mount();
    fireEvent.click(zone.querySelector("p") as HTMLElement);
    expect(picks).toHaveBeenCalledTimes(1);
    fireEvent.click(zone);
    expect(picks).toHaveBeenCalledTimes(2);
  });
  it("«اختيار ملفات» opens it exactly once (the zone does not open it a second time)", () => {
    const { picks } = mount();
    fireEvent.click(screen.getByRole("button", { name: "اختيار ملفات" }));
    expect(picks).toHaveBeenCalledTimes(1);
  });
  it("the cover and the accepted types are decoration only; the page carries its scope class", () => {
    const { container, zone } = mount();
    expect(zone.querySelector(".import-drop-cover")?.getAttribute("aria-hidden")).toBe("true");
    expect(zone.querySelector(".import-drop-types")?.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".eb-import-page")).toBeTruthy();
  });
});
