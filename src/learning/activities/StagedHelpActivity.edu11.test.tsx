// @vitest-environment happy-dom
// EDU-11 — the help before an answer: one stage at a time, never a solution; the last stages are said to come after the answer.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import StagedHelpActivity from "./StagedHelpActivity";
import type { LearningActivityProps } from "./engine";

afterEach(cleanup);
const stages = ["تلميح أ", "المطلوب ب", "خطّة ج"].map(text => ({ text }));
const config = { kind: "claim", stages, why: { text: "السبب د" }, lesson: { text: "الوحدة 7" } };
const emit = vi.fn();
const ui = (block: object, reset = 0) => <StagedHelpActivity {...({ block: { id: "h", type: "guided", config, ...block }, commands: { reset }, emit, reducedMotion: false } as unknown as LearningActivityProps)} />;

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
  it("EDU-14: the way through the teaching book comes with the third stage only; a row that is not whole is left out", () => {
    const { container } = render(ui({ config: { ...config, path: [{ label: "مثال محلول", text: "الوحدة 3، صفحة «س»" }, { label: "تدرّب" }, null] } }));
    for (let i = 0; i < 3; i++) { expect(container.textContent).not.toContain("صفحة «س»"); fireEvent.click(screen.getByRole("button")); }
    expect([...container.querySelectorAll("dt")].map(x => x.textContent)).toEqual(["مثال محلول"]);
    expect(container.querySelector("dd")!.textContent).toBe("الوحدة 3، صفحة «س»");
    expect(container.textContent).toContain("ثم عد إلى هذا السؤال");
  });
  it("without a path (an older body) the third stage shows as before", () => {
    const { container } = render(ui({}));
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button"));
    expect(container.querySelector("dl")).toBeNull();
    expect(container.textContent).not.toContain("كتاب «الأتمتة»");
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
  it.each([["two stages", { config: { ...config, stages: stages.slice(1) } }], ["an unknown kind", { config: { ...config, kind: "x" } }], ["no reason", { config: { ...config, why: undefined } }], ["no config", { config: undefined }]])("%s: says it is not available", (_, b) => {
    render(ui(b));
    expect(screen.getByRole("note").textContent).toContain("غير متوفرة");
  });
});
