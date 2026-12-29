#!/usr/bin/env node
// DS-A2 (docs/enterprise-data-structures-course.md) — the REAL-COMPILER proof of the course «مبنى المعطيات».
//
//   node scripts/ds-course/prove-dotnet.mjs          compile and run every program of the course with the .NET SDK → proofs.json
//
// Every traced program (TRACE) and every program an exercise is proven with (`proved`) is compiled together with the course's
// library (unit4/Unit4.cs — the book's classes) by the real C# compiler and run; its standard output is recorded in
// scripts/ds-course/proofs.json under the program's id (a hash of its shown code, hidden helpers, hidden driver and input).
// ds-course.proof.test.ts then requires, for every program of the course, that the course interpreter (cs-lite.mjs) printed
// exactly what C# printed — so no trace and no answer key rests on the interpreter alone. The test needs no .NET: it reads the
// recorded file; a program that changed has a new id, has no record, and fails the test until this script is run again.
// Needs `dotnet` (SDK 8) on the PATH. No network: the project references nothing outside the SDK.
//
// CS-B2 (docs/enterprise-csharp-simulator-to-editor-csb.md §9) — the EDITOR form of every traced program is proven too: the text
// «افتح في محرر C#» opens (dsl.mjs editorSource: the shown code, the hidden helpers, the driver as Main), wrapped as the on-device lab
// wraps a program (`inLab`), compiled with the worker's global usings (runner/workers/csharp/GlobalUsings.cs, which the lab uses
// verbatim) and the book's classes, and run from its Main with the trace's input. Recorded under `editor` by program id, bound to
// the text by its sha256; the proof test requires the same output as the trace.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCourse } from "../build-ds-course.mjs";
import { editorSource, DECLARES_CLASS, provesOf, tracedOf } from "./dsl.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const PROOFS_FILE = join(HERE, "proofs.json");

