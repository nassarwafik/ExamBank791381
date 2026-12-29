// DS4 (docs/enterprise-ds4-bagrut-solutions.md) — the layer around the exam questions: complete, proven with real C#, and beside the
// exam — never in it.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { COURSE, EXAMS, LAYER, UNITS } from "./index.mjs";
// @ts-expect-error — as above.
import { layerPrograms } from "./check.mjs";
// @ts-expect-error — as above.
import { withoutMain } from "./premium.mjs";
// @ts-expect-error — as above.
import { bare, execute } from "../../ds-course/dsl.mjs";
// @ts-expect-error — as above.
import { buildCourse } from "../../build-bagrut-course.mjs";

type Block = { id: string; type: string; origin?: string; title?: string };
type Course = { modules: { id: string; lessons: { pages: { id: string; title: string; blocks: Block[] }[] }[] }[] };
const pages = (c: Course) => c.modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const before = pages(buildCourse({ COURSE, UNITS: EXAMS }) as Course), after = pages(buildCourse({ COURSE, UNITS }) as Course);
const flat = (s: string) => (bare(s) as string).replace(/\r/g, "").trim();

describe("DS4 — the layer of the exam book", () => {
  it("every question of every exam has its entry, and no entry is without a question", () => {
    const asked = EXAMS.flatMap((u: { n: number; lessons: { pages: { title: string }[] }[] }) => u.lessons.flatMap(l => l.pages.flatMap(p => (/^السؤال (\d+)/.exec(p.title)?.[1] ? [u.n + "/" + /^السؤال (\d+)/.exec(p.title)![1]] : []))));
    const written = Object.entries(LAYER as Record<string, Record<string, unknown>>).flatMap(([n, x]) => Object.keys(x).map(q => n + "/" + q));
    expect(written.sort()).toEqual([...asked].sort());
    expect(asked).toHaveLength(32);
  });
  it("the exam is as it was: every block of the exam, and every check, has its id, its place and its text; what is added has ids of its own", () => {
    expect(after.map(p => p.id)).toEqual(before.map(p => p.id));
    before.forEach((p, i) => {
      const now = after[i].blocks, mine = now.filter(b => /-b\d+$/.test(b.id));
      for (const b of p.blocks) if (b.origin === "book" || b.type === "practice") expect(mine.find(x => x.id === b.id), b.id).toEqual(b);
      expect(now.filter(b => b.origin === "book").map(b => b.id)).toEqual(p.blocks.filter(b => b.origin === "book").map(b => b.id));
      const old = new Set(p.blocks.map(b => b.id));
      for (const b of now) if (!old.has(b.id)) expect(b.id).toMatch(/-[hk]\d\d$/);
      for (const b of now) if (/-[hk]\d\d$/.test(b.id)) expect(b.origin, b.id).toBe("teacher-enrichment");
    });
  });
  // The hashes were taken from the text published on `main` before this series (09d5b6fe). A deliberate correction of the exam's text
  // changes its page's line here, in a commit that says why.
  it("the published text of the exams is pinned, page by page", () => {
    const pinned = JSON.parse(readFileSync(new URL("./exam-text.sha256.json", import.meta.url), "utf8")) as Record<string, string>;
    const now = Object.fromEntries(after.map(p => [p.id, createHash("sha256").update(JSON.stringify(p.blocks.filter(b => b.origin === "book"))).digest("hex")]));
    expect(now).toEqual(pinned);
  });
  it("every program of the layer printed, with real C# and with the interpreter, what the page says", () => {
    const proofs = JSON.parse(readFileSync(new URL("./premium-proofs.json", import.meta.url), "utf8")) as Record<string, { out: string; error?: string }>;
    const list = layerPrograms() as { where: string; prog: { id: string }; out: string }[];
    expect(list.length).toBeGreaterThan(200);
    for (const x of list) {
      expect(proofs[x.prog.id], x.where + ": run node scripts/bagrut-course/9899271/check.mjs --write").toBeTruthy();
      expect(flat(proofs[x.prog.id].out), x.where).toBe(flat(x.out));
      expect(flat(execute(x.prog, 5000).out), x.where).toBe(flat(x.out));
    }
    expect(Object.keys(proofs).sort()).toEqual([...new Set(list.map(x => x.prog.id))].sort());
  });
  it("withoutMain takes out exactly the Main", () => {
    expect(withoutMain("static int F() { return 1; }\n\nstatic void Main()\n{\n    if (true) { F(); }\n}\n\nstatic int G() { return 2; }")).toBe("static int F() { return 1; }\n\n\nstatic int G() { return 2; }");
    expect(() => withoutMain("static int F() { return 1; }")).toThrow();
  });
});
