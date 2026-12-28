// BGR27 + BGR28 — the «بجروتي+» gates stay wired (design record docs/enterprise-bagrut-bgr-plan.md §41, §42). The mutation workflow runs
// EVERY campaign on the shared runner, and its path filter covers every file a campaign mutates (a change to a guarded file that the
// filter missed would skip the campaigns silently); the browser workflow runs its check on the production build; neither is softened,
// and neither asks for more than reading the repository.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = f => readFileSync(root + f, "utf8");
const mutation = read(".github/workflows/bagrut-mutation-bgr27.yml");
const browser = read(".github/workflows/bagrut-browser-bgr28.yml");
const paths = yml => [...yml.matchAll(/^      - "([^"]+)"$/gm)].map(m => m[1]);
const globRe = g => new RegExp("^" + g.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*\*/g, "§§").replace(/\*/g, "[^/]*").replace(/§§/g, ".*") + "$");
const covered = (yml, file) => paths(yml).some(g => globRe(g).test(file));
const campaigns = readdirSync(root + "scripts").filter(f => /^mutate-bgr\d+\.mjs$/.test(f) && read("scripts/" + f).includes("./lib/bagrut-mutation-runner.mjs")).map(f => f.slice(7, -4)).sort();

describe("BGR27 the mutation campaigns run in CI", () => {
  it("every campaign on the shared runner is a job of the matrix, and only those", () => {
    expect(campaigns).toEqual(["bgr21", "bgr22", "bgr23", "bgr24", "bgr25", "bgr26", "bgr29", "bgr30", "bgr31", "bgr33", "bgr34", "bgr35", "bgr36", "bgr37", "bgr38", "bgr39", "bgr40", "bgr41", "bgr42", "bgr43", "bgr44", "bgr45", "bgr47", "bgr48", "bgr49", "bgr50", "bgr51", "bgr52", "bgr53", "bgr57", "bgr58", "bgr60", "bgr61"]);
    const matrix = (mutation.match(/campaign: \[([^\]]+)\]/) || [])[1].split(",").map(s => s.trim()).sort();
    expect(matrix).toEqual(campaigns);
    expect(mutation).toContain("run: node scripts/mutate-${{ matrix.campaign }}.mjs");
    expect(mutation).toContain("fail-fast: false");                              // one red campaign never hides another
  });

  it("the path filter covers every file a campaign mutates or runs, the runner and the workflow itself", async () => {
    for (const c of campaigns) {
      const { MUTANTS } = await import(pathToFileURL(root + "scripts/mutate-" + c + ".mjs").href);
      for (const m of MUTANTS) for (const e of m.edits) expect(covered(mutation, e.file), c + " mutates " + e.file).toBe(true);
      expect(covered(mutation, "scripts/mutate-" + c + ".mjs"), c).toBe(true);
      const tests = [...read("scripts/mutate-" + c + ".mjs").matchAll(/"((?:api\/tests|src)\/[^"]+\.test\.[a-z]+)"/g)].map(t => t[1]);
      expect(tests.length, c).toBeGreaterThan(0);
      for (const t of tests) expect(covered(mutation, t), c + " runs " + t).toBe(true);
    }
    for (const f of ["scripts/lib/bagrut-mutation-runner.mjs", ".github/workflows/bagrut-mutation-bgr27.yml"]) expect(covered(mutation, f), f).toBe(true);
  });

  // BGR36 (design record §50.6): a mutant whose text no longer occurs once is a campaign that cannot run — found here, by `npm test`,
  // before CI runs the campaign (a change to a guarded file must move the mutant with it, never drop it).
  it("every mutant of every campaign still finds its text exactly once", async () => {
    for (const c of campaigns) {
      const { MUTANTS } = await import(pathToFileURL(root + "scripts/mutate-" + c + ".mjs").href);
      for (const m of MUTANTS) for (const e of m.edits) expect([m.id, e.file, read(e.file).split(e.find).length - 1]).toEqual([m.id, e.file, 1]);
    }
  });

  it("the ledger is uploaded even on failure, and the tree is checked after the run", () => {
    expect(mutation).toMatch(/if: always\(\)\n\s+run: test -z "\$\(git status --porcelain\)"/);
    expect(mutation).toMatch(/uses: actions\/upload-artifact@v7\n\s+if: always\(\)/);
  });
});

describe("BGR28 the real-Chromium gate runs in CI", () => {
  it("builds the production app and runs the check", () => {
    expect(browser).toMatch(/npm run build\n/);
    expect(browser).toContain("run: node scripts/check-bagrut-browser-bgr28.mjs");
    expect(browser).toMatch(/path: \.harness-bgr28\/\n\s+include-hidden-files: true/);
  });
  it("runs on pull requests that touch the module's screens, server, the shell, the harness or itself", () => {
    for (const f of ["src/bagrutScreens/BagrutPage.tsx", "src/bagrutScreens/bagrutRoute.ts", "src/App.tsx", "src/session/useTeacherSession.ts", "src/flatExam/useLegacyExamEditor.ts", "src/flatExam/useSavedExams.ts", "src/flatExam/TeacherBuilderPage.tsx", "src/signin/LoginPage.tsx", "api/src/functions/bagrut-records.js", "api/src/functions/owner-bagrut.js", "api/src/lib/bagrut/scope.js", "browser-harness/learning-l8-api.cjs", "scripts/check-bagrut-browser-bgr28.mjs", ".github/workflows/bagrut-browser-bgr28.yml"]) expect(covered(browser, f), f).toBe(true);
  });
});

describe("both gates", () => {
  it("are not softened and only read the repository", () => {
    for (const yml of [mutation, browser]) {
      expect(yml).not.toMatch(/continue-on-error/);
      expect(yml).toMatch(/permissions:\n  contents: read\n/);
      expect(yml).not.toMatch(/secrets\./);
      expect(yml).toMatch(/on:\n  pull_request:/);
    }
  });
});
