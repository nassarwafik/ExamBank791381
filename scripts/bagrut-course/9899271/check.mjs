#!/usr/bin/env node
// DS4 — the real-compiler proof of the layer around the exam questions (premium/*.mjs): every edge case, trace, alternative and original
// question is compiled and run with .NET and must print what the page says.
//   node scripts/bagrut-course/9899271/check.mjs 4          check exam number 4 (writes nothing)
//   node scripts/bagrut-course/9899271/check.mjs --write    check every exam and write premium-proofs.json (the test reads it; it needs no .NET)
// The whole worked programs are proven by scripts/prove-bagrut-csharp.mjs 9899271.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bare, execute, provesOf, tracedOf } from "../../ds-course/dsl.mjs";
import { runWithDotnet } from "../../ds-course/prove-dotnet.mjs";
import { UNITS } from "./index.mjs";

const flat = s => bare(s).replace(/\r/g, "").trim();
/** Every program of the layer: { where, prog, out }; `out` = what the page says it prints. */
export const layerPrograms = (units = UNITS) => units.flatMap(u => u.lessons.flatMap(l => l.pages.flatMap(p => p.blocks.filter(b => b.origin === "teacher-enrichment").flatMap(b => {
  const where = u.title + " / " + p.title + " / " + (b.title ?? b.question?.prompt?.slice(0, 50) ?? b.type);
  return [...tracedOf(b).map(t => ({ where: where + " (trace)", prog: t.prog, out: t.config.out ?? b._out })), ...provesOf(b).filter(x => x.type === "output").map(x => ({ where, prog: x.prog, out: x.out }))];
}))));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const n = Number(process.argv[2]), write = process.argv.includes("--write");
  const list = layerPrograms(write ? UNITS : UNITS.filter(u => u.n === n));
  // the site refuses a whole window or figure it cannot read (a label over its limit): say it here, while the text is being written
  if (!list.length) { console.log("no program in the layer yet"); process.exit(0); }
  const progs = [...new Map(list.map(x => [x.prog.id, x.prog])).values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const real = runWithDotnet(progs).programs;
  let bad = 0;
  for (const x of list) {
    const r = real[x.prog.id], says = flat(x.out), mine = flat(execute(x.prog, 5000).out);
    if (flat(r.out) !== says || mine !== says) { bad++; console.log("✗ " + x.where + "\n   page: " + JSON.stringify(says) + "\n   C#:   " + JSON.stringify(flat(r.out)) + (r.error ? " [" + r.error + "]" : "") + "\n   interpreter: " + JSON.stringify(mine)); }
  }
  console.log(list.length + " statements, " + progs.length + " programs: " + (bad ? bad + " wrong" : "all agree with real C#"));
  if (bad) process.exit(1);
  if (write) writeFileSync(new URL("./premium-proofs.json", import.meta.url), JSON.stringify(Object.fromEntries(progs.map(p => [p.id, real[p.id]])), null, 1) + "\n");
}
