// DS2 — prints the inventory of the course 899271d as inventory.json records it:  node scripts/ds-course/inventory.mjs [--write]
// (written by hand-run only, with the content change it belongs to; every simulator test reads the file).
import { readFileSync, writeFileSync } from "node:fs";
import { buildCourse } from "../build-ds-course.mjs";
import { editorSource, tracedOf } from "./dsl.mjs";
import { programShape } from "../../src/studentTools/csharpEditorHandoff.ts";

const FILE = new URL("./inventory.json", import.meta.url);
const blocks = buildCourse().raw.map(r => r.block);
const of = (key, value) => blocks.filter(b => b[key] === value);
const traces = of("simulationType", "ds-trace");
const traced = blocks.flatMap(b => tracedOf(b).map(t => t.prog));
const codeShapes = { statements: 0, members: 0, class: 0 };
for (const b of blocks) if (b.type === "code" && b.language === "csharp") codeShapes[programShape(b.code)]++;
const sources = traced.map(p => ({ p, s: editorSource(p) }));
const now = {
  csharp: Object.values(codeShapes).reduce((a, b) => a + b, 0), codeShapes,
  traces: traces.length, cases: traces.reduce((n, b) => n + (b._cases?.length ?? 0), 0), tracedSolutions: of("guidedType", "ds-solution").filter(b => b._prog).length, labs: of("simulationType", "ds-lab").length,
  figures: of("interactionType", "ds-figure").length, growths: of("simulationType", "ds-growth").length,
  tracedPrograms: new Set(traced.map(p => p.id)).size, asShown: sources.filter(x => x.s === x.p.code).length, inProgram: sources.filter(x => x.s !== x.p.code && x.s.startsWith("public class Program\n{\n")).length,
  ownMain: traces.filter(b => /static\s+void\s+Main\s*\(/.test(b.config.code)).length,
};
const { _ } = JSON.parse(readFileSync(FILE, "utf8"));
const text = JSON.stringify({ _, ...now }, null, 1) + "\n";
if (process.argv.includes("--write")) writeFileSync(FILE, text);
console.log(text);
