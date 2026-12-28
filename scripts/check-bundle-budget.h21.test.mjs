// H2-1 (docs/enterprise-h2-1-lazy-editor-modules.md) — the bundle guard keeps the flat exam editor's tools out of the initial graph and out
// of everything a student's page can load (flatExamToolsFailures, pure). Fail-first: on the dist of main 792f887c it reported the tools in
// the initial index-*.js.
import { describe, it, expect } from "vitest";
import { flatExamToolsFailures, FLAT_EXAM_TOOLS_SIGNATURES } from "./check-bundle-budget.mjs";

const TOOLS = FLAT_EXAM_TOOLS_SIGNATURES.join(" ");
const run = (chunks, over = {}) => flatExamToolsFailures({ initial: ["index-a.js"], all: Object.keys(chunks), read: f => chunks[f], studentReach: ["StudentPortal-b.js"], dynamicTargets: ["tools-c.js", "StudentPortal-b.js"], ...over });
const good = { "index-a.js": "app", "StudentPortal-b.js": "portal", "tools-c.js": TOOLS };

describe("H2-1 — flatExamToolsFailures", () => {
  it("passes when the tools are one chunk loaded on demand", () => {
    expect(run(good)).toEqual([]);
  });
  it.each(FLAT_EXAM_TOOLS_SIGNATURES)("fails when «%s» alone returns to an initial file", sig => {
    expect(run({ ...good, "index-a.js": "app " + sig }).join("\n")).toMatch(/index-a\.js \(initial\) carries the flat exam editor's tools/);
  });
  it.each(FLAT_EXAM_TOOLS_SIGNATURES)("fails when «%s» is in no chunk (a stale list)", sig => {
    expect(run({ ...good, "tools-c.js": TOOLS.replace(sig, "") }).join("\n")).toContain(`"${sig}" was not found in any chunk`);
  });
  it("fails when a student's page can load them, and when nothing loads them on demand", () => {
    expect(run(good, { studentReach: ["StudentPortal-b.js", "tools-c.js"] }).join("\n")).toMatch(/tools-c\.js .*a student's page can load it/);
    expect(run(good, { dynamicTargets: ["StudentPortal-b.js"] }).join("\n")).toMatch(/tools-c\.js .*not loaded on demand/);
  });
  it("fails when they are spread over several chunks", () => {
    expect(run({ ...good, "other-d.js": FLAT_EXAM_TOOLS_SIGNATURES[0] }, { dynamicTargets: ["tools-c.js", "other-d.js"] }).join("\n")).toMatch(/spread over 2 chunks/);
  });
});
