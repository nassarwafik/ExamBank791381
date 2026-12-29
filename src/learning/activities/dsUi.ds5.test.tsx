// @vitest-environment happy-dom
// DS5 (docs/enterprise-ds5-ui.md) — reading details of the DS activities: comments with names in them, marks after code, touch targets.
import { afterEach, describe, it, expect } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { codeLine, commentAt } from "./codeLine";
import { ChainDrawing, GridDrawing, Marked, MIN_SCALE, PlaceValueDrawing, QueueDrawing, RowDrawing, StackDrawing, TreeDrawing } from "./DsDraw";
import LearningActivityHost from "./LearningActivityHost";
import type { GuidedBlock, SimulationBlock } from "../content/types";

afterEach(() => cleanup());
const css = readFileSync("src/learning/activities/activities.css", "utf8");

const html = (l: string) => render(<code>{codeLine(l)}</code>).container.querySelector("code")!;
describe("DS5 — a line of code", () => {
  it("isolates the words of an Arabic comment and changes no character of the line", () => {
    for (const l of ["    return k;   // نفحص x أو نجمعه", "// عُقد لها ابن وحيد؟ k", "/// ملخص x"]) {
      const c = html(l);
      expect(c.textContent).toBe(l);
      expect(c.querySelector("bdi")!.textContent).toBe(l.slice(commentAt(l)));
      expect(c.querySelector("bdi")!.textContent).not.toMatch(/^[/ ]/);
    }
  });
  it("a method's name before a colon stays outside; a comment that is mostly code keeps its own direction", () => {
    const named = html("// IsMagic: هل الحدّ في المكان m سحريّ؟").querySelector("bdi")!;
    expect(named.textContent).toBe("هل الحدّ في المكان m سحريّ؟");
    expect(named.getAttribute("dir")).toBe("rtl");
    expect(html("x++;  // k يعدّ الدورات").querySelector("bdi")!.getAttribute("dir")).toBe("rtl");
    expect(html("// return CountPositive(A, i + 1); هنا").querySelector("bdi")!.getAttribute("dir")).toBeNull();
  });
  it("a comment in English, no comment, an empty line, and // inside a string stay as they are", () => {
    for (const l of ["int x = 1; // next", "int x = 1;", 'Console.Write("http://موقع");', 'Console.Write("a\\"//ب");', "char c = '\"'; int y; //"]) {
      expect(html(l).querySelector("bdi"), l).toBeNull();
      expect(html(l).textContent).toBe(l);
    }
    expect(html("").textContent).toBe(" ");
    expect(commentAt("char c = '\"'; // ب")).toBe(17);
  });
});
describe("DS5 — words around code", () => {
  it("keeps the mark after a code run with it, and every character of the text", () => {
    const { container } = render(<p><Marked text="المعطى `x = [1,2]`، والاستدعاء `F(x)`. هنا `y` فقط (`z`)." /></p>);
    expect(container.textContent).toBe("المعطى x = [1,2]، والاستدعاء F(x). هنا y فقط (z).");
    expect([...container.querySelectorAll(".learning-ds-codeend")].map(e => e.textContent)).toEqual(["x = [1,2]،", "F(x).", "z)."]);
  });
  it("bold text beside code is still bold", () => {
    const { container } = render(<p><Marked text="**قبل** `x`: **بعد**" /></p>);
    expect([...container.querySelectorAll("strong")].map(e => e.textContent)).toEqual(["قبل", "بعد"]);
    expect(container.textContent).toBe("قبل x: بعد");
  });
});
describe("DS5 — touch", () => {
  it("the activity's own buttons are a full target on a touch screen, over the shared small button", () => {
    expect(css).toMatch(/@media \(pointer: coarse\) \{ \.learning-activity \.learning-activity-ctl \{ min-height: 44px; \} \}/);
  });
});
describe("DS5 — the listings of the activities", () => {
  const line = "    int k = 0;   // k يعدّ الدورات";
  const code = "static int F(int n)\n{\n" + line + "\n    return k;\n}";
  const base = { id: "a", origin: "teacher-enrichment", version: 1, title: "نشاط" } as const;
  const sim = (simulationType: string, config: Record<string, unknown>) => ({ ...base, type: "simulation", simulationType, capabilities: { interactive: true }, config }) as SimulationBlock;
  const isolated = () => [...document.querySelectorAll(".learning-trace-linecode")].find(l => l.textContent!.trim() === line.trim())?.querySelector("bdi")?.textContent;
  it("the trace isolates an Arabic comment's words", async () => {
    render(<LearningActivityHost courseId="DS" block={sim("ds-trace", { code, out: "", steps: [{ l: 1, n: "تبدأ العملية `F`.", o: 0, f: [{ name: "F", vars: [] }], h: [] }] })} />);
    await waitFor(() => expect(isolated()).toBe("k يعدّ الدورات"));
  });
  it("the growth chart's programs do too", async () => {
    render(<LearningActivityHost courseId="DS" block={sim("ds-growth", { what: "عدد الخطوات", ns: [2, 4, 8], series: [{ name: "حلقة", order: "O(n)", code, counts: [2, 4, 8] }] })} />);
    await waitFor(() => expect(isolated()).toBe("k يعدّ الدورات"));
  });
  it("and the solution's code", async () => {
    const block = { ...base, type: "guided", guidedType: "ds-solution", capabilities: { interactive: true }, steps: [{ id: "s", text: [{ text: "نعدّ." }] }], config: { code } } as unknown as GuidedBlock;
    const { container } = render(<LearningActivityHost courseId="DS" block={block} />);
    fireEvent.click(await waitFor(() => { const b = container.querySelector(".learning-ds-solution-btn"); if (!b) throw new Error("not yet"); return b; }));
    await waitFor(() => expect(isolated()).toBe("k يعدّ الدورات"));
  });
  it("a negative number among Arabic words keeps its sign on its left; a subtraction and a sign typed after stay as they are", () => {
    const signs = (l: string) => [...html(l).querySelectorAll('bdi bdi[dir="ltr"]')].map(b => b.textContent);
    expect(signs("return -1; // ارتفاع شجرة فارغة -1")).toEqual(["-1"]);
    expect(signs("// القيم (-2) و -100")).toEqual(["-2", "-100"]);
    expect(signs("// الحدّ n-1 ثم 1- في النهاية")).toEqual([]);
    for (const l of ["// نرجع x = -1 إذا فشل", "// هنا return -1 دائمًا", "// نستدعي F(-1) مرة", "// القيمة n + -1 هنا"]) expect(signs(l), l).toEqual([]);
    expect(signs("// -1 يعني: لا يوجد")).toEqual(["-1"]);
  });
  it("a mark never leaves its code, and a result is never cut inside a word", () => {
    expect(css).toMatch(/\.learning-ds-codeend\{ white-space:nowrap; \}/);
    expect(css).toMatch(/\.learning-ds-tests \.learning-ds-code\{ overflow-wrap:break-word; \}/);
  });
});
describe("DS5 — the words of the drawings", () => {
  it("no word is under 11 px at the smallest scale of a drawing", () => {
    for (const c of ["learning-ds-value", "learning-ds-name", "learning-ds-tag", "learning-ds-null", "learning-ds-order"]) {
      const size = Number(new RegExp("\\." + c + "(?:, \\.[\\w-]+)?\\{[^}]*font-size:(\\d+)px").exec(css)![1]);
      expect(size * MIN_SCALE, c).toBeGreaterThanOrEqual(11);
    }
    const tick = Number(/\.ds-growth-tick[^{]*\{[^}]*font-size:(\d+)px/.exec(css)![1]), min = Number(/\.ds-growth-svg\{ min-width:(\d+)px/.exec(css)![1]);
    expect((tick * min) / 560).toBeGreaterThanOrEqual(11);
  });
  it("the call tree keeps the same rule, for what a call waits on and how often it repeats", () => {
    expect(readFileSync("src/studentTools/CallTreeView.tsx", "utf8")).toContain("minWidth: Math.round(W * MIN_SCALE)");
    const lab = readFileSync("src/studentTools/labTrace.css", "utf8");
    for (const c of ["lab-call-waits", "lab-call-same"]) expect(Number(new RegExp("\\.lab-call \\." + c + "\\{[^}]*font-size:(\\d+)px").exec(lab)![1]) * MIN_SCALE, c).toBeGreaterThanOrEqual(11);
  });
  it("labels beside each other have room: long place values, a small grid's type and index, three names under one cell", () => {
    const at = (svg: Element, text: string) => Number([...svg.querySelectorAll("text")].find(t => t.textContent === text)!.getAttribute("x"));
    const place = render(<PlaceValueDrawing name="n" base={10} value="12345678" digits={[..."12345678"]} hot={false} />).container.querySelector("svg")!;
    expect(at(place, "1000000") - at(place, "10000000")).toBeGreaterThan((8 + 7) / 2 * 8);
    expect(at(place, "10000000")).toBeGreaterThan(4 * 8);
    const grid = render(<GridDrawing type="int[,]" rows={[["1", "2"]]} mark={{ r: 0, c: 0, names: "row, col" }} />).container.querySelector("svg")!;
    expect(at(grid, "[row, col]") - "[row, col]".length * 8.2).toBeGreaterThan(at(grid, "int[,]") + 6 * 8);
    expect(Number(grid.getAttribute("width"))).toBeGreaterThan(at(grid, "[row, col]"));
    const tree = render(<TreeDrawing cells={[{ key: 1, v: "1", x: 0, depth: 0, parent: null, labels: [{ name: "a" }, { name: "b" }, { name: "c" }] }]} />).container.querySelector("svg")!;
    const last = [...tree.querySelectorAll("text")].find(t => t.textContent === "c")!;
    expect(Number(last.getAttribute("y")) + 4).toBeLessThanOrEqual(Number(tree.getAttribute("height")));
  });
  it("a name wider than what it stands under is inside the canvas; a short one changes nothing", () => {
    const long = "OperationsStackOfTheWholeProgram", labels = [{ name: long }];
    const draw = (l: { name: string }[]) => [
      <StackDrawing key="s" items={[]} labels={l} />, <QueueDrawing key="q" items={["1"]} labels={l} />,
      <RowDrawing key="r" kind="array" type="int[]" items={["1"]} indexed labels={l} />,
      <RowDrawing key="m" kind="array" type="int[]" items={["1"]} indexed marks={[{ name: l[0].name, at: 0 }]} />,
      <ChainDrawing key="c" cells={[{ key: 1, v: "1", labels: l }]} />, <TreeDrawing key="t" cells={[{ key: 1, v: "1", x: 0, depth: 0, parent: null, labels: l }]} />];
    for (const d of draw(labels)) {
      const svg = render(d).container.querySelector("svg")!, [x0, , w] = svg.getAttribute("viewBox")!.split(" ").map(Number);
      const found = [...svg.querySelectorAll("text")].filter(t => t.textContent === long);
      expect(found.length).toBeGreaterThan(0);
      for (const t of found) {
        const x = Number(t.getAttribute("x")), half = (long.length * 8.4) / 2;
        expect(x - half, d.key!).toBeGreaterThanOrEqual(x0);
        expect(x + half, d.key!).toBeLessThanOrEqual(x0 + w);
      }
      expect(Number(svg.getAttribute("width"))).toBe(w);
    }
    for (const d of draw([{ name: "s" }])) expect(render(d).container.querySelector("svg")!.getAttribute("viewBox"), d.key!).toMatch(/^0 0 /);
  });
});
