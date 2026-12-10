// L4 (docs/enterprise-csharp-lab-live-plan.md §3) — the completion rule of the production bundle guard. Completion ships ONLY as the
// C# studio's suggest list, in a lazy chunk that nothing of an exam's coding question can load (any edge, any depth), and it must ship.
import { describe, it, expect, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { completionFailures, everythingReachable } from "./check-bundle-budget.mjs";

const temps = [];
afterAll(() => { for (const t of temps) fs.rmSync(t, { recursive: true, force: true }); });
function dist(chunks) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "l4-guard-"));
  temps.push(root);
  fs.mkdirSync(path.join(root, "assets"));
  for (const [file, text] of Object.entries(chunks)) fs.writeFileSync(path.join(root, "assets", file), text);
  return root;
}

const studio = { file: "monacoStudioEngine-a.js", signatures: ["suggest-widget", "editor.action.triggerSuggest"] };
const base = { carriers: [studio], initial: ["index-a.js"], codingReach: ["CodingResponse-a.js", "monacoEngine-a.js"], dynamicTargets: new Set(["monacoStudioEngine-a.js", "monacoEngine-a.js"]) };

describe("L4 completionFailures — the studio's suggest list only, never where an exam can reach", () => {
  it("the studio's lazy suggest chunk, unreachable from the coding question, passes", () => {
    expect(completionFailures(base)).toEqual([]);
  });
  it("fails when the coding question chunks can reach the completion chunk", () => {
    const out = completionFailures({ ...base, codingReach: [...base.codingReach, studio.file] });
    expect(out.join("\n")).toMatch(/exam's coding question chunks can reach it/);
  });
  it("fails when the exam engine itself carries the suggest list", () => {
    const out = completionFailures({ ...base, carriers: [studio, { file: "monacoEngine-a.js", signatures: ["suggest-widget"] }] });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatch(/^monacoEngine-a\.js .*exam's coding question/);
  });
  it("fails in the initial graph and when not behind a dynamic edge", () => {
    expect(completionFailures({ ...base, initial: [studio.file] }).join("\n")).toMatch(/\(initial\)/);
    expect(completionFailures({ ...base, dynamicTargets: new Set() }).join("\n")).toMatch(/not behind a dynamic edge/);
  });
  it("parameter hints and inline suggestions are forbidden everywhere, the studio included", () => {
    for (const sig of ["parameter-hints-widget", "editor.action.triggerParameterHints", "editor.action.inlineSuggest.trigger"]) {
      const out = completionFailures({ ...base, carriers: [{ ...studio, signatures: [...studio.signatures, sig] }] });
      expect(out.join("\n"), sig).toContain(sig);
    }
  });
  it("fails when no chunk carries the studio's completion (a stale signature list must not pass silently)", () => {
    expect(completionFailures({ ...base, carriers: [] }).join("\n")).toMatch(/no chunk carries the C# studio's completion/);
  });
});

describe("L4 everythingReachable — static and dynamic edges, any depth, stopping at the app shell", () => {
  const d = dist({
    "CodingResponse-a.js": `import{a}from"./shared-a.js";const e=()=>import("./monacoEngine-a.js");export{e};`,
    "shared-a.js": `import"./index-a.js";export const a=1;`,
    "monacoEngine-a.js": `const w=()=>import("./deep-a.js");export{w};`,
    "deep-a.js": `import"./deeper-a.js";`,
    "deeper-a.js": `export const z=1;`,
    "index-a.js": `const p=()=>import("./StudentPortal-a.js");`,
    "StudentPortal-a.js": `const s=()=>import("./monacoStudioEngine-a.js");`,
    "monacoStudioEngine-a.js": `export const x="suggest-widget";`,
  });
  it("follows static and dynamic edges to any depth", () => {
    expect(everythingReachable(d, ["CodingResponse-a.js"], ["index-a.js"]).sort()).toEqual(["CodingResponse-a.js", "deep-a.js", "deeper-a.js", "monacoEngine-a.js", "shared-a.js"]);
  });
  it("without the shell stop the entry makes every screen reachable — the reason the stop exists", () => {
    expect(everythingReachable(d, ["CodingResponse-a.js"])).toContain("monacoStudioEngine-a.js");
  });
  it("a direct dynamic edge from the coding question to the studio engine is caught", () => {
    const e = dist({ "CodingResponse-a.js": `const s=()=>import("./x-a.js");`, "x-a.js": `import"./monacoStudioEngine-a.js";`, "monacoStudioEngine-a.js": "", "index-a.js": "" });
    expect(everythingReachable(e, ["CodingResponse-a.js"], ["index-a.js"])).toContain("monacoStudioEngine-a.js");
  });
});
