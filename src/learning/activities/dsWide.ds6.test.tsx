// @vitest-environment happy-dom
// DS6 (docs/enterprise-ds6-final.md) — a drawing wider than its frame says so, and a tree opens on its root.
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { codeLine, lineIndents } from "./codeLine";
import { QueueDrawing, TreeDrawing } from "./DsDraw";

const size = (scroll: number, client: number) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scroll);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(client);
};
const TREE = [{ key: 0, v: "50", x: 3, depth: 0, parent: null }, { key: 1, v: "30", x: 1, depth: 1, parent: 0 }, { key: 2, v: "25", x: 5, depth: 1, parent: 0 }];
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("DS6 — a drawing wider than the screen", () => {
  it("a tree opens with its root in the middle of the frame, and says it goes on", () => {
    size(400, 300);
    const { container } = render(<TreeDrawing cells={TREE} />);
    const box = container.querySelector(".learning-ds-canvas")!, svg = container.querySelector("svg")!;
    const root = Number(container.querySelectorAll("circle")[0].getAttribute("cx")), w = Number(svg.getAttribute("width"));
    expect(box.scrollLeft).toBeCloseTo((root / w) * 400 - 150, 0);
    expect(container.textContent).toContain("الرسم أعرض من الشاشة");
  });
  it("a drawing that fits says nothing", () => {
    size(300, 300);
    const { container } = render(<><TreeDrawing cells={TREE} /><QueueDrawing items={["1", "2"]} /></>);
    expect(container.querySelector(".learning-ds-more")).toBeNull();
    expect(container.querySelector(".learning-ds-canvas")!.scrollLeft).toBe(0);
  });
});

describe("DS6 — a trace's line in a narrow panel", () => {
  const line = " ".repeat(40) + "Previous.SetNext(PosToDelete.GetNext());";
  it("breaks after a dot or a bracket, and its text is the program's", () => {
    const { container } = render(<code>{codeLine(line.trimStart(), true)}</code>);
    expect(container.textContent).toBe(line.trimStart());
    expect(container.querySelectorAll("wbr").length).toBe(3);
  });
  it("a deeper line always starts further in, and never takes the room of the code", () => {
    const depths = [0, 4, 8, 12, 16, 20, 24, 45], share = lineIndents(depths.map(d => " ".repeat(d) + "x();")).slice(1).map(s => Number(/ ([\d.]+)%/.exec(s)![1]));
    expect(share.every((v, i) => i === 0 || v > share[i - 1])).toBe(true);
    expect(share.at(-1)).toBeLessThanOrEqual(35);
    expect(lineIndents(["a", "    b"])).toEqual(["0", "min(4ch, 8%)"]);
  });
});
