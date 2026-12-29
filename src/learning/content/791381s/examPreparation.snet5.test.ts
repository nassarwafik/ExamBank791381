// SNET5 (docs/enterprise-snet5-exam-preparation.md) — «الاستعداد للامتحان» (m42):
//   • the minutes of a revision path are not a wish: each is at least what the page's own words and questions take, and the total is their sum;
//   • every step opens a real page of the booklet;
//   • a lesson and a Bagrut question are named only as they stand in the two other books.
import { describe, it, expect } from "vitest";
import m42 from "./modules/m42";
import manifest from "./manifest";
import teaching from "../791381/manifest";
import bagrut from "../791381b/manifest";
import { loadBundledModuleContent } from "../bundledModules";
import type { ContentPage, ListBlock } from "../types";

const lists = m42.lessons.flatMap(l => l.pages).flatMap(p => p.blocks).filter((b): b is ListBlock => b.type === "list");
const minutesOf = (s: string) => { const m = s.match(/دقيقة واحدة|دقيقتان|(\d+) (?:دقائق|دقيقة)/); return !m ? null : m[1] ? Number(m[1]) : m[0] === "دقيقتان" ? 2 : 1; };
const paths = lists.filter(l => l.items.some(i => i.note && minutesOf(i.note) !== null && /^[^:]*$/.test(i.note)));

const DATA = new Set(["id", "type", "origin", "kind", "style", "source", "dir", "columnDirs", "language", "visualId", "alt", "reviewPageId", "variant", "accept", "explanation", "guidedType", "steps", "capabilities"]);
const words = (v: unknown): number => typeof v === "string" ? v.trim().split(/\s+/).length : Array.isArray(v) ? v.reduce<number>((a, x) => a + words(x), 0)
  : v && typeof v === "object" ? Object.entries(v).reduce((a, [k, x]) => DATA.has(k) ? a : a + words(x), 0) : 0;
/** 100 words a minute, 45 seconds a question, 12 seconds a card, 8 minutes a network to build. */
function minutes(page: ContentPage): number {
  let t = 0;
  for (const b of page.blocks) {
    if (b.type === "practice") t += 0.75 + words(b.question) / 100;
    else if (b.type === "guided" && b.guidedType === "flashcards") t += 0.2 * (b.config as { cards: unknown[] }).cards.length;
    else if (b.type === "simulation") t += 8;
    else if (b.type === "practice-table" || b.type === "exam-item") t += 1.5;
    else t += words(b) / 100;
  }
  return t;
}

describe("791381s m42 — exam preparation", () => {
  it("a path's minutes cover each page's own words and questions, and its title carries their sum", async () => {
    expect(paths.length).toBeGreaterThanOrEqual(20);
    const cache = new Map<string, ContentPage>();
    for (const id of new Set(paths.flatMap(p => p.items.map(i => i.pageId!.slice(0, 11))))) for (const l of (await loadBundledModuleContent("791381s", id)).lessons) for (const p of l.pages) cache.set(p.id, p);
    for (const path of paths) {
      let sum = 0;
      for (const it of path.items) {
        const m = minutesOf(it.note!)!;
        expect(m, path.title + " → " + it.pageId).toBeGreaterThanOrEqual(Math.floor(minutes(cache.get(it.pageId!)!)));
        sum += m;
      }
      expect(minutesOf(path.title!), path.title).toBe(sum);
    }
  }, 30000);

  it("the ten minute, half hour and one hour paths fit their time", () => {
    const total = (n: number) => m42.lessons[0].pages[n].blocks.filter((b): b is ListBlock => b.type === "list").reduce((a, b) => a + minutesOf(b.title!)!, 0);
    expect(total(1)).toBeLessThanOrEqual(10);
    expect(total(2)).toBeLessThanOrEqual(30);
    expect(total(3)).toBeLessThanOrEqual(60);
  });

  it("every step opens a page of the booklet", () => {
    const pages = new Set(manifest.modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => p.id))));
    const steps = lists.flatMap(l => l.items).filter(i => i.pageId);
    expect(steps.length).toBeGreaterThan(120);
    for (const s of steps) expect(pages.has(s.pageId!), s.pageId).toBe(true);
  });

  it("the thirty topics name lessons of 791381 and questions of 791381b exactly as those books have them", () => {
    const lessonTitles = new Set(teaching.modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => p.title))));
    const questions = new Set(bagrut.modules.flatMap(m => m.lessons.flatMap(l => l.pages.map(p => m.title + ": " + p.title))));
    const topics = lists.flatMap(l => l.items).filter(i => /^u\d+$/.test(i.id));
    expect(topics.map(t => t.id)).toEqual(Array.from({ length: 30 }, (_, i) => "u" + (i + 1)));
    let named = 0;
    for (const t of topics) {
      const found = [...t.text.map(s => s.text).join("").matchAll(/«([^»]+)»/g)].map(m => m[1]);
      expect(found.length, t.id).toBeGreaterThan(0);
      for (const f of found) expect(lessonTitles.has(f), t.id + " " + f).toBe(true);
      const asked = [...questions].filter(q => t.text.some(s => s.text.includes("[" + q + "]")));
      expect(asked.length, t.id).toBe(t.text.map(s => s.text).join("").split("[بجروت").length - 1 + t.text.map(s => s.text).join("").split("[امتحان").length - 1);
      named += asked.length;
    }
    expect(named).toBeGreaterThanOrEqual(50);
  });
});
