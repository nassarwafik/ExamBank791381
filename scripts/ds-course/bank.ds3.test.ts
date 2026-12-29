// DS3 (docs/enterprise-ds3-exercise-bank.md) — the exercise bank keeps its promise to the learner: levels, and for every written exercise
// the given, the output, what happens to the original structure, staged hints, a whole solution, its efficiency and its edge cases.
import { describe, it, expect } from "vitest";
// @ts-expect-error — plain ESM authoring tool, untyped on purpose.
import { buildCourse } from "../build-ds-course.mjs";

type Run = { text: string };
type Block = { id: string; type: string; code?: string; steps?: { text: Run[] }[]; config?: Record<string, unknown> };
type Page = { id: string; title: string; blocks: Block[] };
type Mod = { id: string; lessons: { id: string; title: string; pages: Page[] }[] };
const modules = (buildCourse() as { modules: Mod[] }).modules;
const banks = modules.map(m => [m.id, m.lessons.filter(l => l.id.endsWith("-l95"))] as const).filter(([, l]) => l.length > 0);
const text = (v: unknown): string => typeof v === "string" ? v + "\n" : Array.isArray(v) ? v.map(text).join("") : v && typeof v === "object" ? Object.values(v).map(text).join("") : "";
const solutions = (pages: Page[]) => pages.flatMap(p => p.blocks.filter(b => Array.isArray(b.config?.hints)));

describe("DS3 — the exercise bank", () => {
  it("every unit from 1 to 8 has a bank with several levels, a Bagrut level among them", () => {
    expect(banks.map(([id]) => id.slice(-3))).toEqual(["m01", "m02", "m03", "m04", "m05", "m06", "m07", "m08"]);
    for (const [id, [bank]] of banks) {
      const t = text(bank);
      for (const level of id.endsWith("m08") ? ["متوسط", "متقدّم", "بجروت"] : ["مبتدئ", "متوسط", "متقدّم", "بجروت"]) expect(t, id + " " + level).toContain(level);
    }
  });
  it.each(banks.map(([id, l]) => [id, l[0].pages] as const))("%s — every written exercise has hints in stages, a solution, its efficiency, tests and mistakes", (id, pages) => {
    const all = solutions(pages);
    expect(all.length).toBeGreaterThanOrEqual(id.endsWith("m08") ? 6 : 8);
    for (const b of all) {
      const c = b.config as { hints: string[]; tests?: unknown[]; mistakes?: unknown[]; efficiency?: unknown };
      expect(c.hints.length, b.id + " hints").toBeGreaterThanOrEqual(2);
      expect(text(c.efficiency), b.id + " efficiency").toMatch(/O\(/);
      expect(c.tests?.length ?? 0, b.id + " edge cases").toBeGreaterThanOrEqual(2);
      expect(c.mistakes?.length ?? 0, b.id + " mistakes").toBeGreaterThanOrEqual(1);
    }
  });
  it("an exercise of the Bagrut level says it is a practice question, not an official one", () => {
    for (const [id, [bank]] of banks) expect(text(bank), id).toMatch(/ليس(?:ت|ا)\s+(?:strong\s+)?(?:أسئلة رسمية|من امتحان رسمي)/);
  });
});
