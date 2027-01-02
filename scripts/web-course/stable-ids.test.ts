// WEB1 (docs/enterprise-web1-select-pilot.md) — a published id of «883589W» never moves. stable-ids.json records every page of the book
// as published on the baseline (main 8f5a1492): the page id and, in order, the id and the kind of each block. Reading progress is stored
// under the page id and an answer under the block id, so each must still exist, on its page, with its kind and in its order.
// What is added takes an id of its own: ADD("c01", block) in dsl.mjs.
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
// @ts-expect-error — plain ESM authoring tool, untyped on purpose.
import { idRecord } from "./stable-ids.mjs";
// @ts-expect-error — plain ESM authoring tool, untyped on purpose.
import { blockIds } from "../build-web-course.mjs";

const published = JSON.parse(readFileSync(fileURLToPath(new URL("./stable-ids.json", import.meta.url)), "utf8")) as Record<string, string>;

const COUNTED = [7, 8, 5, 5, 5, 5, 5, 5, 6, 7, 5, 7, 8, 7, 7, 7, 7, 7, 5, 6, 6, 5, 6, 6];   // m01 … m24

describe("the published ids of 883589W", () => {
  it("every published page and block is still there, under its id, with its kind and in its order", () => {
    const now = idRecord() as Record<string, string>;
    expect(Object.keys(published).length).toBe(139);
    const pagesNow = Object.keys(now);
    expect(pagesNow.filter(id => id in published)).toEqual(Object.keys(published));
    for (const [page, blocks] of Object.entries(published)) {
      const numbered = now[page].split(" ").filter(b => /^b\d\d:/.test(b)).join(" ");
      expect(numbered, page).toBe(blocks);
    }
  });
  it("each unit counts for Strength the questions it counted on the baseline, and an added question is still judged", () => {
    type Index = { pages: Record<string, { moduleId: string; activities: Record<string, { study?: boolean }> }> };
    const read = (dir: string) => JSON.parse(readFileSync(fileURLToPath(new URL("../../api/src/data/" + dir + "/883589w.json", import.meta.url)), "utf8")) as Index;
    const counted: Record<string, number> = {};
    for (const p of Object.values(read("learning-study").pages)) counted[p.moduleId.slice(-3)] = (counted[p.moduleId.slice(-3)] ?? 0) + Object.keys(p.activities).length;
    expect(Object.keys(counted).sort().map(m => counted[m])).toEqual(COUNTED);
    const free = Object.values(read("learning-check").pages).flatMap(p => Object.entries(p.activities)).filter(([, a]) => !a.study).map(([id]) => id);
    expect(free).toEqual(["m03-l01-p01-c05", "m03-l02-p01-c01", "m03-l02-p02-c05"]);
  });
  it("an added block takes its own id and no number; a bad or repeated key is refused", () => {
    expect(blockIds("x", [{}, { _own: "c01" }, {}])).toEqual(["x-b01", "x-c01", "x-b02"]);
    expect(() => blockIds("x", [{ _own: "b09" }])).toThrow(/c01/);
    expect(() => blockIds("x", [{ _own: "c01" }, { _own: "c01" }])).toThrow(/twice/);
  });
});
