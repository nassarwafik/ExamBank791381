// @vitest-environment happy-dom
// EDU-10 — «اكتب تعليلك أولًا» as the reader shows it: write, the shape of an answer, the review list; nothing judged, stored or sent.
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import LearningActivityHost from "./LearningActivityHost";
import { REASONING, REASONING_KINDS, readReasoningKind, reasoningGuide } from "./reasoning";
import type { GuidedBlock } from "../content/types";

const block = (config: Record<string, unknown> = { kind: "claim" }): GuidedBlock => ({
  id: "w1", type: "guided", origin: "teacher-enrichment", guidedType: "write-reasoning", version: 1, title: "اكتب تعليلك أولًا",
  prompt: [{ text: "اكتب السبب." }], steps: [{ id: "s1", text: [{ text: "اكتب أولًا." }] }], config,
});
const show = async (b = block(), emit = vi.fn()) => { render(<LearningActivityHost block={b} courseId="899271b" emit={emit} />); await screen.findByText("اكتب السبب."); return emit; };
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("«اكتب تعليلك أولًا»", () => {
  it("starts with the box alone: the shape and the review are closed, and the learner is told the text is not kept", async () => {
    await show();
    const box = screen.getByRole("textbox", { name: /إجابتك بكلماتك/ });
    expect(document.getElementById(box.getAttribute("aria-describedby")!)!.textContent).toMatch(/لا يُحفظ ولا يُرسل/);
    expect(screen.getByText("شكل الإجابة").closest("[hidden]")).not.toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("opens the shape of an answer, then the review list, and says what to do with an unticked point", async () => {
    const emit = await show();
    const shape = screen.getByRole("button", { name: "ما شكل الإجابة؟" });
    expect(shape.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(shape);
    expect(shape.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(REASONING.claim.frame[2]).closest("[hidden]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "رأيت الحل، أراجع إجابتي" }));
    const list = screen.getByRole("group", { name: /قارن إجابتك بالحل/ });
    const points = within(list).getAllByRole("checkbox");
    expect(points).toHaveLength(REASONING.claim.review.length);
    expect(within(list).getByRole("status").textContent).toContain("ارجع إلى كل بند بلا إشارة");
    for (const p of points) fireEvent.click(p);
    expect(within(list).getByRole("status").textContent).toContain("راجعت كل البنود");
    fireEvent.click(points[0]);
    expect(within(list).getByRole("status").textContent).toContain("ارجع إلى كل بند بلا إشارة");
    expect(list.textContent).toContain("بلا علامة");
    expect(list.textContent).toContain("لا يحكم على صحّته");
    expect(emit.mock.calls.map(c => c[0]).filter(e => e.type === "interaction").map(e => e.name)).toEqual(["reasoning-frame", "reasoning-review"]);
  });
  it("never sends, stores or reports what was written", async () => {
    const fetching = vi.fn(); vi.stubGlobal("fetch", fetching);
    const set = vi.spyOn(Storage.prototype, "setItem");
    const emit = await show();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "سرّي 123" } });
    fireEvent.click(screen.getByRole("button", { name: "رأيت الحل، أراجع إجابتي" }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("سرّي 123");
    expect(fetching).not.toHaveBeenCalled(); expect(set).not.toHaveBeenCalled();
    expect(JSON.stringify(emit.mock.calls)).not.toContain("سرّي");
    vi.unstubAllGlobals();
  });
  it("«إعادة تعيين» empties the box and the list", async () => {
    await show();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "نص" } });
    fireEvent.click(screen.getByRole("button", { name: "رأيت الحل، أراجع إجابتي" }));
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /إعادة/ })); });
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("an unknown kind shows the empty state, never a guess", async () => {
    render(<LearningActivityHost block={block({ kind: "constructor" })} courseId="899271b" />);
    expect(await screen.findByText("هذا النشاط غير متوفر حاليًا.")).toBeTruthy();
    for (const bad of [undefined, null, {}, { kind: 1 }, { kind: "toString" }]) expect(readReasoningKind(bad)).toBeNull();
  });
  it("every kind has a shape and a review; the course's words replace the exams' words", () => {
    for (const k of REASONING_KINDS) {
      expect(REASONING[k].frame.length, k).toBeGreaterThanOrEqual(3); expect(REASONING[k].review.length, k).toBeGreaterThanOrEqual(3);
      expect(new Set([...REASONING[k].frame, ...REASONING[k].review]).size, k).toBe(REASONING[k].frame.length + REASONING[k].review.length);
      const course = reasoningGuide(k, { kind: k, terms: "course" });
      expect([...course.frame, ...course.review].join(" "), k).not.toMatch(/نظاميّة|ربط/);
    }
    expect(reasoningGuide("closure", { kind: "closure" }).frame[2]).toContain("«ثم» ربط");
    expect(reasoningGuide("closure", { kind: "closure", terms: "course" }).frame[2]).toContain("«ثم» تسلسل");
  });
});
