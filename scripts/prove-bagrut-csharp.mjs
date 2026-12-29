#!/usr/bin/env node
// BGB-C1 (docs/enterprise-bagrut-exam-books.md §10) — PROOF of the worked programs of a C# Bagrut solutions book (899371b): every
// `SOLUTION` of every exam is compiled and run, and what it prints is compared with the `expect` written beside it. A program marked
// `random` (its output is random) is compiled and run only. Never run in the browser or by the API; a local evidence tool.
//
//   node scripts/prove-bagrut-csharp.mjs 899371b            needs the .NET 8 SDK (`dotnet`) on this computer
//   node scripts/prove-bagrut-csharp.mjs 9899271            (BGB-D1) the same, with the classes of مبنى المعطيات
//
// The program is compiled as the book's on-device C# lab compiles it (tools/csharp-lab/Lab.cs): the same global usings, and a program
// that declares no class is wrapped in `public class Program { … }`. Roslyn (csc) against the net8.0 reference assemblies, then run
// on the shared runtime with a time-out; no package restore, no network.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { loadCourse } from "./build-bagrut-course.mjs";

// BGB-D1: a book written against its course's own classes (9899271: Node<T>, Stack<T>, Queue<T>, BinNode<T> of مبنى المعطيات) is
// compiled WITH them, exactly as the book's C# editor runs it (api/src/lib/course-library.js: the classes after the program, a class
// the program declares itself left out).
const { withCourseLibrary } = createRequire(import.meta.url)("../api/src/lib/course-library.js");

const GLOBAL_USINGS = ["System", "System.Collections.Generic", "System.IO", "System.Linq", "System.Net.Http", "System.Threading", "System.Threading.Tasks"]
  .map(n => "global using global::" + n + ";").join("\n") + "\n";
const DECLARES_CLASS = /\bclass\s+[A-Za-z_]/;

function dotnet() {
  const sdks = execFileSync("dotnet", ["--list-sdks"], { encoding: "utf8" }).trim().split("\n").filter(l => l.startsWith("8."));
  if (!sdks.length) throw new Error("the .NET 8 SDK is needed (dotnet --list-sdks lists no 8.x)");
  const m = sdks.at(-1).match(/^(\S+) \[(.+)\]$/);
  const sdk = join(m[2], m[1]);
  const root = join(m[2], "..");
  const packs = join(root, "packs/Microsoft.NETCore.App.Ref");
  const ver = readdirSync(packs).filter(v => v.startsWith("8.")).sort().at(-1);
  const refDir = join(packs, ver, "ref/net8.0");
  return { csc: join(sdk, "Roslyn/bincore/csc.dll"), refs: readdirSync(refDir).filter(f => f.endsWith(".dll")).map(f => "-r:" + join(refDir, f)) };
}

/** Compiles and runs one program; → { ok, stdout, error }. */
export function runProgram(code, stdin, tools, courseId = "") {
  const dir = mkdtempSync(join(tmpdir(), "bgb-cs-"));
  try {
    const program = DECLARES_CLASS.test(code) ? code : "public class Program {\n" + code + "\n}\n";
    writeFileSync(join(dir, "Program.cs"), courseId ? withCourseLibrary(courseId, program, code) : program);
    writeFileSync(join(dir, "GlobalUsings.cs"), GLOBAL_USINGS);
    const c = spawnSync("dotnet", [tools.csc, "-nologo", "-langversion:latest", "-out:" + join(dir, "p.dll"), ...tools.refs, join(dir, "Program.cs"), join(dir, "GlobalUsings.cs")], { encoding: "utf8" });
    if (c.status !== 0) return { ok: false, error: "compile: " + (c.stdout + c.stderr).split("\n").filter(l => /error/.test(l)).join(" | ") };
    writeFileSync(join(dir, "p.runtimeconfig.json"), JSON.stringify({ runtimeOptions: { tfm: "net8.0", framework: { name: "Microsoft.NETCore.App", version: "8.0.0" } } }));
    const r = spawnSync("dotnet", [join(dir, "p.dll")], { input: stdin ?? "", encoding: "utf8", timeout: 20000 });
    if (r.status !== 0) return { ok: false, error: "run: exit " + r.status + " " + (r.stderr || "").slice(0, 300) };
    return { ok: true, stdout: r.stdout };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const norm = s => s.replace(/\r/g, "").split("\n").map(l => l.trimEnd()).join("\n").trimEnd();

if (process.argv[1] && process.argv[1].endsWith("prove-bagrut-csharp.mjs")) {
  const id = process.argv[2] || "899371b";
  const { UNITS } = await loadCourse(id);
  const tools = dotnet();
  let ok = 0, bad = 0, random = 0;
  for (const u of UNITS) for (const l of u.lessons) for (const p of l.pages) for (const x of p.blocks) {
    const b = x._program ?? x;   // DS4: a program shown in a «الحل» window keeps its authored block here
    if (b.type !== "code" || b.origin !== "teacher-enrichment" || !("_expect" in b)) continue;
    const r = runProgram(b.code, b._stdin, tools, id);
    const where = u.title + " · " + p.title;
    if (!r.ok) { bad++; console.log("FAIL  " + where + " — " + r.error); continue; }
    if (b._expect === null) { random++; ok++; console.log("ok*   " + where + " (random output, compiled and ran)"); continue; }
    if (norm(r.stdout) === norm(b._expect)) { ok++; console.log("ok    " + where); }
    else { bad++; console.log("FAIL  " + where + "\n  expected: " + JSON.stringify(norm(b._expect)) + "\n  printed:  " + JSON.stringify(norm(r.stdout))); }
  }
  console.log(`${id}: ${ok} programs proven (${random} with random output, run only), ${bad} failed`);
  if (bad) process.exit(1);
}
