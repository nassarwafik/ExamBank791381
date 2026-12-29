// EDU-09 (docs/enterprise-edu09-exam-sources.md) — every page of the two books says truly where it comes from: an official Bagrut exam, a
// translated mock exam, or the book itself; no mock is sourced as a Bagrut, no question of an exam is labelled enrichment.
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
// @ts-expect-error — authored JavaScript
import { loadCourse, buildCourse } from "../build-bagrut-course.mjs";
// @ts-expect-error — authored JavaScript
import { buildCourse as buildAutomata } from "../build-automata-course.mjs";
import { isFrameBlock } from "../automata-course/structure.mjs";   // EDU-02: the opening and closing pages; its lessons are read in another order, so the ids are sorted
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isCheckBlock } from "../automata-course/checks.mjs";   // EDU-07: a check has its own id (-q01)
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isFigure, STAR_PAGE_ID } from "../automata-course/figures.mjs";   // EDU-04: so has a figure (-v01); one page added
import { WORKED_PAGE_IDS } from "../automata-course/worked.mjs";   // EDU-03: pages added at the end of lessons after this baseline
import { isLevelBlock } from "../automata-course/levels.mjs";   // EDU-08: the pages of levels
import { isGuideBlock } from "../automata-course/experience.mjs";   // EDU-15: the guide to the book
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isWordOpsBlock } from "../automata-course/words-ops.mjs";   // EDU-17: two worked examples on words, pages of their own
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { isSynonymBlock } from "../automata-course/synonyms.mjs";   // EDU-17: the page of the terms

type Block = { id: string; type: string; origin: string; kind?: string; title?: string; spans?: { text: string }[]; rows?: string[][]; caption?: string };
type Page = { id: string; title: string; blocks: Block[]; source: { sourceNote?: string; exam?: string; pdfPageStart: number } };
type Module = { id: string; title: string; lessons: { title: string; pages: Page[] }[] };
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
const course = await loadCourse("899271b");
const modules: Module[] = buildCourse(course).modules;
const pages = (m: Module) => m.lessons.flatMap(l => l.pages);
const OFFICIAL = ["899271b-m01", "899271b-m02", "899271b-m03"];
const OWN = ["m01-l04-p05", "m06-l04-p05", "m08-l02-p04", "m08-l04-p05", "m09-l04-p05", "m10-l04-p02"].map(x => "899271b-" + x);

