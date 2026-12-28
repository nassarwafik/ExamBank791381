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
  return section.split("\n").filter(l => l.startsWith("| `")).map(l => { const cells = l.split("|").slice(1, -1); return { folder: names(cells[0])[0], beforeLast: names(cells.at(-2)), dependsOn: names(cells.at(-1)) }; });
}
const parse = (file, kind = ts.ScriptKind.Unknown) => ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, kind);
const CSS = /\.css$/;
/** The file a relative import names; null when there is none. */
const resolve = (from, to) => {
  const base = posix.join(posix.dirname(from), to);
  return [base, base + ".ts", base + ".tsx", base + ".js", base.replace(/\.js$/, ".ts"), base + "/index.ts", base + "/index.tsx", base + "/index.js"].find(f => fs.existsSync(f) && fs.statSync(f).isFile()) ?? null;
};
/** The files a TypeScript file loads at once. Only `import type` / `export type` loads nothing: with verbatimModuleSyntax, `import { type X }` still loads the module. */
function loads(file) {
  return parse(file).statements.flatMap(s => {
    const to = ts.isImportEqualsDeclaration(s) && ts.isExternalModuleReference(s.moduleReference) ? s.moduleReference.expression : (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) ? s.moduleSpecifier : null;
    if (!to?.text.startsWith(".") || CSS.test(to.text) || s.isTypeOnly || s.importClause?.isTypeOnly) return [];
    return [resolve(file, to.text) ?? `not found: ${to.text} in ${file}`];
  });
}
/** Every module an API file asks for, by require or import(): a file for a relative one, the package's name otherwise. */
function requires(file) {
  const out = [];
  const visit = node => {
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText() === "require")) {
      const to = node.arguments[0];
      const text = to && ts.isStringLiteralLike(to) ? to.text : `not a plain name in ${file}`;
      out.push(text.startsWith(".") ? resolve(file, text) ?? `not found: ${text} in ${file}` : text);
    }
    ts.forEachChild(node, visit);
  };
  visit(parse(file, ts.ScriptKind.JS));
  return out;
}
/** The folder of src a file is in ("src" for its root); a file outside src keeps its whole path, which no row can hold. */
const folderOf = file => { const parts = file.split("/"); return parts[0] !== "src" ? file : parts.length === 2 ? "src" : parts[1]; };

describe("H2-8 — component boundaries", () => {
  const web = table(2), api = table(3);
  it("the document describes the divided folders, and they exist", () => {
    expect(web.map(r => r.folder)).toEqual(["src/flatExam", "src/session", "src/signin", "src/shell"]);
    expect(api.map(r => r.folder)).toEqual(["api/src/lib/bank-import", "api/src/lib/bank-classify"]);
    for (const { folder } of [...web, ...api]) expect(fs.existsSync(folder), folder).toBe(true);
  });

  it.each(web)("$folder depends on exactly what the document says", ({ folder, dependsOn }) => {
    const found = new Set(filesUnder(folder, /\.tsx?$/).filter(f => !isTest(f)).flatMap(loads).filter(t => !t.startsWith(folder + "/")).map(folderOf));
    expect([...found].sort(), DOC + " §2").toEqual([...dependsOn].sort());
  });

  it.each(api)("$folder depends on exactly what the document says", ({ folder, dependsOn }) => {
    const found = new Set(filesUnder(folder, /\.js$/).flatMap(requires).filter(t => t.includes("/") && !t.startsWith(folder + "/") && !t.startsWith("@azure/")).map(t => t.replace(/^api\/src\/lib\/(.+)\.js$/, "$1")));
    expect([...found].sort(), DOC + " §3").toEqual([...dependsOn].sort());
  });

  // Any module outside the folder counts, not only a storage one: a decision module that starts to need one is worth a look.
  it.each(api)("in $folder, storage is reached from the files the document names, and no other", ({ folder, beforeLast }) => {
    const reaches = (file, seen = new Set()) => !seen.has(file) && Boolean(seen.add(file)) && requires(file).some(t => t.startsWith("@azure/") || (t.startsWith(folder + "/") ? reaches(t, seen) : t.includes("/")));
    expect(filesUnder(folder, /\.js$/).filter(f => reaches(f)).map(f => posix.basename(f)).sort(), DOC + " §3").toEqual([...beforeLast].sort());
  });

  it("App.tsx only routes: at most 1500 lines, and nothing loads a value from it but the entry", () => {
    expect(fs.readFileSync("src/App.tsx", "utf8").trimEnd().split("\n").length).toBeLessThanOrEqual(1500);
    const loaders = filesUnder("src", /\.tsx?$/).filter(f => !isTest(f)).filter(f => /\/App["'`.]/.test(fs.readFileSync(f, "utf8"))).filter(f => loads(f).includes("src/App.tsx"));
    expect(loaders.filter(f => f !== "src/main.tsx")).toEqual([]);
  });
});
