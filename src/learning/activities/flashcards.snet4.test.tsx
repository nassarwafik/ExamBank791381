// @vitest-environment happy-dom
// SNET4 — «بطاقات التذكّر» (guided / flashcards / v1): the answer is hidden until asked for, a card not known comes back, and nothing is kept or sent.
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import FlashcardsActivity from "./FlashcardsActivity";
import type { LearningActivityProps } from "./engine";

afterEach(cleanup);
const cards = [{ front: "HTTP", back: "80" }, { front: "SSH", back: "22" }];
const show = (config: unknown, emit = vi.fn(), reset = 0) => {
  const props = { block: { id: "f1", type: "guided", guidedType: "flashcards", version: 1, origin: "teacher-enrichment", steps: [], config }, commands: { reset }, emit } as unknown as LearningActivityProps;
  return { emit, ...render(<FlashcardsActivity {...props} />) };
};
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("flashcards", () => {
  it("shows the front alone; the answer only after «أظهر الجواب», and the focus stays on the card", () => {
    show({ cards });
    expect(screen.getByText("HTTP")).toBeTruthy();
    expect(screen.queryByText("80")).toBeNull();
    expect(screen.queryByRole("button", { name: "عرفتها" })).toBeNull();
    press("أظهر الجواب");
    expect(screen.getByText("80")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("group"));
  });

  it("a card not known comes back after the others and is listed at the end", () => {
    show({ cards });
    press("أظهر الجواب"); press("أعدها لاحقًا");
    expect(screen.getByText("SSH")).toBeTruthy();
    press("أظهر الجواب"); press("عرفتها");
    expect(screen.getByText("عرفت 1 من 2")).toBeTruthy();
    expect(screen.getByText("HTTP")).toBeTruthy();
    press("أظهر الجواب"); press("عرفتها");
    const card = screen.getByRole("group");
    expect(card.textContent).toContain("راجع هذه مرة أخرى");
    expect(document.activeElement).toBe(card);   // the last button is gone: the focus is on the end message
    expect(screen.getByText("HTTP")).toBeTruthy();
    expect(screen.queryByText("SSH")).toBeNull();
  });

  it("emits no card text and no verdict, and stores nothing", () => {
    const set = vi.spyOn(Storage.prototype, "setItem");
    const { emit } = show({ cards });
    press("أظهر الجواب"); press("أعدها لاحقًا");
    expect(emit.mock.calls).toEqual([[{ type: "interaction", activityId: "f1", name: "card-turned" }]]);
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
  });

  it("a configuration keeps its lines, on the card and in the list (SNET6)", () => {
    show({ cards: [{ front: "Trunk", back: "interface g0/1\nswitchport mode trunk" }, cards[1]] });
    press("أظهر الجواب");
    const back = screen.getByText(/switchport mode trunk/);
    expect(back.className).toContain("learning-cards-lines");
    expect(back.textContent).toBe("interface g0/1\nswitchport mode trunk");
    press("عرفتها"); press("أظهر الجواب");
    expect(screen.getByText("22").className).not.toContain("learning-cards-lines");
  });

  it("a reset starts the deck again", () => {
    const { rerender } = show({ cards });
    press("أظهر الجواب"); press("عرفتها");
    expect(screen.getByText("عرفت 1 من 2")).toBeTruthy();
    const props = { block: { id: "f1", type: "guided", guidedType: "flashcards", version: 1, origin: "teacher-enrichment", steps: [], config: { cards } }, commands: { reset: 1 }, emit: vi.fn() } as unknown as LearningActivityProps;
    rerender(<FlashcardsActivity {...props} />);
    expect(screen.getByText("عرفت 0 من 2")).toBeTruthy();
    expect(screen.getByText("HTTP")).toBeTruthy();
    expect(screen.queryByText("80")).toBeNull();
  });

  it("a card that is not whole is left out; no whole card is an honest empty state", () => {
    show({ cards: [{ front: "x" }, cards[1]] });
    expect(screen.getByText("عرفت 0 من 1")).toBeTruthy();
    cleanup();
    show({});
    expect(screen.getByRole("note").textContent).toContain("غير متوفرة");
  });
});
