// P2 (initial bundle headroom, docs/performance-initial-bundle-p2.md) — the source side of the two moves out of the initial JavaScript.
// The built output is checked by the bundle guard (scripts/check-bundle-budget.mjs, startupHeadroomFailures); these tests name the
// reason at the source line. Fail-first on 907658d6: App.tsx imported the shell statically and isStructuredExam from ./examTypes.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = dirname(fileURLToPath(import.meta.url));
const read = (f: string) => readFileSync(join(SRC, f), "utf8");
/** The runtime import / export statements of a module (`import type …` and `export type …` are erased by the build). */
const runtimeImportsOf = (src: string) => [...src.matchAll(/^\s*(import|export)\s+(?!type\b)([^;"']*?\bfrom\s*)?["']([^"']+)["']/gm)]
  .filter(m => !(m[2] && /^\s*\{\s*type\b[^,}]*\}\s*from/.test(m[2])))
  .map(m => m[3]);

describe("P2 — startup modules keep the teacher's shell and the question type catalog out of the initial graph", () => {
  const app = read("App.tsx");

  it("App.tsx loads the teacher's app shell through its gate, never by a static import", () => {
    expect(runtimeImportsOf(app)).not.toContain("./shell/TeacherAppShell");
    expect(runtimeImportsOf(read("session/useTeacherSession.ts"))).not.toContain("../shell/TeacherAppShell");   // H2-2: the session loads with the page
    expect(runtimeImportsOf(app)).toContain("./shell/TeacherAppShellGate");
    expect(runtimeImportsOf(read("shell/teacherAppShellPreload.ts"))).toEqual(["../flatExam/builderPagePreload"]);   // the preload reaches the shell only through import()
    expect(runtimeImportsOf(read("flatExam/builderPagePreload.ts"))).toEqual([]);   // H2-5: and the builder page likewise
    expect(read("shell/TeacherAppShellGate.tsx")).toMatch(/lazy\(lazyWithRetry\(\(\) => import\("\.\/TeacherAppShell"\), "teacher-app-shell"\)\)/);
  });

  it("App.tsx keeps the shell's stylesheets, in the shell's own order, so the stylesheet cascade does not change", () => {
    // TeacherAppShell's stylesheets after those of the modules it imports first (SchoolBadge → schoolBadge.css): the order the static
    // import gave them. A stylesheet added to the shell must be added here too, or it would load late, after the app's own.
    const shellCss = runtimeImportsOf(read("shell/TeacherAppShell.tsx")).filter(s => s.endsWith(".css")).map(s => "./" + posix.join("shell", s));
    const expected = ["./ui/schoolBadge.css", ...shellCss];
    const appCss = runtimeImportsOf(app).filter(s => s.endsWith(".css")).map(s => "./" + posix.normalize(s));
    const at = appCss.indexOf(expected[0]);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(appCss.slice(at, at + expected.length)).toEqual(expected);
    expect(appCss.indexOf("./App.css")).toBeGreaterThan(at);   // before the app's own stylesheets, as before
  });

  it("App.tsx imports nothing at runtime from ./examTypes (its catalog snapshots would come along); isStructuredExam is in ./examShape", () => {
    expect(runtimeImportsOf(app)).not.toContain("./examTypes");
    for (const hook of ["session/useTeacherSession.ts", "flatExam/useLegacyExamEditor.ts", "flatExam/useSavedExams.ts", "flatExam/useExamTemplates.ts", "flatExam/useExamRequest.ts", "signin/LoginPage.tsx", "session/StudentEntry.tsx"]) expect(runtimeImportsOf(read(hook)), hook).not.toContain("../examTypes");   // the hooks taken out of it
    expect(runtimeImportsOf(app)).toContain("./examShape");
    expect(runtimeImportsOf(read("examShape.ts"))).toEqual([]);                    // the shape test needs nothing at runtime
    expect(read("examTypes.ts")).toMatch(/export \{ isStructuredExam \} from "\.\/examShape";/);   // every other caller is unchanged
  });

  it("App.tsx loads the builder page through its gate, never by a static import (H2-5)", () => {
    for (const page of ["TeacherBuilderPage", "BuilderSetup", "FlatExamView"]) expect(runtimeImportsOf(app)).not.toContain("./flatExam/" + page);
    expect(runtimeImportsOf(app)).toContain("./flatExam/TeacherBuilderPageGate");
    expect(runtimeImportsOf(read("flatExam/TeacherBuilderPageGate.tsx"))).not.toContain("./TeacherBuilderPage");
    // the page's stylesheets stay in App.tsx: loaded late they would come after the app's own and change the cascade
    for (const page of ["TeacherBuilderPage", "BuilderSetup", "FlatExamView"]) expect(runtimeImportsOf(read("flatExam/" + page + ".tsx")).filter(s => s.endsWith(".css")), page).toEqual([]);
  });

  it("App.tsx keeps useFocusTrap and IconButton in the initial graph (review fix 1: the Reader's first-load headroom)", () => {
    // As chunks of their own, the Learning Reader's first load (budget LEARNING_BUDGETS_KB.readerFirstLoad) paid for useFocusTrap
    // alone: its headroom fell from 739 to 106 B. The budget itself would not notice their removal, so the reason is pinned here.
    expect(runtimeImportsOf(app)).toContain("./ui/useFocusTrap");
    expect(runtimeImportsOf(app)).toContain("./ui/IconButton");
  });
});
