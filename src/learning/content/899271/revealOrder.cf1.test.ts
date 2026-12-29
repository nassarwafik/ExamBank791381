// CF1 (docs/enterprise-content-fixes-cf1.md §5; owner decision 2026-12-26 (a)) — no answer of an exercise is shown before the
// learner asks for it, on the pages the content audit named (CA-01, 02, 04, 08, 09, 11, 12, 13). An exercise's solution sits in a
// hidden window (the reader's «الحل» dialog, guided "ds-solution"); a figure or a machine that gives it away comes after the window.
// The assertions read the content alone (block order, type, titles and text) — never the assistant's exclusion rules — so they hold
// whatever the index does with the blocks.
import { describe, it, expect } from "vitest";
import type { ContentBlock, ContentModule, ContentPage } from "../types";

const MODULES = {
  ...(import.meta.glob("./modules/*.ts", { import: "default", eager: true }) as Record<string, ContentModule>),
  ...(import.meta.glob("../899271d/modules/*.ts", { import: "default", eager: true }) as Record<string, ContentModule>),
};
const pages = new Map<string, ContentPage>();
for (const m of Object.values(MODULES)) for (const l of m.lessons) for (const p of l.pages ?? []) pages.set(p.id, p);
const page = (id: string) => { const p = pages.get(id); if (!p) throw new Error("no page " + id); return p.blocks as ContentBlock[]; };

