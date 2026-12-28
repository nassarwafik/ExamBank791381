// EDU-06 — the meaning of a state is a claim about every word: the machine of the page is run on all short words, and after each it is in the
// state whose meaning holds, and in no other. The published text is the authored one; the pages that ask for the meaning do not give it.
import { describe, it, expect } from "vitest";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { buildCourse } from "../build-automata-course.mjs";
// @ts-expect-error — plain ESM authoring tools, untyped on purpose.
import { MEANINGS } from "./meanings.mjs";
import { readAutomatonConfig, runAutomaton } from "../../src/learning/activities/automaton";

type Block = { id: string; simulationType?: string; config?: { automaton: { kind: string }; meanings?: Record<string, string> } };
const pages = (buildCourse() as { modules: { lessons: { pages: { title: string; blocks: Block[] }[] }[] }[] }).modules.flatMap(m => m.lessons.flatMap(l => l.pages));
const sims = pages.flatMap(p => p.blocks.filter(b => b.simulationType === "automaton-trace").map(b => ({ b, title: p.title })));
const M = MEANINGS as Record<string, Record<string, [string, (w: string) => boolean]>>;

describe("EDU-06 — the meaning of each state", () => {
  it.each(Object.keys(M))("%s: the machine is in the state whose meaning holds, on every short word", id => {
    const { b } = sims.find(x => x.b.id === id)!, m = readAutomatonConfig(b.config)!.machine;
    expect(Object.keys(M[id]).sort()).toEqual([...m.states].sort());
    expect(Object.values(b.config!.meanings!).map(t => t.replace(/[\u2066-\u2069]/g, ""))).toEqual(Object.values(M[id]).map(x => x[0]));
    const met = new Set<string>();
    let layer: string[][] = [[]];
    for (let n = 0; n <= (m.alphabet.length > 2 ? 7 : 10); n++) {
      for (const w of layer) {
        const run = runAutomaton(m, w);
        if (run.verdict === "stuck") continue;
        const state = run.steps.at(-1)!.active[0];
        met.add(state);
        expect(Object.keys(M[id]).filter(s => M[id][s][1](w.join(""))), "after «" + w.join("") + "»").toEqual([state]);
      }
      layer = layer.flatMap(w => m.alphabet.map(s => [...w, s]));
    }
    expect([...met].sort()).toEqual([...m.states].sort());
  });
  it("a page with a planted mistake or of exercises does not tell the meanings", () => {
    for (const { b, title } of sims) if (/أين الخطأ|تدريب|تمرين|مهمة:/.test(title)) expect(b.config!.meanings, title).toBeUndefined();
  });
});
