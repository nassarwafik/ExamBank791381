// @vitest-environment happy-dom
// DS2 — «منحنيات النموّ» (simulation / ds-growth / v1) and what DS2 added to the «الحل» window, through the real activity host.
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor } from "@testing-library/react";
import LearningActivityHost from "./LearningActivityHost";
import { niceTop, ratio, readGrowth } from "./dsGrowth";
import { readDsSolution } from "./ds";
import type { GuidedBlock, SimulationBlock } from "../content/types";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { GROWTH, SOLUTION } from "../../../scripts/ds-course/dsl.mjs";

afterEach(() => cleanup());
const code = (name: string, body: string) => "static int " + name + "(int n)\n{\n    int count = 0;\n" + body + "\n    return count;\n}";
const SPEC = { title: "نموّ", what: "عدد الخطوات", ns: [2, 4, 8], programs: [
  { name: "حلقة", order: "O(n)", code: code("One", "    for (int i = 0; i < n; i++)\n        count++;") },
  { name: "حلقتان", order: "O(n²)", code: code("Two", "    for (int i = 0; i < n; i++)\n        for (int j = 0; j < n; j++)\n            count++;") }] };
const block = { id: "g", ...GROWTH(SPEC) } as SimulationBlock;

describe("ds-growth", () => {
  it("the counts are the ones the programs printed", () => {
    expect(readGrowth(block.config)!.series.map(s => s.counts)).toEqual([[2, 4, 8], [4, 16, 64]]);
  });
  it("shows the curves in words, reads one n, says how the count grew when n doubled, and hides a curve (never the last)", async () => {
    render(<LearningActivityHost block={block} courseId="DS" />);
    const img = await screen.findByRole("img", { name: /حلقتان \(O\(n²\)\): 64/ });
    const read = () => document.querySelector(".ds-growth-read")!.textContent!.replace(/\s+/g, " ");
    expect(read()).toContain("حلقتان: 64");
    expect(read()).toContain("×4"); expect(read()).toContain("×2");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
    expect(read()).toContain("16");
    fireEvent.click(screen.getByRole("checkbox", { name: /حلقتان/ }));
    expect(read()).not.toContain("حلقتان");
    expect((screen.getByRole("checkbox", { name: /حلقة/ }) as HTMLInputElement).disabled).toBe(true);
    expect(img.querySelectorAll("polyline")).toHaveLength(1);
    expect(document.querySelectorAll(".ds-growth-more tbody tr")).toHaveLength(3);
  });
  it("refuses what it cannot read: sizes not ascending, a count missing, too many programs", () => {
    const c = block.config as { ns: number[]; series: { counts: number[] }[] };
    expect(readGrowth({ ...c, ns: [4, 2, 8] })).toBeNull();
    expect(readGrowth({ ...c, series: [{ ...c.series[0], counts: [1, 2] }] })).toBeNull();
    expect(readGrowth({ ...c, series: Array(5).fill(c.series[0]) })).toBeNull();
    expect(readGrowth(undefined)).toBeNull();
  });
  it("the axis tops and the ratios", () => {
    expect([0, 1, 7, 45, 64, 1000, 4097].map(niceTop)).toEqual([1, 1, 10, 50, 100, 1000, 5000]);
    expect([ratio(16, 64), ratio(3, 4), ratio(0, 4)]).toEqual(["4", "1.3", null]);
  });
});

describe("the «الحل» window with what DS2 added", () => {
  const spec = { title: "حل: ضعف", steps: ["نضرب في 2."], code: "static int Twice(int n)\n{\n    return n * 2;\n}", prove: { run: "Console.Write(Twice(4));", out: "8" }, hints: ["فكّر في الضرب.", "كم مرة نأخذ `n`؟"], efficiency: "`O(1)`: عملية واحدة.",
    tests: [{ given: "`n = 0`", run: "Console.Write(Twice(0));", out: "0" }, { given: "`n = -3`", run: "Console.Write(Twice(-3));", out: "-6" }], mistakes: ["جمع 2 بدل الضرب."], alternative: { why: "الجمع:", code: "static int Twice(int n)\n{\n    return n + n;\n}", run: "Console.Write(Twice(4));", out: "8" } };
  it("the hints come one at a time before the button; the rest is in the window only", async () => {
    render(<LearningActivityHost block={{ id: "s", ...SOLUTION(spec) } as GuidedBlock} courseId="DS" />);
    const ask = await screen.findByRole("button", { name: /أعطني تلميحًا/ });
    expect(document.body.textContent).not.toContain("فكّر في الضرب");
    fireEvent.click(ask);
    expect(document.body.textContent).toContain("فكّر في الضرب");
    expect(document.body.textContent).not.toContain("كم مرة نأخذ");
    fireEvent.click(screen.getByRole("button", { name: /تلميح آخر/ }));
    expect(screen.queryByRole("button", { name: /تلميح/ })).toBeNull();
    expect(document.body.textContent).not.toContain("O(1)");
    fireEvent.click(screen.getByRole("button", { name: "الحل" }));
    await waitFor(() => expect(screen.getByRole("dialog").textContent).toContain("O(1)"));
    const text = screen.getByRole("dialog").textContent!;
    for (const t of ["حالات اختبار", "-6", "أخطاء شائعة", "جمع 2 بدل الضرب", "حل آخر", "n + n"]) expect(text).toContain(t);
  });
  it("the tool refuses an edge case whose output is not what the program prints", () => {
    expect(() => SOLUTION({ ...spec, tests: [{ given: "`n = 1`", run: "Console.Write(Twice(1));", out: "3" }] })).toThrow(/prints "2"/);
  });
  it("the reader stays strict: an unknown key or a wrong shape is refused", () => {
    expect(readDsSolution({ checklist: [], answer: "x" })).toBeNull();
    expect(readDsSolution({ hints: [] })).toBeNull();
    expect(readDsSolution({ tests: [{ given: "a" }] })).toBeNull();
    expect(readDsSolution({ code: "x", checklist: ["y"] })).toEqual({ code: "x", checklist: ["y"] });
  });
});