/** Every distinct program of the course (by id). */
export function coursePrograms(units) {
  const { raw } = buildCourse(units);
  const byId = new Map();
  for (const r of raw) for (const { prog } of [...tracedOf(r.block), ...provesOf(r.block)]) byId.set(prog.id, prog);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Every distinct TRACED program of the course (a trace activity's, a solution window's): the ones «افتح في محرر C#» opens. */
export function tracedPrograms(units) {
  const { raw } = buildCourse(units);
  const byId = new Map();
  for (const r of raw) for (const { prog } of tracedOf(r.block)) byId.set(prog.id, prog);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}
/** Every distinct program «افتح في محرر C#» opens: the traced ones, and (CS-B3) the starter program of every «مختبر المبنى». */
export function editorPrograms(units) {
  const { raw } = buildCourse(units);
  const byId = new Map();
  for (const r of raw) for (const prog of [...tracedOf(r.block).map(t => t.prog), r.block._starter]) if (prog) byId.set(prog.id, prog);
  return [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}
/** A program as the on-device lab compiles it (tools/csharp-lab/Lab.cs Wrap; pinned by scripts/csharp-simulator-to-editor-csb1.test.mjs). */
export const inLab = source => (DECLARES_CLASS.test(source) ? source : "public class Program { " + source + "\n}\n");
/** What an editor proof is bound to: the exact text the editor opens. */
export const editorSha = source => createHash("sha256").update(source).digest("hex");

const indent = text => text.split("\n").map(l => (l ? "        " + l : l)).join("\n");
/** One program as a C# file: its code inside a static class of its own namespace, so programs never see each other. */
function fileOf(p) {
  return `using System;
namespace P_${p.id}
{
    public static class Prog
    {
${indent(p.code)}
${p.lib ? indent(p.lib) : ""}
${p.driver ? "        public static void __Run()\n        {\n" + indent(p.driver) + "\n        }" : ""}
    }
}
`;
}
const RUNNER = `using System;
using System.IO;
using System.Reflection;
public static class Runner
{
    static MethodInfo Find(Type t, string name)
    {
        const BindingFlags all = BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic;
        MethodInfo m = t.GetMethod(name, all);
        if (m != null) return m;
        foreach (Type n in t.GetNestedTypes(BindingFlags.Public | BindingFlags.NonPublic)) { m = Find(n, name); if (m != null) return m; }
        return null;
    }
    public static int Main(string[] args)
    {
        System.Globalization.CultureInfo.DefaultThreadCurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
        System.Threading.Thread.CurrentThread.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
        string dir = args[0];
        TextWriter realOut = Console.Out;
        using (StreamWriter results = new StreamWriter(Path.Combine(dir, "results.txt")))
        {
            foreach (string id in File.ReadAllLines(Path.Combine(dir, "ids.txt")))
            {
                if (id.Length == 0) continue;
                Type t = typeof(Runner).Assembly.GetType("P_" + id + ".Prog");
                MethodInfo m = Find(t, "__Run") ?? Find(t, "Main");
                StringWriter captured = new StringWriter();
                captured.NewLine = "\\n";
                Console.SetOut(captured);
                Console.SetIn(new StringReader(File.ReadAllText(Path.Combine(dir, id + ".in"))));
                string status = "ok";
                try { m.Invoke(null, m.GetParameters().Length == 0 ? null : new object[] { null }); }
                catch (TargetInvocationException e) { status = e.InnerException.GetType().Name; }
                Console.SetOut(realOut);
                results.WriteLine(id + "\\t" + status + "\\t" + Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(captured.ToString())));
            }
        }
        return 0;
    }
}
`;
const CSPROJ = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>disable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <StartupObject>Runner</StartupObject>
    <TreatWarningsAsErrors>false</TreatWarningsAsErrors>
    <NoWarn>CS0162;CS0168;CS0219;CS0414;CS0649;CS8981;CS0164</NoWarn>
    <InvariantGlobalization>true</InvariantGlobalization>
    <AssemblyName>dsproof</AssemblyName>
  </PropertyGroup>
</Project>
`;

const EDITOR_RUNNER = `using System;
using System.IO;
using System.Reflection;
public static class EditorRunner
{
    static MethodInfo MainOf(string ns)
    {
        const BindingFlags all = BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly;
        foreach (Type t in typeof(EditorRunner).Assembly.GetTypes())
        {
            if (t.Namespace != ns) continue;
            MethodInfo m = t.GetMethod("Main", all);
            if (m != null) return m;
        }
        return null;
    }
    public static int Main(string[] args)
    {
        System.Globalization.CultureInfo.DefaultThreadCurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
        System.Threading.Thread.CurrentThread.CurrentCulture = System.Globalization.CultureInfo.InvariantCulture;
        string dir = args[0];
        TextWriter realOut = Console.Out;
        using (StreamWriter results = new StreamWriter(Path.Combine(dir, "results.txt")))
        {
            foreach (string id in File.ReadAllLines(Path.Combine(dir, "ids.txt")))
            {
                if (id.Length == 0) continue;
                MethodInfo m = MainOf("E_" + id);
                StringWriter captured = new StringWriter();
                captured.NewLine = "\\n";
                Console.SetOut(captured);
                Console.SetIn(new StringReader(File.ReadAllText(Path.Combine(dir, id + ".in"))));
                string status = "ok";
                if (m == null) status = "NoMain";
                else
                {
                    try { m.Invoke(null, m.GetParameters().Length == 0 ? null : new object[] { null }); }
                    catch (TargetInvocationException e) { status = e.InnerException.GetType().Name; }
                }
                Console.SetOut(realOut);
                results.WriteLine(id + "\\t" + status + "\\t" + Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes(captured.ToString())));
            }
        }
        return 0;
    }
}
`;
const EDITOR_CSPROJ = CSPROJ.replace("<StartupObject>Runner</StartupObject>", "<StartupObject>EditorRunner</StartupObject>").replace("<AssemblyName>dsproof</AssemblyName>", "<AssemblyName>dseditor</AssemblyName>");

/**
 * CS-B2 — compiles and runs the EDITOR form of the programs, as the lab would: id → { sha, out, error? }. Each program sits in a
 * namespace of its own (so programs never see each other); the book's classes are in the global namespace and the usings are the
 * worker's global ones, exactly as in the lab, so a name resolves as it does there. Throws when C# refuses one.
 */
export function runEditorForms(programs) {
  const dir = mkdtempSync(join(tmpdir(), "ds-editor-proof-"));
  try {
    mkdirSync(join(dir, "io"));
    writeFileSync(join(dir, "dseditor.csproj"), EDITOR_CSPROJ);
    writeFileSync(join(dir, "EditorRunner.cs"), EDITOR_RUNNER);
    copyFileSync(join(HERE, "unit4", "Unit4.cs"), join(dir, "Unit4.cs"));
    copyFileSync(join(HERE, "..", "..", "runner", "workers", "csharp", "GlobalUsings.cs"), join(dir, "GlobalUsings.cs"));
    const sources = new Map(programs.map(p => [p.id, editorSource(p)]));
    for (const p of programs) {
      writeFileSync(join(dir, "E_" + p.id + ".cs"), "namespace E_" + p.id + "\n{\n" + inLab(sources.get(p.id)) + "\n}\n");
      writeFileSync(join(dir, "io", p.id + ".in"), p.stdin ? p.stdin + "\n" : "");
    }
    writeFileSync(join(dir, "io", "ids.txt"), programs.map(p => p.id).join("\n") + "\n");
    const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" };
    try {
      execFileSync("dotnet", ["build", "-c", "Release", "-v", "q", "--nologo"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
    } catch (e) {
      const text = String(e.stdout ?? "") + String(e.stderr ?? "");
      const errors = [...new Set(text.split("\n").filter(l => /error/.test(l)))].slice(0, 40).map(l => {
        const prog = programs.find(p => p.id === /E_([0-9a-f]{16})\.cs/.exec(l)?.[1]);
        return l.replace(dir, "").replace(/ \[.*$/, "") + (prog ? "\n    ↳ in the editor program starting: " + prog.code.split("\n")[0] : "");
      });
      throw new Error("the C# compiler refused the editor form of the course's programs:\n" + errors.join("\n"));
    }
    execFileSync("dotnet", [join(dir, "bin", "Release", "net8.0", "dseditor.dll"), join(dir, "io")], { cwd: dir, env, stdio: ["ignore", "inherit", "inherit"], timeout: 120000 });
    const out = {};
    for (const line of readFileSync(join(dir, "io", "results.txt"), "utf8").split("\n")) {
      if (!line) continue;
      const [id, status, b64] = line.split("\t");
      out[id] = { sha: editorSha(sources.get(id)), out: Buffer.from(b64, "base64").toString("utf8"), ...(status === "ok" ? {} : { error: status }) };
    }
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Compiles and runs the programs with the .NET SDK: id → { out, error? }. Throws (with the compiler's messages) when C# refuses one. */
export function runWithDotnet(programs) {
  const dir = mkdtempSync(join(tmpdir(), "ds-proof-"));
  try {
    mkdirSync(join(dir, "io"));
    writeFileSync(join(dir, "dsproof.csproj"), CSPROJ);
    writeFileSync(join(dir, "Runner.cs"), RUNNER);
    copyFileSync(join(HERE, "unit4", "Unit4.cs"), join(dir, "Unit4.cs"));
    for (const p of programs) { writeFileSync(join(dir, "P_" + p.id + ".cs"), fileOf(p)); writeFileSync(join(dir, "io", p.id + ".in"), p.stdin ? p.stdin + "\n" : ""); }
    writeFileSync(join(dir, "io", "ids.txt"), programs.map(p => p.id).join("\n") + "\n");
    const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_NOLOGO: "1" };
    try {
      execFileSync("dotnet", ["build", "-c", "Release", "-v", "q", "--nologo"], { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
    } catch (e) {
      const text = String(e.stdout ?? "") + String(e.stderr ?? "");
      const errors = [...new Set(text.split("\n").filter(l => /error/.test(l)))].slice(0, 40).map(l => {
        const prog = programs.find(p => p.id === /P_([0-9a-f]{16})\.cs/.exec(l)?.[1]);
        return l.replace(dir, "").replace(/ \[.*$/, "") + (prog ? "\n    ↳ in the program starting: " + prog.code.split("\n")[0] : "");
      });
      throw new Error("the C# compiler refused the course's programs:\n" + errors.join("\n"));
    }
    execFileSync("dotnet", [join(dir, "bin", "Release", "net8.0", "dsproof.dll"), join(dir, "io")], { cwd: dir, env, stdio: ["ignore", "inherit", "inherit"], timeout: 120000 });
    const out = {};
    for (const line of readFileSync(join(dir, "io", "results.txt"), "utf8").split("\n")) {
      if (!line) continue;
      const [id, status, b64] = line.split("\t");
      out[id] = { out: Buffer.from(b64, "base64").toString("utf8"), ...(status === "ok" ? {} : { error: status }) };
    }
    return { version: execFileSync("dotnet", ["--version"], { env }).toString().trim(), programs: out };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    const r = runWithDotnet(coursePrograms());
    const editor = runEditorForms(editorPrograms());
    writeFileSync(PROOFS_FILE, JSON.stringify({ compiler: "dotnet " + r.version, programs: r.programs, editor }, null, 1) + "\n");
    console.log(Object.keys(r.programs).length + " programs compiled and run by dotnet " + r.version + " → scripts/ds-course/proofs.json");
    console.log(Object.keys(editor).length + " programs (traced, and the labs' starters) compiled and run in their editor form");
  } catch (e) { console.error(e.message); process.exit(1); }
}
