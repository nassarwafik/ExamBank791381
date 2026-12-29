// DS6 (docs/enterprise-ds6-final.md) — what the two independent reviews asked for, held on the built course.
import { describe, it, expect } from "vitest";
import { buildCourse, placeAnswer } from "../build-ds-course.mjs";
import { EXERCISE, program } from "./dsl.mjs";
import { buildCourse as buildBagrut, loadCourse } from "../build-bagrut-course.mjs";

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
  const HERE = "// ← اكتب هنا العملية المطلوبة";
  type Main = Block & { _prove: { out: string; prog: { code: string; lib: string | null; driver: string | null } } };
  it("a written exercise gives a ready program with the expected output, before the solution, and never the solution", () => {
    const blocks = EXERCISE(spec) as Main[];
    const main = blocks.find(b => b.code?.includes(HERE))!;
    expect(main.code).toContain("Console.WriteLine(Twice(-4));\n        // المتوقّع:\n        //   -8");
    expect(main.code).not.toContain("return 2 * n");
    expect(main._prove.out).toBe("6\n0\n-8\n");   // the exercise's example first, then the edge cases
    expect(blocks.indexOf(main)).toBe(blocks.length - 2);
  });
  it("what is proven is what the learner gets: the operation written at its place, and nothing hidden beside it", () => {
    const helper = "static string Star(int n)\n{\n    return n + \"*\";\n}", box = "public class Box\n{\n    public int V() { return 1; }\n}";
    const main = (EXERCISE({ ...spec, lib: helper, code: box + "\n" + spec.code, prove: { ...spec.prove, lib: helper }, tests: spec.tests.map(t => ({ ...t, run: t.run.replace("Twice(", "Star(Twice(").replace("));", ")));"), out: t.out + "*" })) }) as Main[]).find(b => b.code?.includes(HERE))!;
    expect(main.code).toContain("static string Star(int n)");
    expect(main.code).toContain("class Box");
    expect(main._prove.prog.lib).toBeNull();
    expect(main._prove.prog.driver).toBeNull();
    const [before, after] = main.code!.split(/[^\n]*\/\/ ← اكتب هنا العملية المطلوبة/);
    expect(main._prove.prog.code.startsWith(before.trimEnd()) && main._prove.prog.code.endsWith(after)).toBe(true);
    expect(program({ code: main._prove.prog.code }).id).toBe((main._prove.prog as unknown as { id: string }).id);
  });
  it("a check that a fixed answer passes is refused", () => {
    const edge = { ...spec, prove: { run: "Console.WriteLine(Twice(0));", out: "0" }, tests: [spec.tests[0], { given: "صفر ثانية", run: "Console.WriteLine(Twice(0));", out: "0" }] };
    expect(() => EXERCISE(edge)).toThrow(/accepts `Twice: return 0;`/);
  });
  it("an operation the question prints is not asked for again", () => {
    expect((EXERCISE({ ...spec, signature: spec.code }) as Main[]).some(b => b.code?.includes(HERE))).toBe(false);
  });
  it("the check program has an id of its own kind, so no other id of a page moves", async () => {
    const bagrut = await buildBagrut(await loadCourse("9899271")) as { modules: { lessons: Lesson[] }[] };
    const all = [...pages, ...bagrut.modules.flatMap(m => m.lessons.flatMap(l => l.pages))].flatMap(p => p.blocks).filter(b => b.code?.includes(HERE));
    expect(all.length).toBeGreaterThanOrEqual(82 + 28);
    expect(all.filter(b => !/-k\d\d$/.test(b.id)).map(b => b.id)).toEqual([]);
    expect(all.filter(b => !b.code!.includes("{   // مثال\n")).map(b => b.id)).toEqual([]);
    // the one exercise whose answer may stand in any order prints it sorted
    expect(all.find(b => b.id.endsWith("m01-l02-p04-k02"))!.code).toContain("ترتيب السلسلة حرّ");
  });
  it("every exercise of the bank has one", () => {
    const bank = pages.filter(p => p.id.includes("-l95-")).flatMap(p => p.blocks);
    const mains = bank.filter(b => b.code?.includes(HERE)).length;
    expect(mains).toBe(82);
  });
});
