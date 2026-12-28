import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// EDU-03 — a unit's Strength is round(completed / counted × 20) (api/src/lib/learning-study.js), so every counted exercise a phase adds takes
// points from a learner who had finished the unit. What this programme adds is judged and explained, but not counted (`studyEligible: false`).
const index = JSON.parse(fs.readFileSync(path.resolve("api/src/data/learning-study/899271.json"), "utf8")) as { pages: Record<string, { moduleId: string; activities: Record<string, unknown> }> };
const counted = (n: number) => Object.values(index.pages).filter(p => p.moduleId === "899271-m" + String(n).padStart(2, "0")).reduce((s, p) => s + Object.keys(p.activities).length, 0);

describe("EDU-03 — new exercises take no Strength from a learner", () => {
  it("each unit counts the exercises it counted before the programme (main 4ac82c68)", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(counted)).toEqual([13, 10, 10, 11, 11, 11, 11, 11, 11, 18, 9]);
  });
  it("the exercises not counted are still judged: each has its key in the check index", () => {
    const check = JSON.parse(fs.readFileSync(path.resolve("api/src/data/learning-check/899271.json"), "utf8")) as { pages: Record<string, { activities: Record<string, { study: boolean }> }> };
    const all = Object.values(check.pages).flatMap(p => Object.entries(p.activities));
    const free = all.filter(([, a]) => !a.study).map(([id]) => id);
    for (const page of ["m03-l02-p04", "m04-l02-p06", "m06-l02-p04", "m07-l02-p09", "m10-l03-p06"]) expect(free.some(id => id.startsWith(page + "-")), page).toBe(true);
    expect(all.length - free.length).toBe(126);
  });
});