describe("the source of every page (899271b)", () => {
  it("36 pages: 35 of the official exams and one of the book; 67 pages: 62 of the mock exams and five of the book", () => {
    for (const m of modules) for (const p of pages(m)) {
      if (OWN.includes(p.id)) continue;
      const official = OFFICIAL.includes(m.id);
      expect(p.source.exam, p.id).toBe(official ? "official" : "mock");
      const note = p.source.sourceNote!;
      if (official) expect(note, p.id).toMatch(/^امتحان بجروت رسمي، نموذج 899271، /);
      else expect(note, p.id).toMatch(/^امتحان تجريبي [1-7] من إعداد GOOL وGuyAI \(ليس بجروت رسميًّا\)، مترجم من العبريّة$/);
      if (!official) expect(note).toContain(m.title);
      else expect(note).toContain(m.title.replace("بجروت ", ""));
    }
    expect(modules.flatMap(pages).length).toBe(103);
  });
  it("a page written for the book prints nothing as the exam's and says so", () => {
    for (const id of OWN) {
      const p = modules.flatMap(pages).find(x => x.id === id)!;
      expect(p.source.exam, id).toBeUndefined();
      expect(p.source.sourceNote, id).toMatch(/^صفحة من إعداد الكتاب، على سؤال من: /);
      expect(p.blocks.every(b => b.origin === "teacher-enrichment"), id).toBe(true);
    }
    // and no page of the exam carries one of these titles
    expect(modules.flatMap(pages).filter(p => /^(جرّب بنفسك|حلّ السؤال)/.test(p.title)).map(p => p.id).sort()).toEqual([...OWN].sort());
  });
  it("the solver's words about a drawing or a drill are not printed as the exam's", () => {
    for (const b of modules.flatMap(pages).flatMap(p => p.blocks)) {
      const t = (b.spans ?? []).map(s => s.text).join("");
      if (/^في الرسم كلمتان بالعبريّة|^قبل البناء/.test(t)) expect(b.origin, b.id).toBe("teacher-enrichment");
    }
  });
  it("the builder refuses an exam without its kind, and a page of the book with the exam's words", () => {
    const [first, ...rest] = course.UNITS;
    const with1 = (u: unknown) => ({ COURSE: course.COURSE, UNITS: [u, ...rest] });
    expect(() => buildCourse(with1({ ...first, exam: undefined }))).toThrow(/names its kind/);
    expect(() => buildCourse(with1({ ...first, exam: { kind: "bagrut", source: "x" } }))).toThrow(/names its kind/);
    expect(() => buildCourse(with1({ ...first, exam: { kind: "official", source: " " } }))).toThrow(/names its kind/);
    const lessons = first.lessons.map((l: { pages: object[] }, i: number) => (i === 1 ? { ...l, pages: l.pages.map(p => ({ ...p, own: true })) } : l));
    expect(() => buildCourse(with1({ ...first, lessons }))).toThrow(/prints a block as the exam's/);
  });
});

describe("«ما الذي من الامتحان؟» and the map, on the first page of every exam", () => {
  const about = (m: Module) => m.lessons[0].pages[0];
  const rows = (m: Module) => about(m).blocks.at(-1)!.rows!.map(r => r.map(bare));
  it("two blocks with ids of their own, after the page's blocks; the kind of the exam is named; no marking scheme is claimed", () => {
    for (const m of modules) {
      const pid = about(m).id.replace("899271b-", "");
      const [box, map] = about(m).blocks.slice(-2);
      expect([box.id, map.id]).toEqual([pid + "-s01", pid + "-s02"]);
      expect(modules.flatMap(pages).flatMap(p => p.blocks).filter(b => /-s\d\d$/.test(b.id)).length).toBe(20);
      expect([box.type, box.caption]).toEqual(["table", "ما الذي من الامتحان، وما الذي من الكتاب؟"]);
      const text = box.rows!.flat().join("\n");
      expect(box.rows![0][1]).toBe(OFFICIAL.includes(m.id) ? "امتحان بجروت رسمي" : "امتحان تجريبي، ليس بجروت رسميًّا. النصّ هنا ترجمة");
      expect(text).toContain("لا يعرض الكتاب سلّم تصحيح رسميًّا");
    }
  });
  it("a row for every question page, in order", () => {
    for (const m of modules) {
      const titles = m.lessons.slice(1).flatMap(l => l.pages).map(p => bare(p.title));
      expect(rows(m).map(r => titles.findIndex(t => t.startsWith(r[0]))).every(i => i >= 0)).toBe(true);
      expect(rows(m).length).toBe(titles.length);
    }
  });
  it("the map tells kinds only — a fixed vocabulary, so it can never give an answer away", () => {
    const words = new Set(modules.flatMap(rows).flatMap(r => [r[1], r[2]]).flatMap(t => t.split("؛ ")));
    expect([...words].sort()).toEqual([
      "إكمال آلة معطاة", "اختيار من متعدد", "برهان مكتوب", "برهان مكتوب (بناء الآلة هنا تدريب إضافي من الكتاب)", "بناء آلة", "بناء آلة (الكلمات الثلاث للتدريب من الكتاب)",
      "تبني الآلة في المختبر (بلا فحص آليّ)", "تبني الآلة كاملة ويفحصها الخادم", "تبني الآلة ويفحصها الخادم", "تشغّل الآلة خطوة بخطوة",
      "تكتب أوّلًا وتراجع بنفسك (بلا فحص آليّ)", "صحيح / غير صحيح", "قرار", "قرار لكل حالة، مع تفسير", "قرار لكل كلمة، مع تعليل", "قرار، مع تعليل أو مثال مناقض",
      "قرار: نظاميّة أم لا، مع تعليل", "كتابة الجواب", "كتابة جواب قصير", "كتابة كلمات مناسبة", "ليس من الامتحان: من إعداد الكتاب", "متابعة الآلة وكتابة الشريط الأخير",
    ].sort());
  });
  it("where the book's way differs from the exam's demand, the map keeps the demand", () => {
    const row = (mid: string, q: string) => rows(modules.find(m => m.id === "899271b-" + mid)!).find(r => r[0] === q)!;
    expect(row("m02", "السؤال 8 ب")[1]).toMatch(/^برهان مكتوب/);
    expect(row("m08", "السؤال 7 ب")[1]).toMatch(/^بناء آلة/);
    expect(row("m08", "السؤال 8 ج").slice(1)).toEqual(["إكمال آلة معطاة", "تبني الآلة كاملة ويفحصها الخادم"]);
    expect(row("m01", "السؤال 10 أ (1)").slice(1)).toEqual(["كتابة الجواب", "اختيار من متعدد"]);
    expect(modules.flatMap(rows).filter(r => /^(جرّب بنفسك|حلّ السؤال)/.test(r[0])).map(r => r[1])).toEqual(Array(6).fill("ليس من الامتحان: من إعداد الكتاب"));
  });
});

describe("the Bagrut questions of 899271 come from the course's slides", () => {
  const book: Module[] = buildAutomata().modules;
  const bagrut = book.flatMap(pages).filter(p => /^بجروت /.test(bare(p.title)));
  const text = (b: Block) => bare((b.spans ?? []).map(s => s.text).join(""));
  it("each of the six pages ends by saying so, names the exam as the slides do, and claims no official solution", () => {
    expect(bagrut.map(p => p.id.slice(7))).toEqual(["m03-l06-p01", "m03-l06-p03", "m05-l04-p01", "m11-l01-p01", "m11-l01-p03", "m11-l02-p02"]);
    for (const p of bagrut) {
      const last = p.blocks.at(-1)!;
      expect([last.title, last.origin, last.kind], p.id).toEqual(["من أين هذا السؤال؟", "teacher-enrichment", "important"]);
      expect(text(last)).toContain("لم نقارنه بملف الامتحان الأصلي");
      expect(text(last)).toContain(/20\d\d/.exec(bare(p.title))![0]);
      // the deck and the slides are those of the page's own source
      expect(text(last), p.id).toContain(p.source.sourceNote!.replace(" · ", "، "));
    }
  });
  it("the table of errors is never called a marking scheme", () => {
    expect(JSON.stringify(book).match(/سلّم التصحيح/g)).toBeNull();
    expect(text(bagrut[4].blocks.at(-1)!)).toContain("ليس سلّم تصحيح رسميًّا");
  });
  it("no published block id moved: without the six notes the ids and kinds are the baseline's", () => {
    const ids = book.flatMap(pages).flatMap(p => p.blocks).filter(b => b.title !== "من أين هذا السؤال؟" && !/^m03-l02-p0[34]-/.test(b.id) /* the aa lesson (EDU-05) came through main later */ && !WORKED_PAGE_IDS.some(id => b.id.startsWith(id + "-")) && !isFrameBlock(b.id) && !isCheckBlock(b.id) && !isFigure(b.id) && !isLevelBlock(b.id) && !isGuideBlock(b.id) && !b.id.startsWith(STAR_PAGE_ID) && !isWordOpsBlock(b.id) && !isSynonymBlock(b.id)).map(b => b.id + " " + b.type).sort();
    expect(createHash("sha256").update(ids.join("\n")).digest("hex")).toBe("473424c8067035327c857d35bf61f16f6c1ccd8a28c5f9c491cf953897762943");
  });
});
