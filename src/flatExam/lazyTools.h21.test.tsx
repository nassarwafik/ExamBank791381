// @vitest-environment happy-dom
//
// H2-1 (docs/enterprise-h2-1-lazy-editor-modules.md) — WHO downloads the flat editor's tools (./tools), observed on the real App: neither the
// sign-in page, nor a signed-in student, nor a teacher without an exam; a teacher with an exam or the templates open, before any click needs
// them. The built output is checked by the bundle guard (flatExamToolsFailures).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import App from "../App";
import { LOAD, button, change, click, installApi, ok, openBuilder, resetBrowser } from "../test-setup/appHarness.h20";

// The count says «loaded» once per file (vitest keeps a mocked module), so only the LAST test here loads the tools; a teacher who opens
// an exam has a file of their own (lazyToolsExam.h21.test.tsx).
const tools = vi.hoisted(() => ({ loads: 0 }));
vi.mock("./tools", async importOriginal => { tools.loads++; return importOriginal(); });
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 50)); });

beforeEach(resetBrowser);
afterEach(cleanup);

describe("H2-1 — who downloads the flat editor's tools", () => {
  it("neither the sign-in page nor a student who signs in and sees the portal", async () => {
    installApi({
      "POST /api/platform-login": () => ok({ role: "student", token: "student-token", displayName: "أحمد محمد" }),
      "GET /api/student-dashboard": () => ok({
        student: { userId: "stu-1", code: "S-1", displayName: "أحمد محمد", classId: "c1", shareAchievements: true },
        classroom: { classId: "c1", name: "الحادي عشر", grade: "11", schoolYear: "2026" }, assignments: [], stats: { assigned: 0, completed: 0, average: null }
      }),
      "GET /api/achievement-feed": () => ok({ posts: [] }),
      "GET /api/student-project-tracker": () => ok({ enrolled: false })
    });
    render(<App />);
    await settle();
    expect(tools.loads).toBe(0);
    await change(document.querySelector('input[autocomplete="username"]'), "S-1");
    await change(document.querySelector('input[type="password"]'), "pw");
    await click(document.querySelector("form.auth-form button[type=submit]"));
    await screen.findByText(/مرحبًا أحمد محمد/, {}, LOAD);
    await settle();
    expect(tools.loads).toBe(0);
  }, 40000);

  it("not a teacher in the builder without an exam; opening the templates loads them", async () => {
    installApi({ "GET /api/templates": () => ok({ templates: [] }) });
    await openBuilder(App);
    await settle();
    expect(tools.loads).toBe(0);
    await click(button(/القوالب/));
    await waitFor(() => expect(tools.loads).toBe(1), LOAD);
  }, 40000);
});

describe("H2-1 — one door to the tools", () => {
  const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
  const files = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter(f => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f)).map(f => f.replace(/\\/g, "/"));
  const runtimeImports = (f: string) => [...readFileSync(join(SRC, f), "utf8").matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^;"']*?\bfrom\s*)?["']([^"']+)["']/gm)].map(m => m[1]);
  const TOOL_MODULES = /(?:^|\/)flatExam\/(?:tools|exportForAi|aiExportDocument|questionActions|autoFix|templates|examInstruction)$/;

  it("no module outside src/flatExam imports a tool statically, and only loadTools.ts loads ./tools", () => {
    expect(files).toContain("flatExam/tools.ts");
    expect(files.filter(f => !f.startsWith("flatExam/") && runtimeImports(f).some(m => TOOL_MODULES.test(m)))).toEqual([]);
    // H2-3 — the editor's hook and its pure edits load with the page: they reach the tools through ./loadTools only.
    for (const f of ["flatExam/useLegacyExamEditor.ts", "flatExam/examEdits.ts", "flatExam/useSavedExams.ts", "flatExam/useExamTemplates.ts"]) {
      expect(runtimeImports(f).length, f).toBeGreaterThan(0);
      expect(runtimeImports(f).filter(m => /^\.\/(?:tools|exportForAi|aiExportDocument|questionActions|autoFix|templates|examInstruction)$/.test(m)), f).toEqual([]);
    }
    expect(files.filter(f => /import\(\s*["'][^"']*\/(?:flatExam\/)?tools["']\s*\)/.test(readFileSync(join(SRC, f), "utf8")))).toEqual(["flatExam/loadTools.ts"]);
    // The bundle guard does not follow edges out of the initial graph, where the loader lives: a student's module that called it would pass there.
    expect(files.filter(f => /["'][^"']*\/loadTools["']/.test(readFileSync(join(SRC, f), "utf8"))).sort()).toEqual(["flatExam/useExamTemplates.ts", "flatExam/useLegacyExamEditor.ts"]);   // H2-3, H2-4: the hooks
    for (const f of ["flatExam/loadTools.ts", "flatExam/flatExamModel.ts"]) expect(runtimeImports(f), f).toEqual([]);   // what App does import brings nothing with it
  });
});
