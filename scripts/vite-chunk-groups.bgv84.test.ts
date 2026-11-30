import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import config from "../vite.config.ts";
import { NEVER_REMAP } from "../src/recoverableLazy.ts";

// BG-V84 — the build's explicit chunk groups (vite.config.ts) keep React and the module runtime in their own chunks, named as on
// NEVER_REMAP. With Vite 8.4 (Rolldown 1.3) and no groups, both were merged into `registerServiceWorker`, a chunk the in-place
// recovery does not refuse; the bundle guard failed with "NEVER_REMAP name "react" / "rolldown-runtime" is not a chunk of this
// build". The production build itself is the end-to-end check (npm run check:bundle); this suite pins the config's exact shape.

type Group = { name: string; test: RegExp; priority?: number };
const repo = path.resolve(__dirname, "..");
const require = createRequire(path.join(repo, "package.json"));
const groups = (config as { build?: { rollupOptions?: { output?: { codeSplitting?: { groups?: Group[] } } } } })
  .build?.rollupOptions?.output?.codeSplitting?.groups ?? [];
const group = (name: string) => groups.find(g => g.name === name);
/** The real, resolved file of a package path, as Rolldown sees the module id. */
const resolved = (spec: string) => fs.realpathSync(require.resolve(spec));
const reactDir = path.dirname(resolved("react/package.json"));

describe("BG-V84 — the explicit chunk groups keep the deny-list true to the build", () => {
  it("declares exactly the two groups, react and rolldown-runtime, each a regular expression", () => {
    expect(groups.map(g => g.name).sort()).toEqual(["react", "rolldown-runtime"]);
    for (const g of groups) expect(g.test).toBeInstanceOf(RegExp);
  });

  it("every group name is on NEVER_REMAP (a group exists only to keep a refused shell chunk under its name)", () => {
    for (const g of groups) expect(NEVER_REMAP.has(g.name), g.name).toBe(true);
  });

  it("the runtime group captures Rolldown's virtual runtime module and nothing that only looks like it", () => {
    const t = group("rolldown-runtime")!.test;
    expect(t.test("\0rolldown/runtime.js")).toBe(true);
    expect(t.test("\0rolldown\\runtime.js")).toBe(true);
    for (const id of ["rolldown/runtime.js", path.join(repo, "src/rolldown/runtime.js"), "\0rolldown/runtime.js?x", "\0vite/preload-helper.js"])
      expect(t.test(id), id).toBe(false);
  });

  it("the react group captures React's core (its entry and production build) as resolved from node_modules", () => {
    const t = group("react")!.test;
    const core = [resolved("react"), path.join(reactDir, "cjs", "react.production.js")];
    for (const id of core) { expect(fs.existsSync(id), id).toBe(true); expect(t.test(id), id).toBe(true); }
  });

  it("the react group leaves react-dom, the JSX runtime, the scheduler and application files where the automatic split puts them", () => {
    const t = group("react")!.test;
    const others = [
      resolved("react-dom"), resolved("react-dom/client"), resolved("react/jsx-runtime"), resolved("scheduler"),
      path.join(reactDir, "cjs", "react-jsx-runtime.production.js"), path.join(reactDir, "cjs", "react.development.js"),
      path.join(repo, "src", "react", "index.js"), path.join(repo, "node_modules", "react-is", "index.js"),
    ];
    for (const id of others) expect(t.test(id), id).toBe(false);
  });
});
