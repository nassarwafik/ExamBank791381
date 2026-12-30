// BNET5 (docs/enterprise-bnet-excellence.md) — «تدريب حسب النمط»: three questions of the book's own per topic, never called Bagrut questions; each
// names the exam question whose pattern it follows, leads to it, and is reached from the exam questions of its topic. No link is invented.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse, loadCourse } from "../../../../build-bagrut-course.mjs";
// @ts-expect-error — plain ESM authoring data, untyped on purpose.
import { HELP } from "../../index.mjs";
// @ts-expect-error — plain ESM authoring data, untyped on purpose.
import { ORDER_OF_TOPICS, TRAIN, SENT_TO, TITLE_TELLS, TRAINING_TITLE_TELLS, trainPageId } from "./index.mjs";
// @ts-expect-error — the API is plain CommonJS
import { courseIndex } from "../../../../../api/src/lib/assistant/retrieval-index.js";

type Block = { id: string; type: string; origin?: string; studyEligible?: boolean; reviewPageId?: string; question?: { prompt: string } };
type Page = { id: string; title: string; revision?: true; keywords?: string[]; source: { sourceNote?: string; exam?: string }; blocks: Block[] };
const modules = (buildCourse(await loadCourse("791381b")) as { modules: { id: string; title: string; lessons: { title: string; pages: Page[] }[] }[] }).modules;
const pagesOf = (ms: typeof modules) => ms.flatMap(m => m.lessons.flatMap(l => l.pages));
const training = modules.find(m => m.id === "791381b-m12")!, exams = modules.filter(m => !/-m1[012]$/.test(m.id));
const byId = new Map(pagesOf(modules).map(p => [p.id, p]));
const H = HELP as Record<string, Record<string, { topic: string; level: number }>>;
const topicOf = (id: string) => H[id.slice(8, 11)]?.[id.slice(12)]?.topic;
const questions = training.lessons.slice(1);

describe("791381b — BNET5: the training by pattern", () => {
  it("every topic the exams ask has its lesson of three questions, from basic to advanced", () => {
    const asked = new Set(Object.values(H).flatMap(m => Object.values(m).map(e => e.topic)));
    expect(ORDER_OF_TOPICS.filter((t: string) => !asked.has(t))).toEqual(["rip", "eigrp"]);   // asked only inside a question of another topic
    expect([...asked].filter(t => !ORDER_OF_TOPICS.includes(t))).toEqual([]);
    expect(questions).toHaveLength(ORDER_OF_TOPICS.length);
    expect(JSON.stringify(training.lessons[0].pages[1]), "a topic without its exam questions").not.toContain('"—"');
    for (const q of Object.values(TRAIN as Record<string, { level: number }[]>)) expect(q.map(x => x.level)).toEqual([1, 2, 3]);
    for (const l of questions) l.pages.forEach((p, i) => expect(p.title, p.id).toMatch(new RegExp("^تدريب " + (i + 1) + " — ")));
  });
  it("a page is the book's: it says so, names the pattern's exam question and leads to that page; it gives no study points", () => {
    for (const l of questions) for (const p of l.pages) {
      expect(p.source.exam, p.id).toBeUndefined();
      expect(p.source.sourceNote, p.id).toMatch(/^سؤال تدريبي من إعداد الكتاب، على نمط: بجروت /);
      expect(p.revision, p.id).toBe(true);
      const answers = p.blocks.filter(b => b.type === "practice");
      expect(answers.length, p.id).toBeGreaterThan(0);
      expect(answers.every(b => b.studyEligible === false), p.id).toBe(true);
      if ((TITLE_TELLS as Set<string>).has(p.id.slice(8))) { expect(answers.some(b => b.reviewPageId), p.id).toBe(false); continue; }
      const to = answers.at(-1)!.reviewPageId!, unit = exams.find(m => to.startsWith(m.id + "-"))!;
      expect(p.source.sourceNote!.replace(/[\u2066-\u2069]/g, ""), p.id).toContain(unit.title + "، " + byId.get(to)!.title.split(" — ")[0]);
    }
  });
  it("each exam question leads to the training on its own pattern, or to the first of its topic, and every link in the book has its page", () => {
    let linked = 0, exact = 0;
    const unitTitle = (id: string) => modules.find(m => id.startsWith(m.id + "-"))!.title;
    for (const p of pagesOf(modules.filter(m => m !== training))) for (const b of p.blocks) if (b.reviewPageId?.startsWith("791381b-m12-")) {
      const name = "على نمط: " + unitTitle(p.id) + "، " + p.title.split(" — ")[0];
      const own = questions.flatMap(l => l.pages).filter(q => q.source.sourceNote!.replace(/[\u2066-\u2069]/g, "").endsWith(name));
      const first = "791381b-" + trainPageId(topicOf(p.id)!);
      const sent = (SENT_TO as Record<string, string>)[p.id.slice(8)];
      if (sent) expect(b.reviewPageId, b.id).toBe("791381b-" + trainPageId(sent));
      else if (own.length && (TRAINING_TITLE_TELLS as Set<string>).has(p.id.slice(8))) expect(own.map(q => q.id.replace(/-p\d+$/, "-p01")), b.id).toContain(b.reviewPageId);
      else if (own.length) { expect(own.map(q => q.id), b.id).toContain(b.reviewPageId); exact++; }
      else expect(b.reviewPageId, b.id).toBe(first);
      linked++;
    }
    expect(exact).toBeGreaterThan(80);
    expect(linked).toBe(Object.values(H).reduce((n, m) => n + Object.keys(m).length, 0));
    for (const p of pagesOf(modules)) for (const b of p.blocks) if (b.reviewPageId) expect(byId.has(b.reviewPageId), b.id + " → " + b.reviewPageId).toBe(true);
  });
  it("a page is found by its topic, and an exam question by its year too", () => {
    for (const m of exams) for (const p of m.lessons.flatMap(l => l.pages)) if (topicOf(p.id)) expect(p.keywords?.[0], p.id).toMatch(new RegExp("\\S+.* " + m.title.match(/20\d\d/)![0] + "$"));
    for (const l of questions) for (const p of l.pages) expect(p.keywords, p.id).toEqual([l.title]);
  });
  it("no question is copied: neither from an exam nor from another training page", () => {
    const seen = new Set(pagesOf(modules.filter(m => m !== training)).flatMap(p => p.blocks).map(b => b.question?.prompt)), twice: string[] = [];
    for (const l of questions) for (const p of l.pages) for (const b of p.blocks) if (b.question && b.question.prompt.length > 60) { if (seen.has(b.question.prompt)) twice.push(b.id); seen.add(b.question.prompt); }
    expect(twice).toEqual([]);
  });
  it("is no source of the assistant, and no solution of it is in a served body", () => {
    expect((courseIndex("791381b") as { passages: { pageId: string }[] }).passages.filter(x => String(x.pageId).includes("-m12-"))).toEqual([]);
    expect(readFileSync("api/src/data/learning-content/791381b/791381b-m12.json", "utf8")).not.toMatch(/"explanation"|"accept"|"correct":|خطأ شائع: /);
  });
});
