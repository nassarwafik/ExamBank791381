#!/usr/bin/env node
// DR1 — compare a RESTORED copy of the platform's storage with the ORIGINAL, document by document (docs/enterprise-dr1-restore-verifier.md,
// drill procedure docs/operations-restore-drill.md). Both inputs are LOCAL snapshot directories (a manifest + one folder per container);
// the verifier never reads the network, never writes to its inputs and refuses anything that looks like production.
//
//   node scripts/restore-verify.mjs --original <dir> --restored <dir> [--ignore-regenerable] [--ignore <prefix>]... [--out <report.json>] [--json]
//
// stdout: the Arabic summary (or, with --json, the machine-readable report). --out writes the report to a NEW file outside both inputs.
// Exit: 0 no loss · 1 loss or difference · 2 refused by a safety rule · 3 usage or read error.
import { lstat, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyRestore, resolveInputs, arabicSummary, exitCodeFor, EXIT, Refusal } from "./lib/restore-verify/verify.mjs";

const USAGE = "الاستعمال: node scripts/restore-verify.mjs --original <مجلد> --restored <مجلد> [--ignore-regenerable] [--ignore <مسار>]... [--out <تقرير.json>] [--json]";

export function parseArgs(argv) {
  const opts = { ignore: [], ignoreRegenerable: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => { const v = argv[++i]; if (v === undefined || v.startsWith("--")) throw new Error("missing value for " + a); return v; };
    if (a === "--original") opts.original = next();
    else if (a === "--restored") opts.restored = next();
    else if (a === "--ignore") opts.ignore.push(next());
    else if (a === "--ignore-regenerable") opts.ignoreRegenerable = true;
    else if (a === "--out") opts.out = next();
    else if (a === "--json") opts.json = true;
    else throw new Error("unknown argument " + a);
  }
  if (!opts.original || !opts.restored) throw new Error("--original and --restored are required");
  return opts;
}

const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };

/** The report's destination must be a NEW file outside both inputs (the verifier never writes into what it compares). inputs: real paths. */
async function checkOut(out, inputs) {
  const abs = path.resolve(out);
  let parent;
  try { parent = await realpath(path.dirname(abs)); } catch { throw new Refusal("OUT_DIR_NOT_FOUND", path.dirname(abs)); }
  const target = path.join(parent, path.basename(abs));
  for (const input of inputs) if (inside(target, input)) throw new Refusal("OUT_INSIDE_INPUT", "the report must be written outside both snapshots");
  const exists = await lstat(target).then(() => true, () => false);
  if (exists) throw new Refusal("OUT_EXISTS", "the report file already exists; choose a new name");
  return target;
}

export async function main(argv, { env = process.env, stdout = s => process.stdout.write(s), stderr = s => process.stderr.write(s) } = {}) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { stderr(e.message + "\n" + USAGE + "\n"); return EXIT.ERROR; }
  try {
    // the inputs' own refusals come first (a missing or linked input is refused, exit 2, before the report path is looked at)
    const { originalReal, restoredReal } = await resolveInputs({ original: opts.original, restored: opts.restored, env });
    const target = opts.out ? await checkOut(opts.out, [originalReal, restoredReal]) : null;
    const report = await verifyRestore({ original: opts.original, restored: opts.restored, env, ignoreRegenerable: opts.ignoreRegenerable, ignore: opts.ignore });
    const stamped = { ...report, generatedAt: new Date().toISOString() };
    if (target) await writeFile(target, JSON.stringify(stamped, null, 2) + "\n", { flag: "wx" });
    stdout((opts.json ? JSON.stringify(stamped, null, 2) : arabicSummary(report)) + "\n");
    return exitCodeFor(report);
  } catch (e) {
    if (e instanceof Refusal) { stderr("رُفض التشغيل: " + e.code + (e.detail ? " — " + e.detail : "") + "\n"); return EXIT.REFUSED; }
    stderr("تعذّر التحقق: " + (e && e.message ? e.message : String(e)) + "\n");
    return EXIT.ERROR;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; });
}
