// H2-6 (docs/enterprise-h2-6-strict-types.md) — every TypeScript file of the app is checked in strict mode, and it cannot be switched off unnoticed:
// not in the configuration, not by a compiler whose default changes, not for one folder, not for one file.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const CONFIGS = ["tsconfig.app.json", "tsconfig.node.json"];
const STRICT_FAMILY = ["noImplicitAny", "strictNullChecks", "strictFunctionTypes", "strictBindCallApply", "strictPropertyInitialization", "strictBuiltinIteratorReturn", "noImplicitThis", "useUnknownInCatchVariables", "alwaysStrict"];
const rawOf = file => ts.readConfigFile(path.join(root, file), ts.sys.readFile).config;
const optionsOf = file => ts.parseJsonConfigFileContent(rawOf(file), ts.sys, root).options;
const filesUnder = dir => readdirSync(path.join(root, dir), { recursive: true }).map(f => path.join(dir, String(f))).filter(f => /\.tsx?$/.test(f));
/** The codes the compiler reports for a snippet under the given configuration's options. */
function codesOf(source, options) {
  const name = path.join(root, "src", "__strict_probe__.ts");
  const host = ts.createCompilerHost(options);
  const getSourceFile = host.getSourceFile.bind(host), fileExists = host.fileExists.bind(host);
  host.getSourceFile = (f, ...rest) => f === name ? ts.createSourceFile(f, source, ts.ScriptTarget.ES2023, true) : getSourceFile(f, ...rest);
  host.fileExists = f => f === name || fileExists(f);
  const program = ts.createProgram([name], { ...options, types: [] }, host);
  return program.getSemanticDiagnostics(program.getSourceFile(name)).map(d => d.code);
}

describe("H2-6 — strict types", () => {
  it.each(CONFIGS)("%s says so itself, and turns no part of it off", file => {
    const { compilerOptions } = rawOf(file);
    expect(compilerOptions.strict).toBe(true);
    for (const flag of STRICT_FAMILY) expect(compilerOptions[flag], flag).not.toBe(false);
  });

  it("the app's options really refuse a possible null, an untyped parameter and an unset property", () => {
    const options = optionsOf("tsconfig.app.json");
    expect(codesOf("export const f = (x: string | null) => x.length;", options)).toEqual([18047]);
    expect(codesOf("export function g(a) { return a; }", options)).toEqual([7006]);
    expect(codesOf("export class K { p: string; }", options)).toEqual([2564]);
    expect(codesOf("export const ok = (x: string | null) => x?.length ?? 0;", options)).toEqual([]);
  });

  it("`tsc -b` checks all of src: no folder is left out, no second configuration takes one over", () => {
    expect(rawOf("tsconfig.json").references.map(r => path.normalize(r.path)).sort()).toEqual([...CONFIGS].sort());
    const { include, exclude } = rawOf("tsconfig.app.json");
    expect(include).toEqual(["src"]);
    expect(exclude).toBeUndefined();
    expect(JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).scripts.build).toMatch(/^npm run typecheck && /);
  });

  it("no file of src switches its own check off", () => {
    const files = filesUnder("src");
    expect(files.length).toBeGreaterThan(1000);
    expect(files.filter(f => /@ts-nocheck/.test(readFileSync(path.join(root, f), "utf8")))).toEqual([]);
  });
});
