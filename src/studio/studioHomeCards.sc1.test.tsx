// @vitest-environment happy-dom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, cleanup, screen, fireEvent, within } from "@testing-library/react";
import StudioExamsHome from "./StudioExamsHome";
import type { HomeExam } from "./studioHome";

// SC1 (owner request 2026-12-17) — «امتحاناتي» in the toned card design: the ways to start carry a tone, each saved exam a state
// colour, and a structured exam's title opens it (the same handler as «فتح»); a legacy exam's title stays plain text.
afterEach(cleanup);
const ex = (examId: string, title: string, extra: Partial<HomeExam> = {}): HomeExam => ({ blobName: "exams/" + examId + ".json", examId, title, savedAt: "", questionCount: 3, totalMarks: 10, kind: "structured", status: "draft", readiness: null, ...extra });
const EXAMS = [
  ex("d", "مسودة جاهزة", { readiness: { canFinalize: true, blockers: 0, warnings: 0 } }),
  ex("x", "مسودة بعوائق", { readiness: { canFinalize: false, blockers: 2, warnings: 0 } }),
  ex("f", "امتحان معتمد", { status: "final" }),
  ex("l", "امتحان قديم", { kind: "legacy" })
];
function mount() {
  const p = { onRefresh: vi.fn(), onOpen: vi.fn(), onDelete: vi.fn(), onCreateBlank: vi.fn(), onCreateFromPreset: vi.fn(), onImport: vi.fn(), onCompose: vi.fn(), onConvertLegacy: vi.fn() };
  render(<StudioExamsHome exams={EXAMS} loading={false} {...p} />);
  return p;
}

describe("SC1 — the builder home's cards", () => {
  it("each way to start has its own tone and a decorative band; the buttons keep their names", () => {
    mount();
    const create = within(screen.getByRole("list", { name: "إنشاء امتحان" })).getAllByRole("button");
    expect(create.map(b => b.getAttribute("data-tone"))).toEqual(["indigo", "teal", "amber", "violet"]);
    for (const b of create) expect(b.querySelector(".st-create-band")?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("button", { name: /^امتحان فارغ/ })).toBeTruthy();
  });
  it("each exam card is coloured by its state", () => {
    const { container } = render(<StudioExamsHome exams={EXAMS} loading={false} onRefresh={() => {}} onOpen={() => {}} onDelete={() => {}} onCreateBlank={() => {}} />);
    expect([...container.querySelectorAll(".st-exam-card")].map(c => c.getAttribute("data-state"))).toEqual(["draft", "fix", "final", "legacy"]);
    for (const c of container.querySelectorAll(".st-exam-card")) expect(c.querySelector(".st-exam-cover")?.getAttribute("aria-hidden")).toBe("true");
  });
  it("a structured exam's title opens it; a legacy exam's title is not a button (it offers convert / open as is)", () => {
    const p = mount();
    fireEvent.click(screen.getByRole("button", { name: "امتحان معتمد" }));
    expect(p.onOpen).toHaveBeenCalledWith(EXAMS[2]);
    const legacy = screen.getByRole("heading", { level: 3, name: "امتحان قديم" });
    expect(within(legacy).queryByRole("button")).toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: "امتحان معتمد" })).toBeTruthy();
  });
});
