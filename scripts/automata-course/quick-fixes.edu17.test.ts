// EDU-17 (docs/enterprise-edu17-books-quick-fixes.md) — the quick fixes of the two automata books, read from what is served: the terms the
// two books write differently (§2), the worked examples on words (§3), short notation kept on one line (§4) and the givens on every question
// page (§5).
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import teachingManifest from "../../src/learning/content/899271/manifest";
import examManifest from "../../src/learning/content/899271b/manifest";
import { buildSearchIndex } from "../../src/learning/content/search";
import { createTitleKeywordSearchProvider, normalizeSearchText } from "../../src/learning/content/searchProvider";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { SYNONYMS, SYNONYM_PAGE_ID, withSynonymKeywords } from "./synonyms.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { SHORT_RUN, isolate } from "./rtl.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { GIVENS } from "../bagrut-course/899271b/givens.mjs";

type Block = { id: string; type: string; origin?: string; guidedType?: string; interactionType?: string; headers?: string[]; rows?: string[][]; [k: string]: unknown };
type Page = { id: string; title: string; blocks: Block[] };
type Lesson = { id: string; title: string; pages: Page[] };
const lessonsOf = (book: string): Lesson[] => readdirSync("api/src/data/learning-content/" + book).sort()
  .flatMap(f => (JSON.parse(readFileSync(`api/src/data/learning-content/${book}/${f}`, "utf8")) as { lessons: Lesson[] }).lessons);
const pagesOf = (book: string) => lessonsOf(book).flatMap(l => l.pages);
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");
const words = (x: unknown) => normalizeSearchText(bare(JSON.stringify(x)));
type Pair = { book: string; exam: string; en: string; bookKey: string; examKey: string; bookStems: string[]; examStems: string[] };
const pairs = SYNONYMS as Pair[];

