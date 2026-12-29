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
import { dedent } from "./bagrut-course/dsl.mjs";

// BGB-D1: a book written against its course's own classes (9899271: Node<T>, Stack<T>, Queue<T>, BinNode<T> of مبنى المعطيات) is
// compiled WITH them, exactly as the book's C# editor runs it (api/src/lib/course-library.js: the classes after the program, a class
// the program declares itself left out).
const { withCourseLibrary } = createRequire(import.meta.url)("../api/src/lib/course-library.js");

const GLOBAL_USINGS = ["System", "System.Collections.Generic", "System.IO", "System.Linq", "System.Net.Http", "System.Threading", "System.Threading.Tasks"]
  .map(n => "global using global::" + n + ";").join("\n") + "\n";
const DECLARES_CLASS = /\bclass\s+[A-Za-z_]/;

export const tools = dotnet;
/** The compiler and the reference assemblies of the local SDK. */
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

/** CS4 — the rows of a table of cases, run on the worked program: its `Main` is set aside, and a new one runs each row on a fresh setup and
 *  captures what it prints (a row is an expression; `prints`: a call that prints; `run`: statements; `stdin`: the whole program on this input). → the outputs, or an error. */
export function runCases(program, cases, tools, courseId = "") {
  const out = [], main = /static void Main\(\)/;
  if (!main.test(program)) return { ok: false, error: "no Main to set aside" };
  const rows = cases.rows.map(([call, , , o = {}]) => ({ call, ...o }));
  const inner = rows.map((r, i) => (r.stdin !== undefined ? null : `{ Console.Write("\\u0001${i}\\u0002"); ${cases.setup ?? ""} ${r.run ?? (r.prints ? r.call + ";" : `Show__(${r.call});`)} }`)).filter(Boolean).join("\n");
  const body = inner && program.replace(main, `static void Show__(object x) { Console.Write(x); }\nstatic void Main() { ${inner} }\nstatic void OldMain__()`);
  let printed = {};
  if (body) {
    const r = runProgram(body, "", tools, courseId);
    if (!r.ok) return r;
    printed = Object.fromEntries(r.stdout.split("\u0001").slice(1).map(x => x.split("\u0002")));
  }
  for (const [i, r] of rows.entries()) {
    if (r.stdin === undefined) { out.push(printed[i] ?? ""); continue; }
    const x = runProgram(program, r.stdin, tools, courseId);
    if (!x.ok) return x;
    out.push(x.stdout);
  }
  return { ok: true, out };
}

if (process.argv[1] && process.argv[1].endsWith("prove-bagrut-csharp.mjs")) {
  // CS4: optional `m01` (one exam) and `k/n` (one part of n, so several processes share the work)
  const [id = "899371b", ...rest] = process.argv.slice(2);
  const only = rest.find(a => /^m\d\d$/.test(a)), part = rest.find(a => /^\d+\/\d+$/.test(a))?.split("/").map(Number) ?? [0, 1];
  const { UNITS } = await loadCourse(id);
  const tools = dotnet();
  let ok = 0, bad = 0, random = 0, cases = 0, at = 0;
  const fail = (where, why) => { bad++; console.log("FAIL  " + where + " — " + why); };
  const compare = (where, r, expect) => {
    if (!r.ok) return fail(where, r.error);
    if (expect === null) { random++; ok++; return; }
    if (norm(r.stdout) === norm(expect)) ok++;
    else fail(where, "\n  expected: " + JSON.stringify(norm(expect)) + "\n  printed:  " + JSON.stringify(norm(r.stdout)));
  };
  for (const u of UNITS) for (const l of u.lessons) for (const p of l.pages) for (const block of p.blocks) {
    if (only && Number(only.slice(1)) !== u.n) continue;
    const b = block._program ?? block._worked ?? block, where = u.title + " · " + p.title;   // DS4: `_program` — a program shown in a «الحل» window keeps its authored block here
    if (block._proof) { if (at++ % part[1] === part[0]) compare(where, runProgram(block._proof.code, block._proof.stdin, tools, id), block._proof.expect); continue; }
    if (b.type !== "code" || b.origin !== "teacher-enrichment" || !("_expect" in b)) continue;
    if (at++ % part[1] !== part[0]) continue;
    compare(where, runProgram(b.code, b._stdin, tools, id), b._expect);
    if (block._alt) compare(where + " (حل آخر)", runProgram(dedent(block._alt.code), block._alt.stdin ?? b._stdin, tools, id), block._alt.expect ?? b._expect);
    if (block._cases) {
      const r = runCases(b.code, block._cases, tools, id);
      if (!r.ok) { fail(where + " (الحالات)", r.error); continue; }
      block._cases.rows.forEach(([call, gives], i) => { cases++; if (norm(r.out[i]) !== norm(gives)) fail(where + " · " + call, "\n  expected: " + JSON.stringify(gives) + "\n  printed:  " + JSON.stringify(norm(r.out[i]))); });
    }
  }
  console.log(`${id}: ${ok} programs proven (${random} with random output, run only), ${cases} cases run, ${bad} failed`);
  if (bad) process.exit(1);
}
