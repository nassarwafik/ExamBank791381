// BGR14 — «بجروتي+»: two levels of one subject that share questionnaires (the school's corrected table, design record §28).
// Computer Science 3 units is 899371 70 % + 899373 30 %; 5 units is the same two (30 % + 30 %) and 899271 40 %. A workbook's final
// column of each level must still be recognised from what its formula reads — a tie in the vote is settled by the one level ALL of
// whose questionnaires the formula read, the smallest such; anything else stays reported, never guessed. Synthetic data only.
import { describe, it, expect } from "vitest";
import { analyzeWorkbook, type GridCell } from "./workbook";
import { compileRuleSet } from "../engine/rules";
import { SEED_RULE_SET } from "../seedRuleSet";

const C = compileRuleSet(SEED_RULE_SET);
const sheetWith = (finals: Record<string, (r: number) => GridCell>) => {
  const cells: Record<string, GridCell> = { A1: { v: "ת.ז." }, B1: { v: "שם התלמיד" }, C1: { v: "ציון 899371" }, D1: { v: "ציון 899373" }, E1: { v: "ציון 899271" } };
  const cols = Object.keys(finals);
  cols.forEach((col, i) => { cells[col + "1"] = { v: "סופי " + (i + 1) }; });
  for (let r = 2; r <= 4; r++) {
    Object.assign(cells, { ["A" + r]: { v: "00000000" + r }, ["B" + r]: { v: "תלמיד " + r }, ["C" + r]: { v: 80 }, ["D" + r]: { v: 90 }, ["E" + r]: { v: 70 } });
    for (const col of cols) cells[col + r] = finals[col](r);
  }
  return analyzeWorkbook({ sheets: [{ name: "יב 9", merges: [], cells }] }, C);
};
const finalsOf = (a: ReturnType<typeof analyzeWorkbook>) => a.sheets[0].columns.filter(c => c.role.kind === "final").map(c => [c.col, c.role.kind === "final" ? c.role.subjectId : null]);

describe("BGR14 — the final columns of Computer Science 3 and 5, which share 899371 and 899373", () => {
  it("3 units reads 899371 + 899373 only: Computer Science 3; 5 units reads the three: Computer Science 5 — and both agree with the engine", () => {
    const a = sheetWith({ F: r => ({ f: `ROUND(C${r}*0.7+D${r}*0.3,0)`, v: 83 }), G: r => ({ f: `ROUND(C${r}*0.3+D${r}*0.3+E${r}*0.4,0)`, v: 79 }) });
    expect(finalsOf(a)).toEqual([["F", "cs"], ["G", "cs5"]]);
    expect(a.findings.filter(f => f.kind === "finalColumnUnknown")).toEqual([]);
    expect(a.differences).toEqual([]);
  });
  it("a broken formula still tells the two apart by the columns it reads", () => {
    const a = sheetWith({ F: r => ({ f: `ROUND(C${r}*0.7+#REF!*0.3,0)+D${r}*0`, e: "#REF!" }) });
    expect(finalsOf(a)).toEqual([["F", "cs"]]);
  });
  it("a final that reads ONE shared questionnaire alone is not guessed: reported as unknown", () => {
    const a = sheetWith({ F: r => ({ f: `ROUND(C${r}*1,0)`, v: 80 }) });
    expect(finalsOf(a)).toEqual([["F", null]]);
    expect(a.findings.filter(f => f.kind === "finalColumnUnknown").map(f => f.column)).toEqual(["F"]);
  });
});
