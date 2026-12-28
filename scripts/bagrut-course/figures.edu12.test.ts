// EDU-12 — every machine drawing of the exams, one to one with what else the book knows of it: the simulator of the solution page (the same machine,
// transition by transition), the reference the server judges by (the drawing is a part of it, and never tells more than the image), and the
// words that describe the image to a screen reader.
import { describe, it, expect } from "vitest";
import { existsSync } from "node:fs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse, loadCourse } from "../build-bagrut-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { FIGURES, withFigures } from "./899271b/figures.mjs";
import { drawnEdges, readAutomatonConfig, type Machine } from "../../src/learning/activities/automaton";
import { productionActivityRegistry } from "../../src/learning/activities/engine";
import { readFigure } from "../../src/learning/activities/machineFigure";

type Fig = { kind: string; start: string; accept: string[] | null; layout: Record<string, [number, number]>; edges: string[][] };
type Block = { id: string; type: string; _fig?: string; src?: string; alt?: string; caption?: string; interactionType?: string; origin?: string; config?: { figure?: Fig; automaton?: unknown; reference?: unknown; task?: { machine?: string } } };
type Page = { id: string; title: string; blocks: Block[] };
const course = await loadCourse("899271b");
const { modules } = buildCourse(course) as { modules: { lessons: { pages: Page[] }[] }[] };
const authored = (course.UNITS as { lessons: { pages: Page[] }[] }[]).flatMap(u => u.lessons.flatMap(l => l.pages));
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const F = FIGURES as Record<string, Fig>;
const TRACED = { "cf9d76ff84ba5503": "m01-l04-p05", "6dd1576d6570e87e": "m06-l04-p05", "94f42783b3a94a47": "m08-l04-p05", "a28c7276b725cff6": "m09-l04-p05" } as Record<string, string>;
const machineOf = (a: unknown) => readAutomatonConfig({ automaton: a })!.machine;
const flat = (es: { from: string; to: string; labels: string[] }[]) => es.flatMap(e => e.labels.map(l => e.from + " " + e.to + " " + l)).sort();
const judged = (sha: string): Machine => {
  const b = authored.find(p => p.blocks.some(x => x?._fig === sha))!.blocks.find(x => x?.config?.reference)!;
  return machineOf({ kind: F[sha].kind, alphabet: [...new Set((b.config!.reference as { transitions: (string[] | { read: string })[] }).transitions.map(t => (Array.isArray(t) ? t[1] : t.read)))].filter(s => s !== "∆" && s !== "├" && !/[XYZ$S]/.test(s)), ...(b.config!.reference as object) });
};

