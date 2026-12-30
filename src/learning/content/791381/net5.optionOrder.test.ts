// NET5 (docs/enterprise-net5-practice.md) — the right option no longer stands first in most questions; nothing but the order changed.
import { describe, expect, it } from "vitest";
import { COURSE_MODULE_LOADERS } from "../bundledModules";
import type { ContentModule, PracticeOption } from "../types";
import { inOrder, placeOptions } from "./extra/optionOrder";
import m03 from "./modules/m03";

const choices = (m: ContentModule) => m.lessons.flatMap(l => l.pages.flatMap(p => p.blocks)).flatMap(b => (b.type === "practice" && b.question.kind === "multipleChoice" ? [{ id: b.id, options: b.question.options }] : []));
const opt = (id: string, text: string, correct?: boolean): PracticeOption => ({ id, text, ...(correct ? { correct: true } : {}) });

describe("NET5 — the place of the right option", () => {
  it("is spread over the places, and no place wins", async () => {
    const all = (await Promise.all(Object.values(COURSE_MODULE_LOADERS["791381"]).map(async l => choices((await l()).default as ContentModule)))).flat();
    const big = all.filter(q => q.options.length >= 3 && !inOrder(q.options));
    const first = big.filter(q => q.options[0].correct).length;
    expect(big.length).toBeGreaterThan(300);
    expect(first / big.length).toBeLessThan(0.4);
  });
  it("keeps every option, its id, its text and its key, and is the same at every load", async () => {
    const served = new Map(choices((await COURSE_MODULE_LOADERS["791381"]["791381-m03"]()).default as ContentModule).map(q => [q.id, q.options]));
    for (const q of choices(m03)) {
      expect([...served.get(q.id)!].sort((a, b) => a.id.localeCompare(b.id)), q.id).toEqual([...q.options].sort((a, b) => a.id.localeCompare(b.id)));
      expect(placeOptions(q.id, q.options)).toEqual(served.get(q.id));
    }
  });
  it("the order says nothing of the right option: the ids stand in the same order whichever option is right", () => {
    for (const id of ["q1", "791381-m03-l01-p01-x01", "791381-m14-l03-p02-r3"]) {
      const orders = [0, 1, 2, 3].map(right => placeOptions(id, ["a", "b", "c", "d"].map((k, i) => opt(`${id}-${k}`, "خيار " + k, i === right))).map(o => o.id).join());
      expect(new Set(orders).size, id).toBe(1);
    }
  });
  it("leaves numbers in order, two options, and a question without one right option", () => {
    for (const o of [[opt("a", "8", true), opt("b", "16"), opt("c", "32")], [opt("a", "نعم", true), opt("b", "لا")], [opt("a", "x", true), opt("b", "y", true), opt("c", "z")]]) expect(placeOptions("q", o)).toBe(o);
  });
  it("the longest option of our own questions does not show the right one", async () => {
    const length = (o: PracticeOption) => o.text.replace(/[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g, "").length;
    const own = (await Promise.all(Object.values(COURSE_MODULE_LOADERS["791381"]).map(async l => choices((await l()).default as ContentModule)))).flat()
      .filter(q => /-x\d+$/.test(q.id) && q.options.length >= 3).map(q => [...q.options].sort((a, b) => length(b) - length(a)));
    /** Of the questions whose longest option is at least `times` the second one (and longer than it), the part in which it is the right one. */
    const share = (times: number) => {
      const one = own.filter(([a, b]) => length(a) > length(b) && length(a) >= times * length(b));
      expect(one.length).toBeGreaterThan(15);
      return one.filter(([a]) => a.correct).length / one.length;
    };
    expect(own.length).toBeGreaterThan(190);
    expect(share(1.25), "clearly longest").toBeLessThan(0.3);
    expect(share(1), "longest").toBeLessThan(0.33);
  });
});
