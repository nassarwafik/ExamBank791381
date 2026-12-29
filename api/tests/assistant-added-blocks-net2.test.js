// NET2 (docs/enterprise-net2-lessons.md) — a block added beside a page's own material (`revision: true`) is no source of the assistant, and
// it hides none either: a worked example added before the page's exercise used to open a «solution» that swallowed it.
import { describe, expect, it } from "vitest";
import { DATA_DIR, courseIds, pagePassages, readCourseModules } from "../src/lib/assistant/retrieval-index.js";

const texts = page => pagePassages(page).map(x => x.text);
describe("NET2 — added blocks and the assistant's index", () => {
  it("every page of every book is read as if the added blocks were not there", () => {
    let withAdded = 0;
    for (const c of courseIds()) for (const { module } of readCourseModules(DATA_DIR, c).map(m => ({ module: m.module ?? m.content ?? m }))) for (const l of module.lessons) for (const page of l.pages) {
      const own = page.blocks.filter(b => b.revision !== true);
      if (own.length < page.blocks.length) withAdded += 1;
      expect(texts(page), page.id).toEqual(texts({ ...page, blocks: own }));
    }
    expect(withAdded).toBeGreaterThan(200);
  });
});