describe("EDU-17 §2 — one table of the terms in each book, and the search knows both names", () => {
  const teach = pagesOf("899271"), exam = lessonsOf("899271b");
  it("every pair is used: the book's name in the teaching book, the exam's name in the Bagrut book", () => {
    expect(pairs.length).toBeGreaterThanOrEqual(12);
    const inTeach = words(teach.filter(p => p.id !== "899271-" + SYNONYM_PAGE_ID)), inExam = words(exam.flatMap(l => l.pages).map(p => [p.title, p.blocks.filter(b => !/-t01$/.test(b.id))]));
    for (const s of pairs) {
      expect(s.bookStems.some(x => inTeach.includes(x)), s.book).toBe(true);
      expect(s.examStems.some(x => inExam.includes(x)), s.exam).toBe(true);
      expect(s.en, s.book).toMatch(/^[A-Za-z ,-]+$/);
    }
  });
  it("the teaching book: one page of the table, in the first unit, every pair with its English name", () => {
    const page = teach.find(p => p.id === "899271-" + SYNONYM_PAGE_ID)!;
    expect(bare(page.title)).toBe("مصطلحات الكتاب ومصطلحات الامتحان");
    const table = page.blocks.find(b => b.type === "table")!;
    expect(table.headers).toEqual(["في هذا الكتاب", "في الامتحان", "بالإنجليزية"]);
    expect(table.rows!.map(r => r.map(bare))).toEqual(pairs.map(s => [s.book, s.exam, s.en]));
    for (const b of page.blocks) expect(b.origin, b.id).toBe("teacher-enrichment");
    // the owner decision: the definition names both
    const definition = teach.find(p => bare(p.title) === "ما المكدّس؟")!.blocks.find(b => b.type === "callout")!;
    expect(bare(JSON.stringify(definition))).toMatch(/أوتومات المكدّس.*في الامتحان: «أوتومات راصّة».*مكدّس.*في الامتحان: «راصّة»/);
  });
  it("the Bagrut book: the same table on the first page of every exam, before the map of the exam", () => {
    const about = exam.filter(l => l.title === "عن الامتحان").map(l => l.pages[0]);
    expect(about).toHaveLength(10);
    for (const p of about) {
      const at = p.blocks.findIndex(b => b.id.endsWith("-t01")), table = p.blocks[at];
      expect(p.blocks.slice(at + 1).map(b => b.id.slice(-3)), p.id).toEqual(["s01", "s02"]);
      expect(table.headers).toEqual(["في الامتحان", "في كتاب الشرح", "بالإنجليزية"]);
      expect(table.rows!.map(r => r.map(bare))).toEqual(pairs.map(s => [s.exam, s.book, s.en]));
      expect(table.origin).toBe("teacher-enrichment");
    }
  });
  const search = (manifest: typeof teachingManifest, q: string) =>
    createTitleKeywordSearchProvider(buildSearchIndex(manifest)).query(q, { courseId: manifest.courseId, allowedModuleIds: "all" });
  it("«نظاميّة» finds the teaching pages that say «منتظمة», and «منتظمة» the Bagrut pages that say «نظاميّة»", () => {
    const regular = search(teachingManifest, "نظاميّة");
    expect(regular.map(r => bare(r.title))).toContain("نحلّ معًا: منتظمة أم لا؟");
    expect(regular.filter(r => !normalizeSearchText(r.title).includes("نظامي")).length).toBeGreaterThan(5);
    const back = search(examManifest, "منتظمة");
    expect(back.map(r => bare(r.title))).toContain("السؤال 7 ب — اللغة L1: نظاميّة أم لا؟");
    expect(back.every(r => normalizeSearchText(r.title).includes("نظامي"))).toBe(true);
  });
  it("each pair finds pages both ways where a title uses one name", () => {
    for (const [q, title] of [["راصّة", "ما المكدّس؟"], ["يتلقّى", "أين الخطأ؟ كلمات تُقبل ولا يجب"], ["تيورينج", "آلة تورنغ: الفكرة"], ["ربط", "الانغلاق على التسلسل"],
      ["مقلوبة", "الانغلاق على العكس"], ["انغلاق كلين", "إثراء: النجمة والتعابير المنتظمة"], ["اللغة الفارغة", "اللغة الخالية والمهمة 11"]]) {
      expect(search(teachingManifest, q).map(r => bare(r.title)), q).toContain(title);
    }
    for (const [q, title] of [["مكدّس", "السؤال 10 ب — أوتومات راصّة"], ["تسلسل", "السؤال 10 أ (5) — ربط لغتين منتهيتين"], ["عكس", "السؤال 10 أ (2) — العكس"]]) {
      expect(search(examManifest, q).map(r => bare(r.title)), q).toContain(title);
    }
  });
  it("a title that is about something else gets no partner", () => {
    expect(withSynonymKeywords("نحلّ معًا: عدد b يقبل القسمة على 3")).toEqual([]);
    expect(withSynonymKeywords("مهام: التسلسل aa")).toEqual([]);
    expect(withSynonymKeywords("الانغلاق لا يُعكس")).toEqual([]);
    expect(withSynonymKeywords("أوتومات غير حتمي")).toEqual([]);
    expect(withSynonymKeywords("هل اللغة منتظمة؟", ["نظاميّة"])).toEqual(["نظاميّة"]);   // never twice
  });
  it("only the search terms of the manifest change: no page body is in the manifest", () => {
    for (const m of [teachingManifest, examManifest]) for (const p of m.modules.flatMap(x => x.lessons).flatMap(l => l.pages)) expect((p as { blocks?: unknown }).blocks, p.id).toBeUndefined();
  });
});

