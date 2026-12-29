// EDU-15 (docs/enterprise-edu15-experience.md) — read from what the SERVER SENDS: a box's kind says what the box is, and the guide to the book
// promises only what the book has.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { BOX_KINDS, GUIDE_PAGE_ID, withExperience } from "./experience.mjs";

type Block = { id: string; type: string; kind?: string; title?: string; origin: string; spans?: { text: string }[]; headers?: string[]; rows?: string[][]; hints?: string[]; simulationType?: string };
type Page = { id: string; title: string; blocks: Block[] };
const DIR = path.resolve(__dirname, "../../api/src/data/learning-content/899271");
const PAGES: Page[] = fs.readdirSync(DIR).filter(f => /-m\d+\.json$/.test(f)).sort().flatMap(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")).lessons.flatMap((l: { pages: Page[] }) => l.pages));
const bare = (s = "") => s.replace(/[\u2066\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const boxes = PAGES.flatMap(p => p.blocks.filter(b => b.type === "callout").map(b => ({ ...b, page: p.id.slice(7), name: bare(b.title) })));

describe("one look for one meaning", () => {
  it("a box in the colour of a warning warns: a mistake, a danger or a difficulty; never an advice, a rule or a reminder", () => {
    const names = new Set(["انتبه", "أخطاء شائعة", "ثلاثة أخطاء شائعة", "المكدّس الفارغ" /* popping it is forbidden */, "صعوبات محتملة عند الطالب"]);
    expect(boxes.filter(b => b.kind === "warning" && !names.has(b.name)).map(b => b.id + " " + b.name)).toEqual([]);
    expect(boxes.filter(b => b.kind === "warning").length).toBeGreaterThan(12);
  });
  it("the same title has the same kind everywhere (a clarification shows its own label, not its title)", () => {
    const kinds = new Map<string, Set<string>>();
    for (const b of boxes) if (b.name && b.kind !== "clarification") kinds.set(b.name, (kinds.get(b.name) ?? new Set()).add(b.kind!));
    expect([...kinds].filter(([, k]) => k.size > 1).map(([n, k]) => n + ": " + [...k].join(", "))).toEqual([]);
  });
  it("each renamed box is there once, with its new kind, and its words untouched", () => {
    expect(Object.keys(BOX_KINDS)).toHaveLength(9);
    for (const [page, [title, kind]] of Object.entries(BOX_KINDS as Record<string, [string, string]>)) {
      const b = boxes.filter(x => x.page === page && x.name === title);
      expect(b.map(x => x.kind), page).toEqual([kind]);
      expect(b[0].spans!.map(s => s.text).join("").length, page).toBeGreaterThan(10);
    }
  });
  it("a box or a page that is gone stops the build", () => {
    const unit = { n: 2, lessons: [{ title: "س", pages: [{ title: "ص", blocks: [] }] }] };
    expect(() => withExperience([unit])).toThrow(/a box for no page/);
  });
});

describe("the guide to the book", () => {
  const guide = PAGES[0], [modes, legend] = guide.blocks.filter(b => b.type === "table");
  it("is the first page, and all of it is the book's own addition", () => {
    expect(guide.id).toBe("899271-" + GUIDE_PAGE_ID);
    expect(guide.blocks.every(b => b.origin === "teacher-enrichment")).toBe(true);
  });
  it("names the four modes in order, and every unit has what each one promises", () => {
    expect(modes.rows!.map(r => bare(r[0]))).toEqual(["تعلّم", "جرّب", "تدرّب", "اختبر نفسك"]);
    for (let n = 1; n <= 11; n++) {
      const pages = PAGES.filter(p => p.id.startsWith("899271-m" + String(n).padStart(2, "0"))), blocks = pages.flatMap(p => p.blocks);
      expect(blocks.some(b => b.type === "example" || b.type === "guided"), "a worked example in unit " + n).toBe(true);
      expect(blocks.some(b => b.type === "practice"), "questions in unit " + n).toBe(true);
      expect(pages.some(p => bare(p.title) === "مستواك في الوحدة " + n), "the levels of unit " + n).toBe(true);
    }
  });
  it("says «not on every page» and explains only the kinds of boxes the book uses", () => {
    expect(guide.blocks[0].spans!.map(s => s.text).join("")).toContain("لا تجد الأربعة في كل صفحة");
    expect(legend.rows).toHaveLength(6);
    // the names it gives are the titles the reader shows (a box's own title stands in the place of its kind)
    const named = legend.rows!.flatMap(r => [...bare(r[0]).matchAll(/«([^»]+)»/g)].map(m => m[1]));
    expect(named).toHaveLength(8);
    expect(named.filter(n => !boxes.some(b => b.name === n))).toEqual([]);
    for (const k of ["important", "warning", "tip", "remember", "summary"]) expect(boxes.some(b => b.kind === k), k).toBe(true);
    expect(PAGES.flatMap(p => p.blocks).some(b => b.type === "example")).toBe(true);
  });
  it("does not promise a hint: many questions show the explanation at once", () => {
    const text = modes.rows!.flat().map(bare).join(" ");
    expect(text).not.toContain("أسئلة بتلميحات");
    expect(text).toContain("إن وجدته");
  });
  it("asks nothing, so no answer and no Strength point depends on it", () => {
    expect(guide.blocks.filter(b => /practice|guided|simulation/.test(b.type))).toEqual([]);
  });
});
