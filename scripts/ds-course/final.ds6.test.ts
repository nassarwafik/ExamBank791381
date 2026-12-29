// DS6 (docs/enterprise-ds6-final.md) — what the two independent reviews asked for, held on the built course.
import { describe, it, expect } from "vitest";
import { buildCourse, placeAnswer } from "../build-ds-course.mjs";
import { EXERCISE } from "./dsl.mjs";

type Option = { id: string; text: string; correct?: boolean };
type Block = { id: string; type: string; code?: string; question?: { kind: string; prompt: string; options: Option[]; feedback?: unknown } };
type Lesson = { id: string; pages: { id: string; blocks: Block[] }[] };
const { modules } = buildCourse() as { modules: { id: string; lessons: Lesson[] }[] };
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const choice = pages.flatMap(p => p.blocks).filter(b => b.question?.kind === "multipleChoice");

describe("DS6 — the right option is not found by its place", () => {
  it("no place holds the right option in more than a third of the questions", () => {
    const at = [0, 0, 0, 0];
    for (const b of choice) at[b.question!.options.findIndex(o => o.correct)]++;
    expect(choice.length).toBeGreaterThan(200);
    expect(Math.max(...at) / choice.length, at.join(" / ")).toBeLessThan(1 / 3);
  });
  const ask = (texts: string[], right: number, explanation = "شرح.") => ({ id: "m01-l01-p01-b09", type: "practice", question: { kind: "multipleChoice", prompt: "؟", options: texts.map((text, i) => ({ id: "o" + (i + 1), text, ...(i === right ? { correct: true } : {}) })), feedback: { explanation } } });
  it("an option keeps its own id wherever it stands, so the answer key and saved work stay", () => {
    for (let i = 10; i < 40; i++) {
      const b = { ...ask(["أ", "ب", "ج", "د"], 1), id: "m01-l01-p01-b" + i };
      const o = placeAnswer(b).question.options as Option[];
      expect([...o].sort((x, y) => (x.id < y.id ? -1 : 1))).toEqual(b.question.options);
      expect(o.find(x => x.correct)!.id).toBe("o2");
    }
  });
  it("numbers in order, options that speak of the others and explanations that name a place stay as written", () => {
    for (const b of [ask(["1", "2", "3", "4"], 1), ask(["أ", "ب", "كل ما سبق"], 1), ask(["أ", "ب", "ج"], 1, "الخيار الثالث خطأ.")]) expect(placeAnswer(b)).toBe(b);
  });
});

describe("DS6 — the learner's own program", () => {
  const spec = {
    level: "مبتدئ", title: "ضعف", ask: "اكتب.", signature: "public static int Twice(int n)", input: "عدد", output: "ضعفه", keep: true,
    hints: ["واحد", "اثنان"], steps: ["نضرب."], code: "public static int Twice(int n)\n{\n    return 2 * n;\n}", efficiency: "`O(1)`",
    prove: { run: "Console.WriteLine(Twice(3));", out: "6" }, tests: [{ given: "صفر", run: "Console.WriteLine(Twice(0));", out: "0" }, { given: "سالب", run: "Console.WriteLine(Twice(-4));", out: "-8" }],
  };
  it("a written exercise gives a ready Main with the expected output, before the solution, and never the solution", () => {
    const blocks = EXERCISE(spec) as (Block & { _prove?: { out: string } })[];
    const main = blocks.find(b => b.code?.startsWith("static void Main()"))!;
    expect(main.code).toContain("Console.WriteLine(Twice(-4));\n        // المتوقّع:\n        //   -8");
    expect(main.code).not.toContain("return 2 * n");
    expect(main._prove!.out).toBe("0\n-8\n");
    expect(blocks.indexOf(main)).toBe(blocks.length - 2);
  });
  it("nearly every exercise of the bank has one", () => {
    const bank = pages.filter(p => p.id.includes("-l95-")).flatMap(p => p.blocks);
    const mains = bank.filter(b => b.code?.startsWith("static void Main()\n{\n    {   //")).length;
    expect(mains).toBeGreaterThanOrEqual(79);
  });
});