describe("EDU-12 — the figures of the exams", () => {
  it("every image of the book has its figure right under it, named as the book's, with an id of its own; the image is named as the exam's", () => {
    const found: string[] = [];
    for (const p of pages) p.blocks.forEach((b, i) => {
      if (b.type !== "diagram") return;
      const sha = b.src!.slice(-20, -4), next = p.blocks[i + 1];
      found.push(sha);
      expect(b.caption).toBe("رسم الامتحان");
      expect(next).toMatchObject({ type: "interactive-diagram", interactionType: "machine-figure", origin: "teacher-enrichment", id: p.id.slice("899271b-".length) + "-d01" });
      expect(existsSync("api/src/data/content-assets/learning/899271b/" + sha + ".png")).toBe(true);
      expect(productionActivityRegistry.resolve(next as never)?.key).toBe("machine-figure");
      const f = readFigure(next.config)!;
      expect(f.machine.states).toEqual(Object.keys(F[sha].layout).sort((x, y) => Number(x.slice(1)) - Number(y.slice(1))));
      expect(new Set(Object.values(F[sha].layout).map(String)).size).toBe(f.machine.states.length);
    });
    expect(found.sort()).toEqual(Object.keys(F).sort());
    expect(() => withFigures([{ lessons: [{ pages: [{ title: "x", blocks: [{ _fig: "0000000000000000" }] }] }] }])).toThrow(/without its figure/);
  });

  it.each(Object.entries(TRACED))("%s: exactly the machine the solution page runs", (sha, pid) => {
    const sim = pages.find(p => p.id === "899271b-" + pid)!.blocks.find(b => b.config?.automaton)!, m = machineOf(sim.config!.automaton);
    expect([F[sha].start, F[sha].accept, Object.keys(F[sha].layout).sort()]).toEqual([m.start, m.accept, [...m.states].sort()]);
    expect(flat(F[sha].edges.map(([from, to, ...labels]) => ({ from, to, labels })))).toEqual(flat(drawnEdges(m)));
  });

  const partial = Object.keys(F).filter(s => !TRACED[s]);
  it("six drawings are incomplete, as the exam prints them", () => expect(partial).toHaveLength(6));
  it.each(partial)("%s: a part of the solution, and less than it", sha => {
    const m = judged(sha), sol = drawnEdges(m), f = F[sha];
    expect([f.start, Object.keys(f.layout).sort()]).toEqual([m.start, [...m.states].sort()]);
    if (f.accept) expect(f.accept).toEqual(m.accept);
    let missing = f.accept === null ? 1 : 0;
    for (const [from, to, ...labels] of f.edges) {
      const e = sol.find(x => x.from === from && x.to === to);
      expect(e, from + " → " + to).toBeTruthy();
      if (!labels.length) missing++;
      for (const l of labels) {
        const numbered = /^(\S) \(\d+\)$/.exec(l);
        if (numbered) { missing++; expect(e!.labels.every(x => x.split(" ").at(-1)!.startsWith(numbered[1] + ",")), from + " → " + to + " " + l).toBe(true); }
        else expect(f.kind === "DFA" ? e!.labels[0].split(",") : e!.labels, from + " → " + to).toContain(l);
      }
    }
    expect(missing).toBeGreaterThan(0);
    const numbers = f.edges.flatMap(e => e.slice(2)).flatMap(l => /\((\d+)\)$/.exec(l)?.[1] ?? []).map(Number);
    expect(numbers.sort((a, b) => a - b)).toEqual(numbers.map((_, i) => i + 1));
  });

  // Read from the images: what each leaves out. Written here by hand, so a figure that tells an answer fails whatever its data says.
  const GAPS: Record<string, { bare: string; numbered: number; accept: boolean }> = {
    "b1983bca76c94e67": { bare: "q1 q3, q3 q4, q4 q5", numbered: 0, accept: true },
    "e7acfffc879ae6e8": { bare: "q6 q5, q5 q7", numbered: 0, accept: true },
    "064a0cc8d03ea25b": { bare: "q0 q1, q1 q2, q2 q3, q0 q6, q6 q7, q7 q8, q8 q5", numbered: 0, accept: false },
    "53fd542cc73fec3f": { bare: "", numbered: 14, accept: false },
    "380730fdb3d13dbc": { bare: "q3 q3, q3 q4, q4 q4, q1 q2, q2 q2, q5 q6, q6 q5, q6 q8, q7 q8, q8 q7", numbered: 0, accept: false },
    "0898a4d75afeb2ad": { bare: "", numbered: 17, accept: false },
  };
  it("what the images leave out is left out, all of it", () => {
    expect(partial.sort()).toEqual(Object.keys(GAPS).sort());
    for (const [sha, gap] of Object.entries(GAPS)) expect({
      bare: F[sha].edges.filter(e => e.length === 2).map(e => e.join(" ")).join(", "),
      numbered: F[sha].edges.flatMap(e => e.slice(2)).filter(l => /^\S \(\d+\)$/.test(l)).length, accept: F[sha].accept !== null,
    }, sha).toEqual(gap);
  });

  it.each(Object.keys(F))("%s: every arrow is in the words that describe the image, and the image's states are the figure's", sha => {
    const alt = pages.flatMap(p => p.blocks).find(b => b.src?.includes(sha))!.alt!.replace(/[\u2066-\u2069]/g, "");
    const said = new Set([...alt.matchAll(/من (q\d+) إلى (q\d+|نفسها)/g)].map(m => m[1] + " " + (m[2] === "نفسها" ? m[1] : m[2])).concat([...alt.matchAll(/(q\d+) (?:نفسها|إلى نفسها)/g)].map(m => m[1] + " " + m[1])));
    expect(F[sha].edges.filter(([a, b]) => !said.has(a + " " + b)).map(e => e.slice(0, 2).join(" "))).toEqual([]);
    expect([...said].filter(k => !F[sha].edges.some(([a, b]) => a + " " + b === k))).toEqual([]);
  });
});
