// H2-8 — docs/component-boundaries.md says what each divided folder depends on, and this check holds the code to it in both directions: a dependency
// that is not written down fails, and so does a written one that no longer exists.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const DOC = "docs/component-boundaries.md";
const doc = fs.readFileSync(DOC, "utf8");
const posix = path.posix;
const filesUnder = (dir, pattern) => fs.readdirSync(dir, { recursive: true }).map(f => posix.join(dir, String(f).split(path.sep).join("/"))).filter(f => pattern.test(f));
const isTest = f => /\.(test|spec)\.|\.d\.ts$|^src\/test-setup\//.test(f);
/** A table's rows under a numbered heading: the folder, and the names in the last column. */
function table(number) {
  const section = doc.split(/^## /m).find(s => s.startsWith(number + "."));
  const names = cell => [...cell.matchAll(/`([^`]+)`/g)].map(m => m[1]);
  return section.split("\n").filter(l => l.startsWith("| `")).map(l => { const cells = l.split("|").slice(1, -1); return { folder: names(cells[0])[0], dependsOn: names(cells.at(-1)) }; });
}
/** The relative modules a TypeScript file loads for their values, at once (types and import() left out). */
function valueImports(file) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  return source.statements.filter(s => (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) && s.moduleSpecifier?.text.startsWith(".")).filter(s => {
    if (ts.isExportDeclaration(s)) return !s.isTypeOnly;
    const clause = s.importClause;
    if (!clause) return true;
    if (clause.isTypeOnly) return false;
    const named = clause.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : null;
    return Boolean(clause.name) || !named || named.some(e => !e.isTypeOnly);
  }).map(s => posix.join(posix.dirname(file), s.moduleSpecifier.text)).filter(t => !/\.css$/.test(t));
}
const folderOf = target => { const parts = target.split("/"); return parts.length === 2 ? "src" : parts[1]; };

describe("H2-8 — component boundaries", () => {
  const web = table(2), api = table(3);
  it("the document describes the divided folders, and they exist", () => {
    expect(web.map(r => r.folder)).toEqual(["src/flatExam", "src/session", "src/signin", "src/shell"]);
    expect(api.map(r => r.folder)).toEqual(["api/src/lib/bank-import", "api/src/lib/bank-classify"]);
    for (const { folder } of [...web, ...api]) expect(fs.existsSync(folder), folder).toBe(true);
  });

  it.each(web)("$folder depends on exactly what the document says", ({ folder, dependsOn }) => {
    const found = new Set(filesUnder(folder, /\.tsx?$/).filter(f => !isTest(f)).flatMap(valueImports).filter(t => !t.startsWith(folder + "/")).map(folderOf));
    expect([...found].sort(), DOC + " §2").toEqual([...dependsOn].sort());
  });

  it.each(api)("$folder depends on exactly what the document says", ({ folder, dependsOn }) => {
    const found = new Set(filesUnder(folder, /\.js$/).flatMap(f => [...fs.readFileSync(f, "utf8").matchAll(/require\(\s*["'`](\.[^"'`]+)["'`]\s*\)/g)].map(m => posix.join(posix.dirname(f), m[1])))
      .filter(t => !t.startsWith(folder + "/")).map(t => posix.relative("api/src/lib", t)));
    expect([...found].sort(), DOC + " §3").toEqual([...dependsOn].sort());
  });

  it("App.tsx only routes: at most 1500 lines, and nothing loads a value from it but the entry", () => {
    expect(fs.readFileSync("src/App.tsx", "utf8").split("\n").length).toBeLessThanOrEqual(1500);
    const loaders = filesUnder("src", /\.tsx?$/).filter(f => !isTest(f)).filter(f => valueImports(f).some(t => /^src\/App(\.tsx)?$/.test(t)));
    expect(loaders.filter(f => f !== "src/main.tsx")).toEqual([]);
  });
});
