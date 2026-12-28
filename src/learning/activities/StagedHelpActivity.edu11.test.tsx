// @vitest-environment happy-dom
// EDU-11 — the help before an answer: one stage at a time, never a solution; the last stages are said to come after the answer.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import StagedHelpActivity from "./StagedHelpActivity";
import type { LearningActivityProps } from "./engine";

afterEach(cleanup);
const steps = ["تلميح أ", "المطلوب ب", "خطّة ج"].map((text, i) => ({ id: "s" + i, text: [{ text }] }));
const config = { kind: "claim", why: { text: "السبب د" }, lesson: { text: "الوحدة 7" } };
const emit = vi.fn();
const ui = (block: object, reset = 0) => <StagedHelpActivity {...({ block: { id: "h", type: "guided", steps, config, ...block }, commands: { reset }, emit, reducedMotion: false } as unknown as LearningActivityProps)} />;

describe("EDU-11 — staged help", () => {
  it("opens one stage at a press, in order, and says where the solution is", () => {
    const { container } = render(ui({}));
    const has = () => ["تلميح أ", "المطلوب ب", "خطّة ج", "السبب د", "الوحدة 7"].map(t => container.textContent!.includes(t));
    expect(has()).toEqual([false, false, false, false, false]);
    fireEvent.click(screen.getByRole("button", { name: "أعطني تلميحًا بسيطًا" }));
    expect(has()).toEqual([true, false, false, false, false]);
    fireEvent.click(screen.getByRole("button", { name: "ماذا يطلب السؤال؟" }));
    expect(has()).toEqual([true, true, false, false, false]);
    fireEvent.click(screen.getByRole("button", { name: "كيف أحلّ؟" }));
    expect(has()).toEqual([true, true, true, true, true]);
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).toContain("تظهران تحت السؤال بعد أن تجيب");
    expect(emit.mock.calls.map(c => c[0].name)).toEqual(["help-stage-1", "help-stage-2", "help-stage-3"]);
  });
  it("a reset closes the stages again", () => {
    const { rerender, container } = render(ui({}));
    fireEvent.click(screen.getByRole("button"));
    rerender(ui({}, 1));
    expect(container.textContent).not.toContain("تلميح أ");
  });
  it("the self-assessment is the kind's, and called the book's own, not official", () => {
    const { container } = render(ui({}));
    expect(container.textContent).toContain("سبب عامّ، أو مثال مناقض");
    expect(container.textContent).toContain("ليس سلّم تصحيح رسميًّا");
  });
  it.each([["two stages", { steps: steps.slice(1) }], ["an unknown kind", { config: { ...config, kind: "x" } }], ["no reason", { config: { ...config, why: undefined } }], ["no config", { config: undefined }]])("%s: says it is not available", (_, b) => {
    render(ui(b));
    expect(screen.getByRole("note").textContent).toContain("غير متوفرة");
  });
});
