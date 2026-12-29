// DS1 (docs/enterprise-ds1-teaching.md) — what every unit of the data-structures course must hold, read from the built course:
// a summary, a page of common mistakes where each mistake has its correction, and a check on every page the enrichment added.
// Fail-first: on DS2's head (91e1cf14) no unit has a summary or a mistakes page.
import { describe, it, expect } from "vitest";
// @ts-expect-error — plain ESM authoring tool, untyped on purpose.
import { buildCourse } from "../build-ds-course.mjs";

type Block = { id: string; type: string; question?: unknown };
type Page = { id: string; title: string; blocks: Block[] };
type Mod = { id: string; lessons: { id: string; title: string; pages: Page[] }[] };
const modules = (buildCourse() as { modules: Mod[] }).modules;
const pagesOf = (m: Mod) => m.lessons.flatMap(l => l.pages);
const text = (v: unknown): string => (typeof v === "string" ? v + "\n" : Array.isArray(v) ? v.map(text).join("") : v && typeof v === "object" ? Object.values(v).map(text).join("") : "").replace(/[\u2066\u2069]/g, "");
const own = (p: Page) => /-l9\d-|-p9\d$/.test(p.id);

describe("DS1 — every unit teaches, warns and sums up", () => {
  it.each(modules.map(m => [m.id, m] as const))("%s — summary, and mistakes with their corrections", (_, m) => {
    const pages = pagesOf(m);
    expect(pages.some(p => p.title.startsWith("ملخص الوحدة"))).toBe(true);
    const wrong = pages.filter(p => p.title.includes("أخطاء شائعة"));
    expect(wrong).toHaveLength(1);
    const t = text(wrong[0]);
    const corrections = t.match(/التصحيح|الصحيح|\/\/ ?صحيح/g)?.length ?? 0;
    if (!m.id.endsWith("m00")) expect(corrections, "corrections on " + wrong[0].id).toBeGreaterThanOrEqual(2);
  });
  it("every page the enrichment added asks the learner something, there or on the page after it; a summary asks nothing", () => {
    const asks = (p?: Page) => !!p?.blocks.some(b => b.type === "practice" || (b.type === "guided" && !!p.id.includes("-l95-")));
    const silent = modules.flatMap(m => m.lessons.flatMap(l => l.pages.filter((p, i) => own(p) && !p.title.startsWith("ملخص الوحدة") && !asks(p) && !asks(l.pages[i + 1])))).map(p => p.id);
    expect(silent).toEqual([]);
  });
  it("the last page of each unit from 1 on is still its exercises, which the course's own links open", () => {
    const last = modules.slice(1, 8).map(m => pagesOf(m).at(-1)!.title);
    expect(last.every(t => t.startsWith("تدريبات الوحدة"))).toBe(true);
  });
  it("no .NET collection stands where the curriculum's own class interface belongs", () => {
    const found = modules.flatMap(pagesOf).filter(own).filter(p => /System\.Collections|\bnew (?:List|LinkedList|Dictionary|HashSet)</.test(text(p))).map(p => p.id);
    expect(found).toEqual([]);
  });
});
