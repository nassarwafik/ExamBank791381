// @vitest-environment happy-dom
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { readDsTrace, sceneOf, extrasOf, type DsObj, type DsFrame, type DsStep } from "../learning/activities/ds";
import DsTraceView from "../learning/activities/DsTraceView";
import { traceTable } from "./traceInsights";

// CE7 (docs/enterprise-csharp-editor-review-ce.md §17, the review's §2.5f) — the visual run's index arrow for a[i + 1]:
//   • the recorder (tools/csharp-lab/Tracer.cs, option `offsets`) writes an index as a plain name «j» or as «j+1» / «i-1»: a name and a
//     whole number 1..99, no spaces (a[1 + i] is written «i+1»). The reader takes exactly that, in a rich trace only — anything else
//     (spaces, 0, 100, «1+i», j*2, an array that is not a plain name) makes the trace unreadable, as before;
//   • the drawing marks the cell the expression points at — named «j+1» — in an array, a string and a grid; out of range: no mark;
//   • the trace table (V15) has the column a[j+1] with that cell's value.
// The recorder's side is proven in Chromium by tools/csharp-lab/golden.mjs.

afterEach(cleanup);
const main = (vars: DsFrame["vars"] = []): DsFrame[] => [{ name: "Main", vars }];
const trace = (pointers: unknown, h: unknown[] = [], f: unknown = main()) => ({ code: "a\nb\nc", out: "", steps: [{ l: 1, n: "", f, h, o: 0 }], pointers });
const num = (s: string) => ({ t: "v" as const, s });

describe("CE7 — the reader", () => {
  it("rich: an index «j+1» / «i-1» (a name and 1..99) is read, in a pair and in a grid's triple", () => {
    const pointers = [["a", "j"], ["a", "j+1"], ["a", "i-1"], ["g", "i+1", "j"], ["a", "k+99"]];
    expect(readDsTrace(trace(pointers), undefined, true)!.pointers).toEqual(pointers);
  });
  it("anything else is unreadable: spaces, a leading zero, a sign alone, an array that is not a plain name; and never without rich", () => {
    // CE8a (§18) widened the index on purpose: «j+0», «j+100», «1+j», «j*2», «i+j» are read now (visualRun.ce8a.test.tsx)
    for (const bad of [["a", "j + 1"], ["a+1", "i"], ["a", "j+01"], ["a", "+1"], ["a", "j+-1"], ["أ", "i"]])
      expect(readDsTrace(trace([bad]), undefined, true)).toBeNull();
    for (const wider of [["a", "j+0"], ["a", "j+100"], ["a", "1+j"], ["a", "j*2"], ["a", "i+j"]])
      expect(readDsTrace(trace([wider]), undefined, true)!.pointers).toEqual([wider]);
    expect(readDsTrace(trace([["a", "j+1"]]))).toBeNull();
  });
});

describe("CE7 — the drawing", () => {
  const ARR: DsObj[] = [{ id: 1, k: "array", type: "int[]", items: ["5", "3", "8", "1"] }];
  const at = (vars: DsFrame["vars"], pointers: string[][]) => sceneOf(main([["a", { t: "ref", id: 1 }], ...vars]), ARR, pointers).rows[0].marks;
  it("a[j] and a[j + 1]: two arrows, «j» on its cell and «j+1» on the next", () => {
    expect(at([["j", num("1")]], [["a", "j"], ["a", "j+1"]])).toEqual([{ name: "j", at: 1, top: true }, { name: "j+1", at: 2, top: true }]);
  });
  it("a[i - 1]; the cell past the end as for a[i]; before the start or further past: no arrow", () => {
    expect(at([["i", num("2")]], [["a", "i-1"]])).toEqual([{ name: "i-1", at: 1, top: true }]);
    expect(at([["j", num("3")]], [["a", "j+1"]])).toEqual([{ name: "j+1", at: 4, top: true }]);
    expect(at([["i", num("0")]], [["a", "i-1"]])).toEqual([]);
    expect(at([["j", num("4")]], [["a", "j+1"]])).toEqual([]);
    expect(at([["j", num("x")]], [["a", "j+1"]])).toEqual([]);
    expect(at([], [["a", "j+1"]])).toEqual([]);
  });
  it("a string s[i + 1] and a grid g[i + 1, j]", () => {
    const step: DsStep = { line: 1, note: "", out: "", error: false, objs: [{ id: 2, k: "grid", type: "int[,]", rows: [["1", "2"], ["3", "4"]] }],
      frames: main([["s", num("\"abc\"")], ["i", num("0")], ["j", num("1")], ["g", { t: "ref", id: 2 }]]) };
    const x = extrasOf(step, [["s", "i+1"], ["g", "i+1", "j"]]);
    expect(x.texts).toEqual([{ name: "s", chars: ["a", "b", "c"], marks: [{ name: "i+1", at: 1, top: true }] }]);
    expect(x.grids[0].mark).toEqual({ r: 1, c: 1, names: "i+1, j" });
  });
  it("the view draws «j+1» above its cell and says it", () => {
    const cfg = readDsTrace(trace([["a", "j"], ["a", "j+1"]], ARR, main([["a", { t: "ref", id: 1 }], ["j", num("0")]])), undefined, true)!;
    render(<DsTraceView cfg={cfg} epoch={1} />);
    const img = screen.getByRole("img", { name: /^المصفوفة a \(int\[\]\)/ });
    expect(img.getAttribute("aria-label")).toBe("المصفوفة a (int[]): 0: 5، 1: 3، 2: 8، 3: 1، j = 0، j+1 = 1");
    expect([...img.querySelectorAll("text")].map(t => t.textContent)).toContain("j+1");
  });
  it("the trace table has the column a[j+1] with the cell's value", () => {
    const cfg = readDsTrace({ code: "a\nb", out: "", pointers: [["a", "j"], ["a", "j+1"]], steps: [
      { l: 1, n: "", f: main([["a", { t: "ref", id: 1 }], ["j", num("0")]]), h: ARR, o: 0 },
      { l: 2, n: "", f: main([["a", { t: "ref", id: 1 }], ["j", num("2")]]), o: 0 }] }, undefined, true)!;
    const t = traceTable(cfg, 1);
    expect(t.columns).toEqual(["j", "a[j]", "a[j+1]"]);
    expect(t.rows.map(r => r.cells)).toEqual([["0", "5", "3"], ["2", "8", "1"]]);
  });
});
