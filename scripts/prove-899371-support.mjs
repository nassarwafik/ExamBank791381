#!/usr/bin/env node
// CS1 + CS3 (docs/enterprise-cs1-cs3-899371-support.md) — PROOF of every program of the support pages of 899371 (scripts/899371-support/mNN.mjs): each one is
// compiled and run, and what it prints, the compiler error or the exception it gives is compared with what the page says.
//   node scripts/prove-899371-support.mjs [m05 …]        needs the .NET 8 SDK; writes scripts/899371-support/proofs.json (bound to each program's sha256)
// The committed proofs are judged again by scripts/899371-support/support.cs1.test.ts, which needs no .NET.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = join(dirname(fileURLToPath(import.meta.url)), "899371-support");
export const PROOFS = join(HERE, "proofs.json");
const dedent = s => { const l = s.replace(/\r/g, "").split("\n"); while (l.length && !l[0].trim()) l.shift(); while (l.length && !l.at(-1).trim()) l.pop(); const n = Math.min(...l.filter(x => x.trim()).map(x => x.match(/^ */)[0].length), 99); return l.map(x => x.slice(n)).join("\n"); };
export const norm = s => s.replace(/\r/g, "").split("\n").map(l => l.trimEnd()).join("\n").trimEnd();
const oneLine = s => norm(s).split("\n").join(" | ").replace(/\s+/g, " ").trim(), bare = s => s.replace(/`/g, "").replace(/\s+/g, " ").trim();
export const sha = (program, stdin) => createHash("sha256").update(program + "\u0000" + (stdin ?? "")).digest("hex").slice(0, 32);

/** The program that is run for a piece of code: as printed when it has its `Main`; its methods or classes with `main` as the body of one; else statements in a Main. */
export function programOf(code, { before = "", main } = {}) {
  const c = (before ? dedent(before) + "\n" : "") + dedent(code), hasMain = /\bstatic\s+\w+\s+Main\s*\(/.test(c), hasClass = /(^|\n)\s*(public\s+)?class\s+\w+/.test(c);
  if (main !== undefined) { const m = "static void Main()\n{\n" + dedent(main) + "\n}"; return hasClass ? c + "\nclass Program\n{\n" + m + "\n}\n" : "class Program\n{\n" + c + "\n" + m + "\n}\n"; }
  if (hasClass) return c + "\n";
  return hasMain ? "class Program\n{\n" + c + "\n}\n" : "class Program\n{\nstatic void Main()\n{\n" + c + "\n}\n}\n";
}
const rowsOut = rows => rows.map(r => r.map(c => (typeof c === "string" ? c : c.key)).join(" ")).join("\n");
/** Every claim of one chapter that a run proves: { key, program, stdin, want: { out } | { error } | { throws } | { compiles: true } }. */
export function claimsOf(mNN, s) {
  const out = [], add = (key, code, o, want) => out.push({ key: mNN + "/" + key, program: programOf(code, o), stdin: o.stdin ?? "", want });
  const item = (key, it) => {
    if (it.prove === "code") add(key, it.code, it, { line: it.options ? bare(it.options[it.right]) : bare(String(it.answer)), ...(it.options ? { others: it.options.filter((_, i) => i !== it.right).map(bare) } : {}) });
    if (it.error || it.throws) add(key + "/bad", it.code, it, it.error ? { error: it.error } : { throws: it.throws });
    if (it.lines) add(key, it.lines.join("\n"), it, { out: it.expect });
    if (it.type === "trace") add(key, it.proof, {}, { out: rowsOut(it.rows) });
    else if (it.proof) add(key + "/proof", it.proof.code, it.proof, { out: it.proof.expect });
    if (it.solution) add(key + "/solution", it.solution.code, it.solution, { out: it.solution.expect, ...(typeof it.answer === "string" ? { holds: bare(it.answer) } : {}) });
    if (!["tf", "match", "choose"].includes(it.type) && !out.some(c => c.key.startsWith(mNN + "/" + key))) throw new Error(mNN + "/" + key + ": «" + it.type + "» needs a proof");
  };
  s.start.ready.forEach((it, i) => item("ready" + (i + 1), it));
  s.examples.forEach((e, i) => { add("e" + (i + 1), e.code, e, { out: e.out }); if (e.trace) add("e" + (i + 1) + "/trace", e.trace.proof, { stdin: e.stdin }, { out: rowsOut(e.trace.rows) }); });
  s.mistakes.forEach((m, i) => {
    const o = { before: m.before, main: m.main, stdin: m.stdin };
    if (!m.error && !m.throws && m.prints === undefined) throw new Error(mNN + "/k" + (i + 1) + ": a mistake says its `error`, `throws` or `prints`");
    add("k" + (i + 1) + "/wrong", m.wrong, o, m.error ? { error: m.error } : m.throws ? { throws: m.throws } : { out: m.prints });
    add("k" + (i + 1) + "/right", m.right, o, m.rightPrints === undefined ? { compiles: true } : { out: m.rightPrints });
  });
  let n = 0;
  for (const level of s.levels) for (const it of level) item("x" + ++n, it);
  return out;
}
/** A claim against its recorded run → the problem, or null. */
export function judge(c, p) {
  if (!p) return "no proof";
  if (p.sha !== sha(c.program, c.stdin)) return "the proof is for another program or input";
  if (c.want.error) return p.error === c.want.error ? null : "compiler: " + (p.error ?? "no error");
  if (p.error) return "does not compile: " + p.error + " " + (p.detail ?? "");
  if (c.want.throws) return p.throws === c.want.throws ? null : "ran with " + (p.throws ?? "no exception");
  if (p.throws) return "stopped with " + p.throws;
  if (c.want.compiles) return null;
  if (c.want.line !== undefined) { const got = oneLine(p.out); return got !== c.want.line && bare(p.out) !== c.want.line ? "printed «" + got + "», the answer is «" + c.want.line + "»" : c.want.others?.includes(got) ? "another option is right too" : null; }
  if (norm(p.out) !== norm(c.want.out)) return "printed " + JSON.stringify(norm(p.out)) + ", expected " + JSON.stringify(norm(c.want.out));
  if (c.want.holds !== undefined && !bare(c.want.out).includes(c.want.holds)) return "the answer «" + c.want.holds + "» is not in what the solution prints";
  return null;
}

const USINGS = "global using global::System;\nglobal using global::System.Collections.Generic;\nglobal using global::System.IO;\nglobal using global::System.Linq;\n";
export function sdk() {
  const line = execFileSync("dotnet", ["--list-sdks"], { encoding: "utf8" }).trim().split("\n").filter(l => l.startsWith("8.")).at(-1);
  if (!line) throw new Error("the .NET 8 SDK is needed");
  const m = line.match(/^(\S+) \[(.+)\]$/), packs = join(m[2], "../packs/Microsoft.NETCore.App.Ref"), ver = readdirSync(packs).filter(v => v.startsWith("8.")).sort().at(-1), dir = join(packs, ver, "ref/net8.0");
  return { version: m[1], csc: join(m[2], m[1], "Roslyn/bincore/csc.dll"), refs: readdirSync(dir).filter(f => f.endsWith(".dll")).map(f => "-r:" + join(dir, f)) };
}
const exec = (args, input = "") => new Promise(done => {
  const c = spawn("dotnet", args, { env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: "1" } }); let out = "", err = "";
  const t = setTimeout(() => c.kill("SIGKILL"), 20000);
  c.stdout.on("data", d => { if (out.length < 1e5) out += d; }); c.stderr.on("data", d => { err += d; });
  // an unhandled exception ends .NET with SIGABRT, the time-out with SIGKILL
  c.on("close", (code, signal) => { clearTimeout(t); done({ code: signal === "SIGABRT" ? 134 : code, out, err }); }); c.stdin.on("error", () => {}); c.stdin.end(input);
});
export async function run(c, tools) {
  const dir = mkdtempSync(join(tmpdir(), "cs1-"));
  try {
    writeFileSync(join(dir, "p.cs"), c.program); writeFileSync(join(dir, "u.cs"), USINGS);
    writeFileSync(join(dir, "p.runtimeconfig.json"), JSON.stringify({ runtimeOptions: { tfm: "net8.0", framework: { name: "Microsoft.NETCore.App", version: "8.0.0" } } }));
    const b = await exec([tools.csc, "-nologo", "-langversion:latest", "-out:" + join(dir, "p.dll"), ...tools.refs, join(dir, "p.cs"), join(dir, "u.cs")]);
    const base = { sha: sha(c.program, c.stdin) };
    if (b.code !== 0) { const e = /error (CS\d+): (.*)/.exec(b.out); return { ...base, error: e?.[1] ?? "?", detail: e?.[2] }; }
    const r = await exec([join(dir, "p.dll")], c.stdin);
    if (r.code !== 0) return { ...base, out: r.out, throws: r.code === null ? "timeout" : /Unhandled exception\. (?:System\.)?([\w.]+)/.exec(r.err)?.[1] ?? "exit " + r.code };
    return { ...base, out: r.out };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
export const readProofs = () => (existsSync(PROOFS) ? JSON.parse(readFileSync(PROOFS, "utf8")) : {});

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const dry = process.argv.includes("--dry"), only = process.argv.slice(2).filter(a => /^m\d\d$/.test(a));   // --dry: judge, write nothing
  const names = readdirSync(HERE).filter(f => /^m\d\d\.mjs$/.test(f)).map(f => f.slice(0, 3)).filter(m => !only.length || only.includes(m)).sort();
  const old = readProofs(), claims = [];
  for (const m of names) claims.push(...claimsOf(m, (await import(pathToFileURL(join(HERE, m + ".mjs")).href)).default));
  const tools = sdk(), got = {};
  let next = 0, bad = 0;
  // a failed proof is always run again
  await Promise.all(Array.from({ length: Math.max(2, Math.min(4, cpus().length - 1)) }, async () => { while (next < claims.length) { const c = claims[next++]; got[c.key] = judge(c, old[c.key]) === null ? old[c.key] : await run(c, tools); } }));
  for (const c of claims) { const why = judge(c, got[c.key]); if (why) { bad++; console.log("FAIL " + c.key + ": " + why); } }
  if (!dry) { const keep = Object.fromEntries(Object.entries(old).filter(([k]) => !names.includes(k.slice(0, 3)))); const all = { ...keep, ...got }; writeFileSync(PROOFS, JSON.stringify(Object.fromEntries(Object.keys(all).sort().map(k => { const { detail: _d, ...p } = all[k]; return [k, p]; })), null, 1) + "\n"); }
  console.log(`${claims.length} programs, ${bad} failed`);
  if (bad) process.exit(1);
}
