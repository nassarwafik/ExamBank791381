#!/usr/bin/env node
// AUTO-I1 (docs/enterprise-automata-image-i1.md §8) — how well does «آلة من صورة» read? A measurement the OWNER runs, on the owner's
// own machine, with the owner's own provider key in the environment (OPENAI_API_KEY, as the API reads it). It is NOT part of any
// test, build or CI job, and an agent never runs it: every picture is a PAID call to an outside service.
//
//   node scripts/measure-automaton-image.mjs <folder> --paid
//
// <folder>: pictures of machines whose machine is known (AUTO-I2: a finite automaton, a push-down automaton or a Turing machine) —
//   • machine.png saved by the lab («احفظ صورة PNG»): it carries its machine; the copy that is read has that text removed;
//   • a photo or a scan (x.png / x.jpg) with the lab's file of the same machine beside it (x.json, «احفظ ملف JSON»).
// Each picture goes through the very code the route uses (the same instructions, the same schema, the same rebuilding and the same
// strict reader: api/src/lib/automaton-image.js), and what was read is compared with the machine drawn. Nothing is stored or sent
// anywhere else; the report is printed, and written to <folder>/automaton-image-measure.json when --write is given.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { compareMachines, compareMarks, comparePlaces, expectedLayoutOf, expectedOf, splitCarried, summarize, summarizeReading } from "./automaton-image-measure-lib.mjs";

const args = process.argv.slice(2);
const folder = args.find(a => !a.startsWith("--"));
if (!folder || !args.includes("--paid")) {
  console.error("usage: node scripts/measure-automaton-image.mjs <folder> --paid [--write]\n  --paid: you confirm that every picture in the folder is a paid call to the AI provider.");
  process.exit(2);
}
if (!process.env.OPENAI_API_KEY) { console.error("OPENAI_API_KEY is not set in this shell. The measurement asks the provider with the owner's own key."); process.exit(2); }

const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "api", "package.json"));
const reading = require("./src/lib/automaton-image");
const { callVisionJson } = require("./src/lib/import-ai-client");

const files = fs.readdirSync(folder).filter(f => /\.(png|jpe?g)$/i.test(f)).sort();
const rows = [];
for (const name of files) {
  const bytes = fs.readFileSync(path.join(folder, name));
  const carried = /\.png$/i.test(name) ? splitCarried(bytes) : null;
  const beside = path.join(folder, name.replace(/\.[^.]+$/, ".json"));
  const known = carried?.text || (fs.existsSync(beside) ? fs.readFileSync(beside, "utf8") : "");
  const expected = expectedOf(known);
  const picture = carried ? carried.picture : bytes;
  const contentType = reading.imageTypeOf(picture);
  if (!expected || !contentType || picture.length > reading.IMAGE_MAX_BYTES) { console.log("- " + name + ": skipped (" + (!expected ? "no machine known for it" : !contentType ? "not a PNG or JPEG" : "over the size limit") + ")"); continue; }
  let got = null, said = "", layout = null, review = null;
  try {
    const { result } = await callVisionJson({ instructions: reading.READING_INSTRUCTIONS, prompt: reading.READING_PROMPT, schema: reading.READING_SCHEMA, schemaName: reading.READING_SCHEMA_NAME, imageBuffer: picture, contentType, timeoutMs: 30000 });
    const made = reading.machineFromReading(result);
    if (made.ok) { got = made.automaton; layout = made.layout ?? null; review = made.review ?? null; } else said = made.code;
  } catch (e) { said = "provider: " + (e && e.name ? e.name : "error"); }
  // AUTO-I2: the places against the places the lab file keeps (when it keeps any), and the marks against what was read wrongly
  const row = { name, expectedKind: expected.kind, ...compareMachines(expected, got), places: comparePlaces(expectedLayoutOf(known), layout), marks: compareMarks(expected, got, review), said };
  rows.push(row);
  console.log((row.exact ? "✓ " : "✗ ") + name + ": states " + row.states.right + "/" + row.states.expected + (row.states.extra ? " (+" + row.states.extra + " not drawn)" : "")
    + ", arrows " + row.arrows.right + "/" + row.arrows.expected + (row.arrows.extra ? " (+" + row.arrows.extra + " not drawn)" : "")
    + ", start " + (row.start ? "right" : "WRONG") + ", accepting " + row.accepting.right + "/" + row.accepting.expected
    + (row.places ? ", places " + row.places.agree + "/" + row.places.pairs + " pairs" : "")
    + ", marks on wrong " + (row.marks.states.wrongMarked + row.marks.arrows.wrongMarked) + "/" + (row.marks.states.wrong + row.marks.arrows.wrong)
    + (said ? " — " + said : ""));
}
const total = { ...summarize(rows), ...summarizeReading(rows) };
console.log("\n" + JSON.stringify(total, null, 2));
if (args.includes("--write")) fs.writeFileSync(path.join(folder, "automaton-image-measure.json"), JSON.stringify({ at: new Date().toISOString(), total, rows }, null, 2));
