// @vitest-environment happy-dom
import { describe, it, expect } from "vitest";
import { readDsTrace, sceneOf, extrasOf, indexOf, parseIndex, type DsObj, type DsFrame, type DsStep, type DsVal } from "../learning/activities/ds";
import { traceTable } from "./traceInsights";

// CE8a (docs/enterprise-csharp-editor-review-ce.md §18) — the index arrow for a WIDER index: a[i + j], a[n - i - 1], a[2 * i + 1],
// a[(lo + hi) / 2], a[a.Length - 1]. The recorder (tools/csharp-lab/Tracer.cs, option `exprs`) writes the index as the program wrote
// it, without spaces, in a small grammar: names, whole numbers 0..9999, + - * / %, parentheses, and name.Length / name.Count — at most
// 40 characters, at least one name. The page reads exactly that grammar and computes the cell as C# does (integer division toward 0,
// the remainder's sign from the left side); a value it cannot know for sure (a clipped array's Length, a missing variable, ÷ 0) is no
// arrow, never a wrong one. The recorder's side is proven in Chromium by tools/csharp-lab/golden.mjs.

const main = (vars: DsFrame["vars"] = []): DsFrame[] => [{ name: "Main", vars }];
const num = (s: string): DsVal => ({ t: "v", s });
const trace = (pointers: unknown) => ({ code: "a\nb", out: "", steps: [{ l: 1, n: "", f: main(), h: [], o: 0 }], pointers });

describe("CE8a — the grammar", () => {
  it("reads names, numbers, + - * / %, parentheses and .Length / .Count; nothing else", () => {
    for (const ok of ["i", "j+1", "i+j", "n-i-1", "2*i+1", "(lo+hi)/2", "a.Length-1", "list.Count-1", "i%3", "0+i", "k+9999", "(i)", "((i+1)*2)"])
      expect(parseIndex(ok), ok).not.toBeNull();
    for (const bad of ["", "1", "1+2", "i + j", "j+01", "+1", "-i", "j+-1", "a[0]", "f(i)", "i.X", "a.Length.Count", "i++", "(i", "i)", "i+", "x".repeat(41), "i+10000", "i/", "٣+i", "أ+1"])
      expect(parseIndex(bad), bad).toBeNull();
  });
  it("the reader takes the wider indexes in a rich trace only, and refuses anything else", () => {
    const p = [["a", "i+j"], ["a", "n-i-1"], ["g", "(lo+hi)/2", "j"]];
    expect(readDsTrace(trace(p), undefined, true)!.pointers).toEqual(p);
    expect(readDsTrace(trace([["a", "i + j"]]), undefined, true)).toBeNull();
    expect(readDsTrace(trace([["a", "f(i)"]]), undefined, true)).toBeNull();
    expect(readDsTrace(trace(p))).toBeNull();
  });
});

describe("CE8a — the value, as C# computes it", () => {
  const arr = (n: number): DsObj => ({ id: 1, k: "array", type: "int[]", items: Array.from({ length: n }, (_, i) => String(i)) });
  const vars = new Map<string, DsVal>([["i", num("2")], ["j", num("3")], ["n", num("5")], ["lo", num("0")], ["hi", num("7")], ["m", num("-7")],
    ["a", { t: "ref", id: 1 }], ["s", num("\"abcd\"")], ["z", num("0")], ["x", num("1.5")]]);
  it("+ - * with precedence; / toward zero; % with the left side's sign; .Length of an array and a string", () => {
    expect(indexOf("i+j", vars)).toBe(5);
    expect(indexOf("n-i-1", vars)).toBe(2);
    expect(indexOf("2*i+1", vars)).toBe(5);
    expect(indexOf("1+2*i", vars)).toBe(5);                                          // * before +
    expect(indexOf("n-i-1", vars)).toBe(2);                                          // left to right
    expect(indexOf("n-(i-1)", vars)).toBe(4);
    expect(indexOf("(lo+hi)/2", vars)).toBe(3);
    expect(indexOf("m/2", vars)).toBe(-3);
    expect(indexOf("m%3", vars)).toBe(-1);
    expect(indexOf("a.Length-1", vars, [arr(6)])).toBe(5);
    expect(indexOf("s.Length-1", vars)).toBe(3);
  });
  it("what it cannot know is no index: ÷ 0, a missing or non-whole variable, a clipped array's Length, a string with escapes", () => {
    expect(indexOf("i/z", vars)).toBeNull();
    expect(indexOf("i%z", vars)).toBeNull();
    expect(indexOf("q+1", vars)).toBeNull();
    expect(indexOf("x+1", vars)).toBeNull();
    expect(indexOf("a.Length-1", vars)).toBeNull();                                  // no objects given
    expect(indexOf("a.Length-1", vars, [arr(40)])).toBeNull();                       // 40 = the drawing's limit: maybe clipped
    expect(indexOf("s.Length", new Map([["s", num("\"a\\\"b\"")]]))).toBeNull();
    expect(indexOf("i.Length", vars)).toBeNull();
  });
});

describe("CE8a — the drawing and the table", () => {
  const ARR: DsObj[] = [{ id: 1, k: "array", type: "int[]", items: ["5", "3", "8", "1", "9"] }];
  const frames = main([["a", { t: "ref", id: 1 }], ["i", num("1")], ["j", num("2")], ["n", num("5")]]);
  it("a[i + j] and a[n - i - 1]: arrows named as written, on the computed cells; a[a.Length - 1] on the last", () => {
    expect(sceneOf(frames, ARR, [["a", "i+j"], ["a", "n-i-1"], ["a", "a.Length-1"]]).rows[0].marks).toEqual([
      { name: "i+j", at: 3, top: true }, { name: "n-i-1", at: 3, top: true }, { name: "a.Length-1", at: 4, top: true }]);
  });
  it("out of the array: no arrow", () => {
    expect(sceneOf(frames, ARR, [["a", "n+i"], ["a", "i-j-1"]]).rows[0].marks).toEqual([]);
  });
  it("a string s[s.Length - 1 - i] and a grid g[i + j, n - 4]", () => {
    const step: DsStep = { line: 1, note: "", out: "", error: false, objs: [{ id: 2, k: "grid", type: "int[,]", rows: [["1", "2"], ["3", "4"], ["5", "6"], ["7", "8"]] }],
      frames: main([["s", num("\"abc\"")], ["i", num("1")], ["j", num("2")], ["n", num("5")], ["g", { t: "ref", id: 2 }]]) };
    const x = extrasOf(step, [["s", "s.Length-1-i"], ["g", "i+j", "n-4"]]);
    expect(x.texts[0].marks).toEqual([{ name: "s.Length-1-i", at: 1, top: true }]);
    expect(x.grids[0].mark).toEqual({ r: 3, c: 1, names: "i+j, n-4" });
  });
  it("the trace table has the column a[n-i-1] with the cell's value", () => {
    const cfg = readDsTrace({ code: "a", out: "", pointers: [["a", "n-i-1"]], steps: [{ l: 1, n: "", f: frames, h: ARR, o: 0 }] }, undefined, true)!;
    const t = traceTable(cfg, 0);
    expect(t.columns).toEqual(["i", "j", "n", "a[n-i-1]"]);
    expect(t.rows[0].cells).toEqual(["1", "2", "5", "1"]);
  });
});
