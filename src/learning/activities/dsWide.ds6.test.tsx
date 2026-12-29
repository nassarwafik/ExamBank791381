// @vitest-environment happy-dom
// DS6 (docs/enterprise-ds6-final.md) — a drawing wider than its frame says so, and a tree opens on its root.
import { afterEach, describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { codeLine, lineIndents } from "./codeLine";
import { QueueDrawing, TreeDrawing } from "./DsDraw";
import LearningActivityHost from "./LearningActivityHost";
import type { SimulationBlock } from "../content/types";

const size = (scroll: number, client: number) => {
  vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scroll);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(client);
};
const TREE = [{ key: 0, v: "50", x: 3, depth: 0, parent: null }, { key: 1, v: "30", x: 1, depth: 1, parent: 0 }, { key: 2, v: "25", x: 5, depth: 1, parent: 0 }];
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("DS6 — a drawing wider than the screen", () => {
  it("a tree opens with its root in the middle of the frame, and says it goes on", () => {
    size(400, 300);
    const { container } = render(<TreeDrawing cells={TREE} />);
    const box = container.querySelector(".learning-ds-canvas")!, svg = container.querySelector("svg")!;
    const root = Number(container.querySelectorAll("circle")[0].getAttribute("cx")), w = Number(svg.getAttribute("width"));
    expect(box.scrollLeft).toBeCloseTo((root / w) * 400 - 150, 0);
    expect(container.textContent).toContain("الرسم أعرض من الشاشة");
  });
  it("looks again when the frame changes, and never takes back a scroll the learner made", () => {
    let look = () => {};
    const seen: Element[] = [];
    vi.stubGlobal("ResizeObserver", class { constructor(f: () => void) { look = f; } observe(e: Element) { seen.push(e); } disconnect() {} });
    size(300, 300);
    const { container } = render(<TreeDrawing cells={TREE} />);
    const box = container.querySelector(".learning-ds-canvas")!;
    expect(seen).toEqual([box]);
    size(400, 300); act(look);
    expect(container.querySelector(".learning-ds-more")).not.toBeNull();
    expect(box.scrollLeft).toBeGreaterThan(0);
    box.scrollLeft = 7; size(400, 290); act(look);
    expect(box.scrollLeft).toBe(7);
  });
  it("a few pixels over are not worth a note", () => {
    size(308, 300);
    expect(render(<TreeDrawing cells={TREE} />).container.querySelector(".learning-ds-more")).toBeNull();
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
    expect(lineIndents(["a", "\tb"])).toEqual(["0", "min(4ch, 8%)"]);
  });
  it("the trace draws it as a margin, wraps the line, and keeps the blanks in the text for a copy", async () => {
    const code = "static void F()\n{\n    G();\n}";
    const block = { id: "a", origin: "teacher-enrichment", version: 1, title: "نشاط", type: "simulation", simulationType: "ds-trace", capabilities: { interactive: true },
      config: { code, out: "", steps: [{ l: 1, n: "تبدأ العملية `F`.", o: 0, f: [{ name: "F", vars: [] }], h: [] }] } } as unknown as SimulationBlock;
    const { container } = render(<LearningActivityHost courseId="DS" block={block} />);
    const lines = await waitFor(() => { const l = [...container.querySelectorAll<HTMLElement>(".learning-trace-code.is-whole .learning-trace-linecode")]; if (!l.length) throw new Error("not yet"); return l; });
    expect(lines.map(l => l.textContent).join("\n")).toBe(code);
    expect(lines[2].getAttribute("style")).toContain("min(4ch, 8%)");
    const css = readFileSync("src/learning/activities/activities.css", "utf8");
    expect(css).toMatch(/\.learning-trace-code\.is-whole \.learning-trace-linecode\{[^}]*white-space:pre-wrap; overflow-wrap:break-word;/);
    expect(css).toMatch(/\.learning-trace-indent\{ font-size:0; \}/);
  });
});
