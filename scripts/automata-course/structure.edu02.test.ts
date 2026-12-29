import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { GUIDE_PAGE_ID } from "./experience.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { FRAME, FRAME_PAGE_IDS, OPERATION_ROWS, PAIR, withFrame } from "./structure.mjs";
import { UNITS } from "./index.mjs";
import { buildCourse } from "../build-automata-course.mjs";

// EDU-02 (docs/enterprise-edu02-structure.md) — the frame of every unit, the order of its lessons, and what may not move: the published ids.
type Block = { id: string; type: string; origin?: string; _bookOnly?: boolean; question?: { prompt: string; options: { id: string; text: string; correct?: boolean }[] }; [k: string]: unknown };
type Page = { id: string; title: string; order: number; blocks: Block[] };
type Lesson = { id: string; title: string; order: number; pages: Page[] };
type Module = { id: string; title: string; lessons: Lesson[] };
const built = buildCourse() as unknown as { modules: Module[]; raw: { block: Block }[] };
const plain = (v: unknown): string => JSON.stringify(v).replace(/[\u2066-\u2069]/g, "");
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");   // EDU-17: a short run keeps its spaces from breaking (U+00A0, and U+2060 after «|» and «-»)
type Frame = { exam: [string, string, string, string][]; prior: [string, string][]; check: [string, string[], string]; ready: [string, string[], string] };
const frame = FRAME as unknown as Record<number, Frame>;
const pagesOf = (m: Module) => m.lessons.flatMap(l => l.pages);

describe("EDU-02 — every unit has the same frame", () => {
  it("opens with goals, an example from life, what to know first and one question; the first page the learner meets", () => {
    built.modules.forEach((m, i) => {
      // EDU-15: before unit 1 stands one page, the guide to the whole book
      if (i === 0) expect(pagesOf(m)[0].id).toBe("899271-" + GUIDE_PAGE_ID);
      const p = pagesOf(m)[i === 0 ? 1 : 0];
      expect(bare(p.title)).toBe("قبل أن تبدأ الوحدة " + (i + 1));
      expect(p.blocks.map(b => b.type), p.id).toEqual(["list", "heading", "text", "table", "practice"]);
    });
  });
  it("closes, after its exercises, with a summary, mistakes, one question, the Bagrut and the next step", () => {
    built.modules.forEach((m, i) => {
      const ps = pagesOf(m).filter(p => !plain(p.title).includes("المنهاج")), p = ps.at(-1)!;
      expect(bare(p.title)).toBe("خلاصة الوحدة " + (i + 1));
      expect(p.blocks.map(b => b.type), p.id).toEqual(["list", "table", "practice", "table", "callout"]);
      const next = built.modules[i + 1];
      expect(plain(p.blocks.at(-1))).toContain(next ? bare(next.title) : "أنهيت الكتاب");
    });
  });
  it("is enrichment, short, and stays out of the published exams", () => {
    const ours = built.modules.flatMap(pagesOf).filter(p => /^(قبل أن تبدأ|خلاصة) الوحدة/.test(bare(p.title)));
    expect(ours.map(p => p.id.slice(7)).sort()).toEqual(FRAME_PAGE_IDS);
    expect(ours).toHaveLength(22);
    for (const p of ours) {
      for (const b of p.blocks) expect(b.origin, b.id).toBe("teacher-enrichment");
      expect(plain(p.blocks).match(/[\u0600-\u06ff]+/g)!.length, p.id).toBeLessThan(240);
      const raw = built.raw.map(r => r.block).filter(b => b.id.startsWith(p.id.slice(7) + "-") && b.type === "practice");
      expect(raw).toHaveLength(1);
      expect(raw[0]._bookOnly).toBe(true);
      expect(raw[0].question!.options.filter(o => o.correct)).toHaveLength(1);
      expect(new Set(raw[0].question!.options.map(o => o.text)).size).toBe(raw[0].question!.options.length);
    }
  });
  it("the right option is not always in the same place", () => {
    const at = Object.values(frame).flatMap(f => [f.ready, f.check]).map(q => q[1].findIndex(o => o.startsWith("*")));
    for (const place of [0, 1, 2]) expect(at.filter(x => x === place).length, String(place)).toBeGreaterThan(1);
  });
  it("a unit without one of the parts stops the build", () => {
    for (const k of Object.keys(FRAME[4])) {
      const f = FRAME as unknown as Record<number, Record<string, unknown>>, kept = f[4][k];
      try { f[4][k] = Array.isArray(kept) ? [] : ""; expect(() => withFrame(UNITS.slice(3, 4)), k).toThrow("missing " + k); } finally { f[4][k] = kept; }
    }
  });
});