describe("EDU-17 §4 — a short run of notation stays on one line", () => {
  // a place a line may break at: a space, or after «|» and «-» without a word joiner (U+2060) — Chromium broke «{aⁿ | n ≥ 1}» after «|»
  const SPACE = / |[|-](?!\u2060)./u;
  const size = (s: string) => [...s.replace(/\u2060/g, "")].length;
  /** Every string served for both books, with where it was found. */
  const served = () => {
    const out: [string, string][] = [];
    const walk = (v: unknown, at: string) => {
      if (typeof v === "string") out.push([at, v]);
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, at + "/" + i));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, at + "/" + k);
    };
    for (const book of ["899271", "899271b"]) {
      walk(lessonsOf(book), book);
      walk(JSON.parse(readFileSync(`api/src/data/learning-check/${book}.json`, "utf8")), book + "-check");
    }
    return out;
  };
  it("no isolated run of up to " + 24 + " characters has a place to break at", () => {
    expect(SHORT_RUN).toBe(24);
    const strings = served(), bad: string[] = [];
    let runs = 0;
    for (const [at, s] of strings) for (const m of s.matchAll(/\u2066([^\u2066\u2069]*)\u2069/g)) {
      if (size(m[1]) > SHORT_RUN) continue;
      runs++;
      if (SPACE.test(m[1])) bad.push(at + ": " + m[1]);
    }
    expect(runs).toBeGreaterThan(2000);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("no short left-to-right piece of a sentence has a place to break at, such as (q0, p0)", () => {
    const bad: string[] = [];
    let pieces = 0;
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        const o = v as { text?: unknown; dir?: unknown };
        if (typeof o.text === "string" && o.dir === "ltr" && size(o.text) <= SHORT_RUN) { pieces++; if (SPACE.test(o.text)) bad.push(o.text); }
        Object.values(v).forEach(walk);
      }
    };
    for (const book of ["899271", "899271b"]) walk(lessonsOf(book));
    expect(pieces).toBeGreaterThan(1000);
    expect(bad.slice(0, 10)).toEqual([]);
    expect(JSON.stringify(lessonsOf("899271b"))).toContain('"text":"{0,\u00a01}","dir":"ltr"');
    expect(JSON.stringify(lessonsOf("899271"))).toContain('"text":"W\u00a0=\u00a0{aⁿ\u00a0|\u2060\u00a0n\u00a0≥\u00a01}","dir":"ltr"');
  });
  it("a long run still breaks where it must, and the search reads a kept space as a space", () => {
    const long = "L = {aⁿbᵐcᵏ | n, m, k ≥ 1, n + m = k}";
    expect(isolate(long)).toBe("\u2066" + long + "\u2069");
    expect(normalizeSearchText("(q0,\u00a0p0)")).toBe(normalizeSearchText("(q0, p0)"));
    expect(normalizeSearchText("q0\u00a0-\u2060a→\u00a0q1")).toBe(normalizeSearchText("q0 -a→ q1"));
  });
});

