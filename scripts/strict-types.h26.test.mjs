// H2-6 (docs/enterprise-h2-6-strict-types.md) — every TypeScript file of src is checked in strict mode, and that cannot be lost unnoticed: not by
// the configurations or one they extend, not by a compiler whose default changes, not for one folder, not for one file.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const CONFIGS = ["tsconfig.app.json", "tsconfig.node.json"];
const STRICT_FAMILY = ["noImplicitAny", "strictNullChecks", "strictFunctionTypes", "strictBindCallApply", "strictPropertyInitialization", "strictBuiltinIteratorReturn", "noImplicitThis", "useUnknownInCatchVariables", "alwaysStrict"];
const rawOf = file => ts.readConfigFile(path.join(root, file), ts.sys.readFile).config;
/** The configuration as the compiler resolves it, whatever it extends. */
const resolved = file => ts.parseJsonConfigFileContent(rawOf(file), ts.sys, root);
const relative = f => path.relative(root, f).split(path.sep).join("/");
const SOURCES = readdirSync(path.join(root, "src"), { recursive: true }).map(f => "src/" + String(f).split(path.sep).join("/")).filter(f => /\.[cm]?tsx?$/.test(f));

/** The codes the compiler reports for each snippet under the given options: one program, no library (its few types are declared here). */
function codesOf(snippets, options) {
  const lib = "interface Array<T> { length: number } interface String { length: number } interface Boolean {} interface Number {} interface Object {} interface RegExp {} interface Function {} interface CallableFunction {} interface NewableFunction {} interface IArguments {}";
  const files = new Map([["/lib.d.ts", lib], ...snippets.map((s, i) => ["/probe" + i + ".ts", s])]);
  const host = {
    getSourceFile: (f, target) => files.has(f) ? ts.createSourceFile(f, files.get(f), target, true) : undefined,
    getDefaultLibFileName: () => "/none.d.ts", getCurrentDirectory: () => "/", getCanonicalFileName: f => f, useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n", writeFile: () => {}, fileExists: f => files.has(f), readFile: f => files.get(f), directoryExists: () => false, getDirectories: () => []
  };
  const program = ts.createProgram([...files.keys()], { ...options, types: [], lib: undefined, noLib: true, incremental: false, tsBuildInfoFile: undefined }, host);
  return snippets.map((_, i) => program.getSemanticDiagnostics(program.getSourceFile("/probe" + i + ".ts")).map(d => d.code));
}

describe("H2-6 — strict types", () => {
  it.each(CONFIGS)("%s is strict, says so itself, and no part of it is off", file => {
    expect(rawOf(file).compilerOptions.strict).toBe(true);
    const { options } = resolved(file);
    expect(options.strict).toBe(true);
    for (const flag of STRICT_FAMILY) expect(options[flag], flag).not.toBe(false);
    expect(options.noCheck).not.toBe(true);
  });

  it("the app's options really refuse a possible null, an untyped parameter and an unset property", () => {
    expect(codesOf([
      "export const f = (x: string | null) => x.length;",
      "export function g(a) { return a; }",
      "export class K { p: string; }",
      "export const ok = (x: string | null) => x ? x.length : 0;"
    ], resolved("tsconfig.app.json").options)).toEqual([[18047], [7006], [2564], []]);
  });

  it("the build's type check covers every TypeScript file of src, and the build tools' configuration", () => {
    expect(rawOf("tsconfig.json").references.map(r => path.normalize(r.path)).sort()).toEqual([...CONFIGS].sort());
    expect(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts.build).toMatch(/^npm run typecheck && /);
    const checked = new Set(resolved("tsconfig.app.json").fileNames.map(relative));
    expect(SOURCES.length).toBeGreaterThan(1000);
    expect(SOURCES.filter(f => !checked.has(f))).toEqual([]);
    expect(resolved("tsconfig.node.json").fileNames.map(relative)).toContain("vite.config.ts");
  });

  it("no file of src switches its own check off", () => {
    expect(SOURCES.filter(f => /@ts-nocheck/i.test(readFileSync(path.join(root, f), "utf8")))).toEqual([]);
  });
});