/** Every text a block shows (title, prompt, spans, steps, result, explanation, fallback, alt, caption). */
function shown(b: ContentBlock): string {
  const r = b as unknown as Record<string, unknown>;
  const out: string[] = [];
  const walk = (v: unknown, key = ""): void => {
    if (typeof v === "string") { if (!["id", "type", "origin", "mode", "kind", "guidedType", "simulationType", "interactiveType", "visualId", "language", "dir"].includes(key)) out.push(v); return; }
    if (Array.isArray(v)) { v.forEach(x => walk(x, key)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "config" && k !== "automaton" && k !== "machine") walk(x, k);
  };
  walk(r);
  // EDU-01 — without the invisible direction marks (LRI / PDI): a sentence that must be hidden cannot pass because of one
  // EDU-17 — and a space a short run keeps from breaking (U+00A0) read as a space, its word joiners (U+2060) dropped
  return out.join(" ").replace(/[\u2066\u2069]/g, "").replace(/\u00a0/g, " ").replace(/\u2060/g, "");
}
const isWindow = (b: ContentBlock) => b.type === "guided" && (b as { guidedType?: string }).guidedType === "ds-solution";
const isStatement = (b: ContentBlock) => b.type === "example" && b.mode === "practice";
const isSolved = (b: ContentBlock) => b.type === "example" && (b.mode ?? "solved") === "solved";
const at = (blocks: ContentBlock[], f: (b: ContentBlock) => boolean) => blocks.findIndex(f);
const windowTitle = (b: ContentBlock) => (b as { title?: string }).title ?? "";

/** A text is visible on the page before the window that holds it, or outside any window: that is a reveal. */
function visibleOutsideWindows(blocks: ContentBlock[], text: string): string[] {
  return blocks.filter(b => !isWindow(b) && shown(b).includes(text)).map(b => b.id);
}

describe("CF1 — answers shown only on demand (899271d)", () => {
  it("CA-01: the Fib(4) call tree, which states the count and its distribution, comes after the solution of the question", () => {
    const b = page("899271d-m02-l07-p01");
    const q = at(b, x => x.type === "text" && shown(x).includes("كم مرة تُستدعى") && shown(x).includes("Fib_Recursive(4)"));
    const fig = at(b, x => x.type === "interactive-diagram" && shown(x).includes("Fib(4)"));
    const sol = b.findIndex((x, i) => i > q && isSolved(x));
    expect(q).toBeGreaterThan(-1);
    expect(sol).toBeGreaterThan(q);
    expect(fig).toBeGreaterThan(sol);
  });

  it("CA-04: neither the Fib(5) figure's title nor its alternative text states the count the exercise below it asks for", () => {
    const b = page("899271d-m02-l05-p02");
    const fig = b.find(x => x.type === "interactive-diagram" && shown(x).includes("Fib(5)"));
    expect(fig).toBeTruthy();
    expect(shown(fig!)).not.toMatch(/خمسة عشر|\b15\b|١٥/);
    expect(b.findIndex(x => x.id === "m02-l05-p02-b20")).toBeGreaterThan(b.indexOf(fig!));
  });

  it("CA-09: nothing above the question «ما القيمة التي تعيدها SumOfTreeValues(bt)…» states its value (35)", () => {
    const b = page("899271d-m06-l03-p01");
    const q = at(b, x => x.id === "m06-l03-p01-b19");
    expect(shown(b[q])).toContain("SumOfTreeValues");
    for (const x of b.slice(0, q)) expect(shown(x), x.id).not.toMatch(/\b35\b/);
  });
});

describe("CF1 — answers shown only on demand (899271)", () => {
  it("CA-02: the title of the four-language exercise does not judge them; the four answers are only in a window after it", () => {
    const b = page("899271-m06-l02-p01");
    const st = at(b, isStatement);
    expect(windowTitle(b[st])).not.toContain("لغات غير منتظمة");
    expect(visibleOutsideWindows(b, "L1 منتظمة")).toEqual([]);
    expect(visibleOutsideWindows(b, "الإجابة على الأمثلة")).toEqual([]);
    const w = at(b, x => isWindow(x) && shown(x).includes("L1 منتظمة"));
    expect(w).toBeGreaterThan(st);
    expect(windowTitle(b[w])).toMatch(/^حل السؤال/);
  });

  it("CA-08: the idea of the mirror proof («يخمّن أين المنتصف») is only in a window after the exercise", () => {
    const b = page("899271-m09-l01-p01");
    const st = at(b, isStatement);
    expect(visibleOutsideWindows(b, "يخمّن")).toEqual([]);
    expect(at(b, x => isWindow(x) && shown(x).includes("يخمّن"))).toBeGreaterThan(st);
  });

  // RF1 (review LOW-1): what hints at the answer — the bounded aⁿbⁿ machine and the sentence that leads to it (L2 is regular because
  // it is finite; L3 needs a state per count), the book's «خلاصة» that states the result the proof asks for — comes after the window.
  it("CA-02 (RF1): the bounded aⁿbⁿ machine and its lead-in sentence come after the window", () => {
    const b = page("899271-m06-l02-p01");
    const w = at(b, isWindow);
    const lead = at(b, x => x.type === "text" && shown(x).includes("الأوتومات الحتمي لا يتذكّر إلا بحالاته"));
    const sim = at(b, x => x.type === "simulation" && shown(x).includes("حتى n = 3"));
    expect(w).toBeGreaterThan(at(b, isStatement));
    expect(lead).toBeGreaterThan(w);
    expect(sim).toBeGreaterThan(lead);
  });

  it("CA-08 (RF1): the «خلاصة» that states the result of the proof comes after the window", () => {
    const b = page("899271-m09-l01-p01");
    const w = at(b, isWindow);
    const sum = at(b, x => shown(x).includes("لا يوجد أوتومات مكدّس حتمي يقبل لغة «المرآة غير المعلّمة»"));
    expect(w).toBeGreaterThan(at(b, isStatement));
    expect(sum).toBeGreaterThan(w);
  });

  for (const [id, step, machine] of [
    ["899271-m09-l01-p02", "لـ aa الأول ندفع S", "أوتومات مكدّس حتمي"],
    ["899271-m03-l05-p01", "q4 حالة مصيدة", "المهمة 8"],
    ["899271-m03-l06-p03", "حلقة ذاتية على كل", "بجروت 2018"],
  ] as const) {
    it(`CA-11 ${id}: the task is a statement, its solution a window, and its machine comes after the window`, () => {
      const b = page(id);
      expect(b.filter(isSolved).map(x => x.id)).toEqual([]);
      const st = at(b, isStatement);
      const w = at(b, x => isWindow(x) && shown(x).includes(step));
      const sim = at(b, x => x.type === "simulation" && (x as { simulationType?: string }).simulationType === "automaton-trace" && shown(x).includes(machine));
      expect(st).toBe(0);
      expect(w).toBe(1);
      expect(sim).toBeGreaterThan(w);
      expect(visibleOutsideWindows(b, step)).toEqual([]);
    });
  }

  it("CA-11: the two machine designs of «المهمة 8» keep their ids (study records)", () => {
    const b = page("899271-m03-l05-p01");
    expect(b.filter(x => x.type === "simulation" && (x as { simulationType?: string }).simulationType === "automaton-design").map(x => x.id)).toEqual(["m03-l05-p01-b04", "m03-l05-p01-b05"]);
  });

  it("CA-12: in unit 10, a solved example is titled «مثال: …»; a task titled «ابنِ …» is a statement followed by its window, then its machine", () => {
    const unit10 = [...pages.values()].filter(p => p.id.startsWith("899271-m10-"));
    let tasks = 0, examples = 0;
    for (const p of unit10) {
      const b = p.blocks as ContentBlock[];
      b.forEach((x, i) => {
        if (x.type !== "example") return;
        const title = x.title ?? "";
        if (isSolved(x)) { examples += 1; expect(title, x.id).toMatch(/^مثال: /); }
        if (/^ابنِ/.test(title)) {
          tasks += 1;
          expect(isStatement(x), x.id).toBe(true);
          expect(isWindow(b[i + 1]), x.id).toBe(true);
          expect(windowTitle(b[i + 1]), x.id).toMatch(/^حل السؤال/);
          expect(b[i + 2]?.type, x.id).toBe("simulation");
        }
      });
    }
    expect([tasks, examples]).toEqual([3, 4]);
  });

  it("CA-13: the «لاحظ» summary on aⁿbⁿcⁿ opens the page, before the task (it is teaching, not the solution)", () => {
    const b = page("899271-m10-l02-p03");
    const tip = at(b, x => x.type === "callout" && x.title === "لاحظ");
    expect(tip).toBe(0);
    expect(at(b, isStatement)).toBeGreaterThan(tip);
  });

  it("every window added here is text only: no code, checklist or trace the reader would refuse", () => {
    for (const id of ["899271-m06-l02-p01", "899271-m09-l01-p01", "899271-m09-l01-p02", "899271-m03-l05-p01", "899271-m03-l06-p03", "899271-m10-l02-p01", "899271-m10-l02-p02", "899271-m10-l02-p03"])
      for (const w of page(id).filter(isWindow)) expect((w as unknown as { config: object }).config, w.id).toEqual({});
  });
});