describe("EDU-17 §5 — every question page shows its givens", () => {
  const lessons = lessonsOf("899271b").filter(l => l.title.includes("السؤال"));
  const visible = (p: Page) => p.blocks.filter(b => b.guidedType !== "staged-help");
  const flat = (x: unknown) => bare(JSON.stringify(x)).replace(/\\n/g, " ").replace(/[₀-₉]/g, d => String(d.charCodeAt(0) - 0x2080));
  const textOf = (b: Block | undefined) => { const t = b as { code?: string; spans?: { text: string }[] } | undefined; return t ? bare(t.code ?? (t.spans ?? []).map(x => x.text).join("")).trim() : undefined; };
  /** Review Fix 2 — the page that states an item's givens. When the exam says the items are unrelated («لا علاقة بينهما»), an item
   * that opens with its letter («ب.») has a stem of its own: the pages after it take their givens from it. Otherwise the first page. */
  const opensItem = (p: Page) => /^[بجده]\. /.test(textOf(p.blocks.find(b => b.origin === "book" && b.type === "text" && /-b\d\d$/.test(b.id))) ?? "");
  const stemOf = (l: Lesson, i: number) => {
    if (!bare(JSON.stringify(l.pages[0].blocks)).includes("لا علاقة بين")) return l.pages[0];
    return l.pages.slice(1, i).findLast(opensItem) ?? l.pages[0];
  };
  const givensPage = (id: string) => { for (const l of lessons) { const i = l.pages.findIndex(p => p.id === "899271b-" + id); if (i > 0) return { l, i, p: l.pages[i], stem: stemOf(l, i) }; } throw new Error(id); };
  const defined = (blocks: Block[]) => new Set(flat(blocks.filter(b => b.origin === "book" || /-g\d\d$/.test(b.id))).match(/\bL\d*(?= *=)/g) ?? []);
  it("a page that names a language of its question defines it there, and a page on a drawn machine shows the machine", () => {
    const missing: string[] = [];
    for (const l of lessons) {
      const first = defined(l.pages[0].blocks), drawn = l.pages[0].blocks.some(b => b.type === "diagram");
      for (const p of l.pages.slice(1)) {
        if (/^جرّب بنفسك/.test(bare(p.title))) continue;   // enrichment: the exam's machine runs there in the simulator
        const said = flat(visible(p)), mine = defined(p.blocks);
        const gone = [...new Set(said.match(/\bL\d*\b/g) ?? [])].filter(x => first.has(x) && !mine.has(x));
        if (gone.length) missing.push(p.id + " " + gone.join(","));
        if (drawn && /تتبّعوا|الآلة|الأوتومات/.test(said) && !p.blocks.some(b => b.type === "diagram" || b.interactionType === "machine-figure")) missing.push(p.id + " machine");
      }
    }
    expect(missing).toEqual([]);
    expect(Object.keys(GIVENS)).toHaveLength(34);
  });
  it("a reminder copies the givens whole: no gap, no condition of a list left out, nothing announced by «:» or said again with «أي» left out (Review Fix 1)", () => {
    for (const [id, nos] of Object.entries(GIVENS as Record<string, number[]>)) {
      const { stem } = givensPage(id);
      const text = (n: number) => textOf(stem.blocks.find(x => x.id.endsWith("-b" + String(n).padStart(2, "0"))));
      nos.forEach((n, k) => {
        if (k) expect(n, id + " no gap").toBe(nos[k - 1] + 1);
        if (/:$/.test(text(n) ?? "")) expect(nos, id + " b" + n + " announces the next block").toContain(n + 1);
        if (/^أي[:،]/.test(text(n + 1) ?? "")) expect(nos, id + " b" + (n + 1) + " says b" + n + " in words").toContain(n + 1);
        if (/^•/.test(text(n) ?? "")) for (const m of [n - 1, n + 1]) if (/^•/.test(text(m) ?? "")) expect(nos, id + " list b" + m).toContain(m);
      });
      const { p: page } = givensPage(id);
      expect(page.blocks.filter(b => /-g\d\d$/.test(b.id)).length - 1, id + " one copy per given").toBe(nos.length);
    }
  });
  it("a page's givens come from the stem of its own item, never from another item's (Review Fix 2)", () => {
    const wrong: string[] = [];
    let ownStems = 0;
    for (const id of Object.keys(GIVENS)) {
      const { l, i, p, stem } = givensPage(id);
      if (stem !== l.pages[0]) ownStems++;
      // a page that opens an unrelated item has its stem on itself: it needs no reminder
      if (stem !== l.pages[0] || bare(JSON.stringify(l.pages[0].blocks)).includes("لا علاقة بين")) expect(opensItem(p), id + " opens an item").toBe(false);
      const mine = p.blocks.filter(b => /-g\d\d$/.test(b.id)).slice(1);
      const from = mine.map(b => { const { id: _g, ...copy } = b; return l.pages.slice(0, i).find(q => q.blocks.some(x => { const { id: _x, ...rest } = x; return JSON.stringify(rest) === JSON.stringify(copy); })); });
      if (from.some(q => q !== stem)) wrong.push(id + " copies " + [...new Set(from.map(q => q?.id.slice(8)))].join(",") + ", its item's stem is " + stem.id.slice(8));
      if (stem !== l.pages[0] && !textOf(p.blocks[0])!.includes("البند " + textOf(stem.blocks.find(b => b.origin === "book"))!.slice(0, 1))) wrong.push(id + " does not say which item");
    }
    expect(wrong).toEqual([]);
    expect(ownStems).toBeGreaterThanOrEqual(1);
  });
  it("the reminder opens the page, says where it comes from, and copies the exam letter for letter", () => {
    for (const [id] of Object.entries(GIVENS as Record<string, number[]>)) {
      const { p, stem: first, i } = givensPage(id);
      expect(i, id).toBeGreaterThan(0);
      const mine = p.blocks.filter(b => /-g\d\d$/.test(b.id));
      expect(p.blocks.slice(0, mine.length), id).toEqual(mine);
      expect(mine.map(b => b.id.slice(-3))).toEqual(mine.map((_, k) => "g" + String(k + 1).padStart(2, "0")));
      expect(mine[0]).toMatchObject({ type: "callout", kind: "remember", title: "تذكير بالمعطى", origin: "teacher-enrichment" });
      for (const b of mine.slice(1)) {
        const { id: _g, ...copy } = b;
        const twin = first.blocks.find(x => { const { id: _x, ...rest } = x; return JSON.stringify(rest) === JSON.stringify(copy); });
        expect(twin, b.id).toBeDefined();
        expect(twin!.origin === "book" || twin!.interactionType === "machine-figure", b.id).toBe(true);
      }
    }
  });
  it("no reminder gives an answer away: the copies are the question's own words, never a key", () => {
    const keys = JSON.parse(readFileSync("api/src/data/learning-check/899271b.json", "utf8")) as Record<string, unknown>;
    const ids = new Set(JSON.stringify(keys).match(/"[^"]*-g\d\d"/g) ?? []);
    expect([...ids]).toEqual([]);
  });
});

describe("EDU-17 §3 — the worked examples on words, computed again apart", () => {
  // the operations written again here, apart from words-ops.mjs
  const uniq = (xs: string[]) => [...new Set(xs)].sort((a, b) => a.length - b.length || a.localeCompare(b));
  const dot = (A: string[], B: string[]) => uniq(A.flatMap(x => B.map(y => x + y)));
  const turn = (A: string[]) => uniq(A.map(w => w.split("").reverse().join("")));
  const show = (A: string[]) => "{" + A.map(w => w || "ε").join(", ") + "}";
  const page = (id: string) => pagesOf("899271").find(p => p.id === "899271-" + id)!;
  const L1 = ["a", "ab"], L2 = ["", "b"];
  it("the sets of the first page are the sets of the languages", () => {
    const said = bare(JSON.stringify(page("m07-l04-p03").blocks));
    for (const A of [dot(L1, L2), dot(L2, L1), dot(L1, L1), turn(L1), turn(L2), turn(dot(L1, L2)), dot(turn(L1), turn(L2))]) expect(said).toContain(show(A));
    expect(show(turn(dot(L1, L2)))).not.toBe(show(dot(turn(L1), turn(L2))));   // the claim the page disproves is false
    expect(show(turn(dot(L1, L2)))).toBe(show(dot(turn(L2), turn(L1))));       // and the order it turns to is right
    expect(bare(page("m07-l04-p03").title)).toBe("نحلّ معًا: نحسب التسلسل والقوة والعكس");
  });
  it("the cuts of the second page: a word is in R(L) · L exactly when one cut has bᵐaⁿ then aⁿbᵐ", () => {
    const inside = (w: string) => [...Array(w.length + 1).keys()].some(i => /^b+a+$/.test(w.slice(0, i)) && /^a+b+$/.test(w.slice(i)));
    const said = bare(JSON.stringify(page("m07-l04-p04").blocks));
    for (const [w, yes] of [["baab", true], ["bab", false], ["bbaaabb", true], ["abab", false]] as const) {
      expect(inside(w), w).toBe(yes);
      expect(said).toContain(w);
    }
    expect(said).toContain("ba | ab");
  });
  it("every row of both cut tables: the two verdicts are recomputed for its own cut (Review Fix 1)", () => {
    const tables = page("m07-l04-p04").blocks.filter(b => b.type === "table" && /القسمة/.test(bare(JSON.stringify((b as { headers?: unknown }).headers)))) as unknown as { rows: string[][] }[];
    expect(tables).toHaveLength(2);
    const yes = (b: boolean) => (b ? "نعم" : "لا");
    for (const { rows } of tables) {
      const word = bare(rows[0][0]).replace(/[ε|\s]/g, "");
      expect(rows.map(r => bare(r[0]))).toEqual([...Array(word.length + 1).keys()].map(i => (word.slice(0, i) || "ε") + " | " + (word.slice(i) || "ε")));
      rows.forEach(([, first, second], i) => {
        expect(first, word + " cut " + i).toBe(yes(/^b+a+$/.test(word.slice(0, i))));
        expect(second, word + " cut " + i).toBe(yes(/^a+b+$/.test(word.slice(i))));
      });
    }
  });
  it("the checks of the two pages are right, and their keys stay in the API", () => {
    const keys = JSON.parse(readFileSync("api/src/data/learning-check/899271.json", "utf8")).pages;
    expect(keys["899271-m07-l04-p03"].activities["m07-l04-p03-q01"].key).toEqual({ kind: "shortInput", answer: String(dot(["b", "ba"], ["", "a"]).length) });
    const inside = (w: string) => [...Array(w.length + 1).keys()].some(i => /^b+a+$/.test(w.slice(0, i)) && /^a+b+$/.test(w.slice(i)));
    const assign = keys["899271-m07-l04-p04"].activities["m07-l04-p04-q01"].key.assign as Record<string, string>;
    expect(Object.values(assign)).toEqual(["bbaab", "baaab", "bab", "aabb", "baa"].map(w => (inside(w) ? "g1" : "g2")));
    const served = JSON.stringify(pagesOf("899271").filter(p => /m07-l04-p0[34]$/.test(p.id)));
    expect(served).not.toContain('"assign"');
    expect(served).not.toContain('"answer":"3"');
  });
});
