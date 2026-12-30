// @vitest-environment happy-dom
// NET7 (docs/enterprise-net7-final.md) — «تكبير الرسم» under the drawings of 791381: the same drawing, larger, without motion. The booklet 791381s shows the same drawings, so it has the button too; a drawing made for another book has none.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import VisualBlockView from "./VisualBlockView";
import { REGISTERED_VISUAL_IDS, resolveVisual } from "./registry";
import type { VisualBlock } from "../content/types";

afterEach(() => cleanup());
const ID = REGISTERED_VISUAL_IDS.find(id => id.startsWith("791381/") && resolveVisual(id)!.motion)!;
const block = (visualId: string): VisualBlock => ({ id: "v", type: "visual", origin: "teacher-enrichment", visualId, title: "شبكة صغيرة", alt: "ثلاثة أجهزة ومفتاح" } as VisualBlock);

describe("NET7 — «تكبير الرسم»", () => {
  it("opens the same drawing in the shared window, steps between the sizes, and stops at both ends", async () => {
    const { container } = render(<VisualBlockView block={block(ID)} />);
    const inPage = await screen.findByRole("img", { name: "ثلاثة أجهزة ومفتاح" });
    fireEvent.click(await screen.findByRole("button", { name: "تكبير الرسم" }));
    const dialog = within(screen.getByRole("dialog", { name: "شبكة صغيرة" }));
    const big = await dialog.findByRole("img", { name: "ثلاثة أجهزة ومفتاح" });
    expect(big.querySelectorAll("text").length).toBe(inPage.querySelectorAll("text").length);
    expect(big.querySelector("animate, animateMotion, animateTransform")).toBeNull();
    const width = () => (big.parentElement as HTMLElement).style.width;
    const more = dialog.getByRole("button", { name: "تكبير" }), less = dialog.getByRole("button", { name: "تصغير" });
    expect([width(), dialog.getByRole("status").textContent]).toEqual(["150%", "150%"]);
    for (let i = 0; i < 4; i++) fireEvent.click(more);
    expect([width(), more.getAttribute("aria-disabled")]).toEqual(["300%", "true"]);
    for (let i = 0; i < 5; i++) fireEvent.click(less);
    expect([width(), less.getAttribute("aria-disabled")]).toEqual(["100%", "true"]);
    fireEvent.keyDown(dialog.getByRole("status"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(container.querySelectorAll("svg[role=img]")).toHaveLength(1);
  });
  it("a drawing made for another book, and one that is not registered, have no button", async () => {
    const other = REGISTERED_VISUAL_IDS.find(id => !id.startsWith("791381/"));
    for (const id of [other, "791381/none"].filter(Boolean) as string[]) {
      const { container, unmount } = render(<VisualBlockView block={block(id)} />);
      await screen.findByRole("img", { name: "ثلاثة أجهزة ومفتاح" });
      expect(screen.queryByRole("button", { name: "تكبير الرسم" })).toBeNull();
      expect(container.querySelector(".learning-reader-zoombtn")).toBeNull();
      unmount();
    }
  });
});
