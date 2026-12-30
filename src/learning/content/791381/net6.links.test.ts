// NET6 (docs/enterprise-net6-reader.md) — the ends of the units name only what exists: the booklet's unit by its title, the bagrut question
// by its exam and number. A renamed unit or a moved question fails here instead of sending a student to a page that is not there.
import { describe, expect, it } from "vitest";
import { EXAM_MODULE_TITLE, UNIT_LINKS } from "./extra/net6";
import { COURSE_MODULE_LOADERS } from "../bundledModules";
import type { ContentModule } from "../types";
import { findLearningCourse } from "../../catalog";

const plain = (s: string) => s.replace(/[\u200e\u200f\u2066-\u2069]/g, "");
const load = async (course: string) => { const out = new Map<string, ContentModule>(); for (const [id, l] of Object.entries(COURSE_MODULE_LOADERS[course])) out.set(id, (await l()).default as ContentModule); return out; };
const [booklet, bagrut, book] = await Promise.all([load("791381s"), load("791381b"), load("791381")]);

describe("NET6 — «راجع وتدرّب» at the end of each unit", () => {
  it.each(UNIT_LINKS.map(u => [u.page, u] as const))("%s names what exists", (page, u) => {
    for (const [id, title] of u.booklet) expect(plain(booklet.get(id)?.title ?? "missing " + id)).toBe(title);
    for (const [id, exam, question] of u.exams) {
      const m = bagrut.get(id.slice(0, 11))!;
      expect(plain(m.title)).toBe(EXAM_MODULE_TITLE(exam));
      const p = m.lessons.flatMap(l => l.pages).find(x => x.id === id);
      expect(p, id).toBeDefined();
      expect(plain(p!.title).startsWith("السؤال " + question + " —"), id + " " + p!.title).toBe(true);
    }
    const pages = book.get(page.slice(0, 10))!.lessons.flatMap(l => l.pages);
    expect(pages.at(-1)!.id).toBe(page);
    expect(pages.at(-1)!.blocks.at(-1)!.id).toBe(page.slice(7) + "-l01");
  });
  it("calls the two books by their names in the catalog", () => {
    const boxes = [...book.values()].flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks))).filter(b => b.id.endsWith("-l01")).map(b => plain(JSON.stringify(b)));
    for (const id of ["791381s", "791381b"]) for (const b of boxes) expect(b).toContain(plain(findLearningCourse(id)!.title));
  });
  it("covers every teaching unit once (m28 is the summary, m29 and m30 are practice)", () => {
    const want = [...book.keys()].filter(id => !["791381-m28", "791381-m29", "791381-m30"].includes(id)).sort();
    expect(UNIT_LINKS.map(u => u.page.slice(0, 10)).sort()).toEqual(want);
    const text = [...book.values()].flatMap(m => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks))).filter(b => b.id.endsWith("-l01"));
    expect(text).toHaveLength(want.length);
  });
});
