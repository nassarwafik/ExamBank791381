#!/usr/bin/env node
// DR1 — write a deterministic SYNTHETIC platform snapshot (scripts/lib/restore-verify/fixture.mjs) into a new, empty directory: the
// data the restore drill uploads to the isolated drill account and the verifier compares (docs/operations-restore-drill.md). Synthetic
// names and codes only; the same seed always gives the same bytes.
//
//   node scripts/restore-verify-fixture.mjs --out <new-dir> [--seed 1] [--teachers 2] [--classes 1] [--students 6] [--environment synthetic|drill]
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateSnapshot, writeSnapshot } from "./lib/restore-verify/fixture.mjs";

const INT = (name, v, min, max) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new Error(name + " must be an integer from " + min + " to " + max); return n; };

export function parseArgs(argv) {
  const o = { seed: 1, teachers: 2, classesPerTeacher: 1, studentsPerClass: 6, environment: "synthetic" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = argv[i + 1];
    if (v === undefined) throw new Error("missing value for " + a);
    i++;
    if (a === "--out") o.out = v;
    else if (a === "--seed") o.seed = INT("--seed", v, 1, 2 ** 31 - 1);
    else if (a === "--teachers") o.teachers = INT("--teachers", v, 1, 200);
    else if (a === "--classes") o.classesPerTeacher = INT("--classes", v, 1, 50);
    else if (a === "--students") o.studentsPerClass = INT("--students", v, 1, 200);
    else if (a === "--environment") { if (v !== "synthetic" && v !== "drill") throw new Error("--environment must be synthetic or drill"); o.environment = v; }
    else throw new Error("unknown argument " + a);
  }
  if (!o.out) throw new Error("--out is required");
  return o;
}

export async function main(argv, { stdout = s => process.stdout.write(s), stderr = s => process.stderr.write(s) } = {}) {
  try {
    const o = parseArgs(argv);
    const snap = generateSnapshot(o);
    await writeSnapshot(o.out, snap);
    stdout("كُتبت لقطة اصطناعية: " + snap.files.size + " مستندًا، البذرة " + o.seed + "، في:\n" + path.resolve(o.out) + "\n");
    return 0;
  } catch (e) {
    stderr("تعذّرت كتابة اللقطة: " + (e && e.message ? e.message : String(e)) + "\n");
    return 3;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; });
}
