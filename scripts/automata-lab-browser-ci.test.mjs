// AUTO-CI (docs/enterprise-automata-lab-a4.md §32) — «مختبر الآلات»'s real-browser check runs in CI
// (`.github/workflows/automata-lab-browser.yml`). This guard keeps that true: the workflow runs the script itself against a real
// Chrome on every pull request that touches what the script's pages are built from, nothing softens or skips it, and a red run
// leaves its pictures. The path filter is not a list kept by hand here: it is checked against the files the script's own pages
// import, so a page that starts to draw from a new place is covered or this test fails.
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = p => readFileSync(root + p, "utf8");
const WORKFLOW = ".github/workflows/automata-lab-browser.yml", SCRIPT = "scripts/check-automata-lab-browser.mjs";
const workflow = read(WORKFLOW), script = read(SCRIPT);

/** The `paths:` of the workflow's pull_request trigger. */
const paths = (workflow.match(/\n  pull_request:\n(?:    .*\n)*?    paths:\n((?:      - .*\n)+)/) || ["", ""])[1].split("\n").filter(Boolean).map(l => l.replace(/^\s*-\s*/, "").replace(/^"(.*)"$/, "$1"));
/** A path filter as GitHub reads it: `**` any depth, `*` inside one name. */
const matcher = glob => new RegExp("^" + glob.split("**").map(part => part.split("*").map(s => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")).join(".*") + "$");
const covered = file => paths.some(p => matcher(p).test(file));
/** The workflow's steps, each with its own text. */
const steps = workflow.slice(workflow.indexOf("\n    steps:\n")).split(/\n(?=      - )/).slice(1);
const certify = steps.filter(s => /^\s*run: node scripts\/check-automata-lab-browser\.mjs\s*$/m.test(s));

/** The pages the script builds, and every file of the repository they import. */
const pages = [...script.matchAll(/browser-harness\/([a-z-]+)\.html/g)].map(m => m[1]).filter((v, i, a) => a.indexOf(v) === i);
const imports = pages.flatMap(page => [...read("browser-harness/" + page + ".tsx").matchAll(/from "\.\.\/(src\/[^"]+)"|import "\.\.\/(src\/[^"]+)"/g)].map(m => m[1] || m[2]))
  .map(f => /\.[a-z]+$/.test(f) ? f : [f + ".tsx", f + ".ts"].find(c => existsSync(root + c)) || f);

describe("the automata lab's browser check runs in CI", () => {
  it("the workflow runs the script itself, once, against a real Chrome", () => {
    expect(certify.length).toBe(1);
    expect(certify[0]).toMatch(/CHROMIUM_PATH: \/usr\/bin\/google-chrome/);
    expect(certify[0]).toMatch(/PLAYWRIGHT_CORE_DIR: \/tmp\/pw/);
    expect(workflow).toMatch(/npm install --prefix \/tmp\/pw --no-save playwright-core@\d+\.\d+\.\d+\n/);   // a pinned driver
    expect(workflow).toMatch(/\n\s+npm ci\n/);                                                              // the lock file's dependencies
  });
  it("nothing softens or skips it: no continue-on-error, no condition on the job or on the step, no swallowed exit, a time limit", () => {
    expect(workflow).not.toMatch(/continue-on-error/);
    expect(workflow).not.toMatch(/\|\|\s*(true|:|exit 0)/);
    expect(certify[0]).not.toMatch(/^\s*if:/m);
    const job = workflow.slice(workflow.indexOf("\njobs:\n"), workflow.indexOf("\n    steps:\n"));
    expect(job).not.toMatch(/^\s*if:/m);
    expect(job).toMatch(/timeout-minutes: \d+/);
    expect(steps.filter(s => /^\s*if:/m.test(s)).map(s => (s.match(/^\s*if: (.*)$/m) || [])[1])).toEqual(["always()"]);   // the upload only
  });
  it("it runs on pull requests, unasked", () => {
    expect(workflow).toMatch(/\non:\n  pull_request:\n    types: \[opened, synchronize, reopened\]\n    paths:\n/);
    expect(workflow).not.toMatch(/paths-ignore|branches-ignore/);
    expect(paths.length).toBeGreaterThan(5);
  });
  it("the script's pages are known, and every file they import is inside the path filter", () => {
    expect([...pages].sort()).toEqual(["automata-design", "automata-exam-paper", "automata-lab", "automaton-question", "machine-question", "machine-trace"]);   // AUTO-S7: the exam paper
    expect(imports.length).toBeGreaterThan(15);
    expect(imports.filter(f => !covered(f))).toEqual([]);
    for (const page of pages) for (const ext of [".html", ".tsx"]) expect(covered("browser-harness/" + page + ext), page + ext).toBe(true);
  });
  it("the drawing every page shares, the script, the build's own files and the workflow are inside the path filter", () => {
    for (const f of ["src/learning/activities/activities.css", "src/learning/activities/automatonDiagram.tsx", "src/studentTools/AutomataLabCanvas.tsx", "src/studentTools/automataLab.css",
      "src/automata/MachineDesignReview.tsx", "src/design-tokens.css", SCRIPT, "vite.config.ts", "package-lock.json", WORKFLOW]) expect(covered(f), f).toBe(true);
    expect(covered("api/src/functions/manage-students.js")).toBe(false);   // the measure itself: a filter, not «everything»
  });
  it("a red run leaves its pictures: they are written outside the folder the script removes, and the upload keeps the hidden folder", () => {
    const shots = (certify[0].match(/SHOT_DIR: (\S+)/) || [])[1], out = (certify[0].match(/HARNESS_OUT: (\S+)/) || [])[1];
    expect(shots).toBe(".harness-automata");
    expect(out).toMatch(/^\.harness-automata\/[a-z]+$/);                    // the script empties and removes HARNESS_OUT: never the pictures' own folder
    expect(script).toContain("fs.rmSync(out, { recursive: true, force: true })");
    expect(workflow).toMatch(/mkdir -p \.harness-automata\n/);              // the script does not make the pictures' folder
    expect(workflow).toMatch(/- uses: actions\/upload-artifact@v\d+\n\s+if: always\(\)\n\s+with:\n\s+name: automata-lab-browser\n\s+path: \.harness-automata\/\n\s+include-hidden-files: true/);
  });
  it("the measure itself: the filter's reading of a pattern", () => {
    expect(["src/a/**", "x/automata-*", "x/q.*", "f.css"].map(g => ["src/a/b/c.ts", "x/automata-lab.tsx", "x/q.html", "f.css", "src/ab/c.ts", "x/y/automata-z", "g.css"].filter(f => matcher(g).test(f))))
      .toEqual([["src/a/b/c.ts"], ["x/automata-lab.tsx"], ["x/q.html"], ["f.css"]]);
  });
});
