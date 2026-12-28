/// <reference types="node" />
// Phase 11A — the CI quality gate is part of the product's safety net: the deploy job must depend on a gate that
// runs the full test suite, the production build (tsc + vite + bundle guard) and lint, in that order. Lint must stay
// able to fail the gate on ERROR-level findings (the React rules-of-hooks rule is kept at "error"), while the
// recorded number of warnings does not block and one more does (LNT1). This file reads the workflow and configs as text (no YAML dependency).
import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { spawnSync } from "child_process";
import { tmpdir } from "os";
import { join } from "path";
import { fileURLToPath } from "url";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const WORKFLOW = read("../.github/workflows/azure-static-web-apps-white-grass-0ce642c10.yml");

/** The text of one top-level job block (from `  <name>:` to the next two-space job key). */
function jobBlock(name: string): string {
  const start = WORKFLOW.indexOf("\n  " + name + ":\n");
  expect(start, `job ${name}`).toBeGreaterThanOrEqual(0);
  const rest = WORKFLOW.slice(start + 1);
  const next = rest.slice(3).search(/\n  [a-z_]+:\n/);
  return next === -1 ? rest : rest.slice(0, next + 3);
}

describe("CI quality gate (Phase 11A)", () => {
  const pkg = JSON.parse(read("../package.json")) as { scripts: Record<string, string> };
  it("LNT1: the lint script passes at its record and fails one warning above it", () => {
    const dir = mkdtempSync(join(tmpdir(), "lnt1-"));
    try {
      const record = Number(/--max-warnings=(\d+)/.exec(pkg.scripts.lint)?.[1] ?? 233);
      const run = (warnings: number) => {
        writeFileSync(join(dir, "sample.js"), Array.from({ length: warnings }, (_, i) => "const unused" + i + " = " + i + ";\n").join(""));
        const args = pkg.scripts.lint.split(" ").slice(1);
        return spawnSync(process.execPath, [fileURLToPath(new URL("../node_modules/oxlint/bin/oxlint", import.meta.url)), ...args, dir], { encoding: "utf8" }).status;
      };
      expect([run(record), run(record + 1)]).toEqual([0, 1]);
    }
    finally { rmSync(dir, { recursive: true, force: true }); }
  }, 30000);
  it("the gate runs tests, then the build, then lint — each as its own step", () => {
    const gate = jobBlock("quality_gate");
    const test = gate.indexOf("run: npm test"), build = gate.indexOf("run: npm run build"), lint = gate.indexOf("run: npm run lint");
    expect(test).toBeGreaterThan(0);
    expect(build).toBeGreaterThan(test);
    expect(lint).toBeGreaterThan(build);
    expect(gate).not.toMatch(/npm run lint\s*\|\|\s*true|continue-on-error:\s*true/);   // lint can actually fail the gate
  });
  it("deployment still depends on the gate", () => {
    expect(jobBlock("build_and_deploy_job")).toMatch(/needs:\s*quality_gate/);
  });
  it("a Dependabot pull request skips ONLY the preview upload (no token in its runs); the gate, the lab builds and every other deploy are untouched", () => {
    const deploy = jobBlock("build_and_deploy_job");
    const step = (name: string) => {
      const at = deploy.indexOf("- name: " + name);
      expect(at, name).toBeGreaterThan(0);
      const next = deploy.indexOf("\n      - name: ", at + 1);
      return deploy.slice(at, next === -1 ? undefined : next);
    };
    // the upload runs on every push to main and on every pull request NOT opened by Dependabot
    expect(step("Build And Deploy")).toContain("if: github.event_name == 'push' || github.event.pull_request.user.login != 'dependabot[bot]'");
    expect(step("Preview skipped")).toContain("if: github.event_name == 'pull_request' && github.event.pull_request.user.login == 'dependabot[bot]'");
    // the lab builds and the gate have no such condition: they run for Dependabot too
    for (const name of ["Install the .NET 10 SDK", "Build the teacher C# lab", "Place the on-device Python lab"]) expect(step(name), name).not.toMatch(/^\s*if:/m);
    expect(jobBlock("quality_gate")).not.toMatch(/dependabot/);
    expect(deploy).toMatch(/needs:\s*quality_gate/);
    // Dependabot is never handed the deployment token
    expect(WORKFLOW).not.toMatch(/secrets\.\w*DEPENDABOT|skip_deploy_on_missing_secrets/i);
    expect(jobBlock("close_pull_request_job")).toContain("github.event.pull_request.user.login != 'dependabot[bot]'");
  });
  it("the build script keeps typecheck + bundle guard; lint is oxlint with rules-of-hooks at error", () => {
    expect(pkg.scripts.build).toBe("npm run typecheck && vite build && npm run check:bundle && npm run check:csp && npm run check:protected-assets");   // D2 appended the CSP gate (C17); Tadris+ P5-C the protected-assets gate
    // The typecheck is still `tsc -b` over the project references, the first build step; it only names Node's heap (validation-matrix §10).
    expect(pkg.scripts.typecheck).toMatch(/^node --max-old-space-size=\d+ node_modules\/typescript\/bin\/tsc -b$/);
    // LNT1 (owner decision 2026-12-27) — the number is the RECORD of today's warnings and only ever goes DOWN: one warning more fails the
    // gate; a phase that removes warnings lowers it here and in package.json. Raising it needs the owner's own decision.
    expect(pkg.scripts.lint).toBe("oxlint --max-warnings=230");
    const oxlint = JSON.parse(read("../.oxlintrc.json")) as { rules: Record<string, unknown> };
    expect(oxlint.rules["react/rules-of-hooks"]).toBe("error");
  });
});
