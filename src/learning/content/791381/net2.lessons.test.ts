// NET2 (docs/enterprise-net2-lessons.md) — the teaching added to book 791381: valid, never a study activity, and it changes neither the
// printed book's blocks nor what the assistant reads on the page.
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { COURSE_MODULE_LOADERS } from "../bundledModules";
import type { ContentModule } from "../types";
import { studyActivityOf } from "../../study/eligibility";
import { NET2_A } from "./extra/net2a";
import { NET2_B } from "./extra/net2b";
import { NET2_C } from "./extra/net2c";
import { NET2_D } from "./extra/net2d";

const { pagePassages } = createRequire(import.meta.url)("../../../../api/src/lib/assistant/retrieval-index.js") as { pagePassages: (p: unknown) => { text: string }[] };
const added = [...NET2_A, ...NET2_B, ...NET2_C, ...NET2_D].flatMap(x => x.blocks);
const modules = await Promise.all(Object.values(COURSE_MODULE_LOADERS["791381"]).map(async l => (await l()).default as ContentModule));
const pages = modules.flatMap(m => m.lessons.flatMap(l => l.pages));

describe("NET2 — the added teaching", () => {
  it("every block is on its page once, under an id of its own, and is no study activity", () => {
    const ids = pages.flatMap(p => p.blocks.map(b => b.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of added) { expect(ids, b.id).toContain(b.id); expect(b.id).toMatch(/^m\d\d-l\d\d-p\d\d-[ex]\d\d$/); expect((b as { origin?: string }).origin, b.id).toBe("teacher-enrichment"); expect(studyActivityOf(b), b.id).toBeNull(); }
  });
  it("the assistant reads the page's own blocks as if nothing was added, a worked example included", () => {
    for (const p of pages) expect(pagePassages(p).map(x => x.text), p.id).toEqual(pagePassages({ ...p, blocks: p.blocks.filter(b => !("revision" in b && b.revision) || b.type === "visual") }).map(x => x.text));
  });
});