describe("EDU-02 — the order of a unit, and the ids that may not move", () => {
  it("«نحلّ معًا» is read before the exercises; in unit 11 it opens the unit, and the syllabus table is last", () => {
    built.modules.forEach((m, i) => {
      const at = (t: string) => m.lessons.findIndex(l => bare(l.title) === t);
      expect(at("نحلّ معًا"), m.id).toBeGreaterThanOrEqual(0);
      if (i < 10) expect(at("نحلّ معًا"), m.id).toBeLessThan(at("تدريبات الوحدة"));
      else expect([at("نحلّ معًا"), at("المنهاج")]).toEqual([0, m.lessons.length - 1]);
    });
    const u10 = built.modules[9].lessons.map(l => bare(l.title));
    expect(u10.indexOf("نحلّ معًا")).toBeLessThan(u10.indexOf("وظائف بيتية"));
  });
  it("order counts 1, 2, 3 … and every id is used once", () => {
    const ids = built.modules.flatMap(m => m.lessons).flatMap(l => [l.id, ...l.pages.map(p => p.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of built.modules) { expect(m.lessons.map(l => l.order)).toEqual(m.lessons.map((_, i) => i + 1)); for (const l of m.lessons) expect(l.pages.map(p => p.order)).toEqual(l.pages.map((_, i) => i + 1)); }
  });
  it("the pages published before keep their numbers (a page read elsewhere, with the id it had)", () => {
    const by = new Map(built.modules.flatMap(pagesOf).map(p => [p.id.slice(7), bare(p.title)]));
    for (const [id, title] of [["m01-l01-p01", "مدخل إلى النماذج الحسابية"], ["m01-l06-p01", "نحلّ معًا: كل البادئات وكل اللواحق"], ["m01-l05-p01", "تدريبات الوحدة (1)"], ["m03-l02-p03", "نبني معًا: الكلمات التي تحوي aa"],
      ["m10-l05-p01", "أسئلة من الفصل 16"], ["m10-l07-p02", "نحلّ معًا: لماذا تعود الآلة يسارًا؟"], ["m11-l05-p01", "نحلّ معًا: كيف نقرأ سؤال بجروت؟"], ["m11-l03-p01", "توزيع الساعات في المنهاج"], ["m11-l04-p02", "مراجعة شاملة (2)"]])
      expect(by.get(id), id).toBe(title);
  });
  it("the exercises are handed to the exam builders in the order of their ids, whatever the reading order", () => {
    const ids = built.raw.map(r => r.block.id);
    expect(ids).toEqual([...ids].sort());
  });
});

describe("EDU-02 — what the frame says is true", () => {
  it("every Bagrut row names a page of 899271b, with its exam and its item", () => {
    const load = (n: string) => { const j = JSON.parse(fs.readFileSync(path.resolve("api/src/data/learning-content/899271b/899271b-" + n + ".json"), "utf8")); return (j.module ?? j) as Module; };
    const rows = Object.values(frame).flatMap(f => f.exam);
    expect(rows.length).toBeGreaterThan(28);
    for (const [id, exam, item] of rows) {
      const m = load(id.slice(0, 3)), p = pagesOf(m).find(p => p.id === "899271b-" + id);
      expect(p, id).toBeTruthy();
      expect(bare(m.title), id).toBe(exam);
      expect((bare(p!.title) + " ").startsWith(item + " "), id + ": " + bare(p!.title)).toBe(true);
    }
  });
  it("«أين تراجعه؟» names an earlier unit, and a lesson or page that is there", () => {
    for (const [n, f] of Object.entries(frame)) for (const [, where] of f.prior) {
      const unit = /الوحدة (\d+)/.exec(where);
      if (!unit) continue;
      expect(Number(unit[1]), where).toBeLessThan(Number(n));
      const quoted = /«(.+)»/.exec(where)?.[1];
      const m = built.modules[Number(unit[1]) - 1];
      if (quoted) expect([...m.lessons.map(l => bare(l.title)), ...pagesOf(m).map(p => bare(p.title))], where).toContain(quoted);
    }
    // … and a page named in an answer's explanation
    for (const f of Object.values(frame)) for (const q of [f.ready, f.check]) { const t = /فارجع إلى «([^»]+)» في الوحدة (\d+)/.exec(q[2]); if (t) { const m = built.modules[Number(t[2]) - 1]; expect([...m.lessons.map(l => bare(l.title)), ...pagesOf(m).map(p => bare(p.title))]).toContain(t[1]); } }
  });
  it("the example of the operations is computed right", () => {
    expect(PAIR).toEqual({ L1: ["a", "ab"], L2: ["ab", "b"] });
    expect(OPERATION_ROWS.map((r: string[]) => r[2])).toEqual(["{a, b, ab}", "{ab}", "{ab, aab, abb, abab}", "{ba, aba, bab, abab}", "{a, ba}"]);
  });
  it("the words used in the answers", () => {
    const eq = (w: string) => { const m = /^(a+)(b+)$/.exec(w); return !!m && m[1].length === m[2].length; };
    const key = (n: number, q: "ready" | "check") => frame[n][q][1].find(o => o.startsWith("*"))!.slice(1);
    expect(eq("aaabb")).toBe(false);
    // unit 6: only «bb» puts exactly one of a²z and a⁵z in the language
    expect(frame[6].check[1].map(o => o.replace("*", "")).filter(z => { const s = z === "ε" ? "" : z; return eq("aa" + s) !== eq("aaaaa" + s); })).toEqual([key(6, "check")]);
    expect(frame[7].ready[1].map(o => o.replace("*", "")).filter(w => !w.startsWith("a"))).toEqual([key(7, "ready")]);
    expect(frame[2].ready[1].map(o => o.replace("*", "")).filter(w => w.startsWith("0"))).toEqual([key(2, "ready")]);
    expect(key(2, "check")).toBe(String(3 * 2));
    expect("01102".includes("012")).toBe(false);
  });
  it("nothing on a page speaks of slides the learner does not have, except where a question or a page comes from", () => {
    const seen = built.modules.flatMap(pagesOf).flatMap(p => p.blocks).filter(b => b.title !== "من أين هذا السؤال؟" && plain({ ...b, fallback: undefined }).includes("الشرائح")).map(b => b.id);
    // exercises, most of them also questions of the published exams: their text is left for a separate decision
    expect(seen.sort()).toEqual(["m03-l07-p01-b05", "m04-l05-p02-b01", "m05-l05-p01-b06", "m08-l04-p02-b04", "m08-l04-p02-b07", "m09-l03-p01-b05"]);
  });
});
