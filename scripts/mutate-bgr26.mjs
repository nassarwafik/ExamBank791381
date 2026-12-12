#!/usr/bin/env node
// BGR26 — «بجروتي+»: mutation proof for the module's place in the URL (design record docs/enterprise-bagrut-bgr-plan.md §40). What is
// mutated: that the parser refuses a tab, a student id or extra parts it does not know; that a link's tab and card are honoured; that a
// card is a new history entry and its «رجوع» goes back; that Back is read into the page; and that leaving the page removes only its
// own fragment. Same engine and rules as scripts/mutate-bgr22.mjs (byte-for-byte, hash-verified restore).
//
//   node scripts/mutate-bgr26.mjs             # the whole campaign
//   node scripts/mutate-bgr26.mjs BGR26-M1    # chosen mutants
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["src/bagrutScreens/bagrutRoute.bgr26.test.ts", "src/bagrutScreens/bagrut.route.bgr26.test.tsx"];
const ROUTE = "src/bagrutScreens/bagrutRoute.ts";
const PAGE = "src/bagrutScreens/BagrutPage.tsx";
const one = (id, what, file, find, replace) => ({ id: "BGR26-M" + id, what, edits: [{ file, find, replace }] });

export const MUTANTS = [
  one(1, "the parser takes any tab", ROUTE, "if (!(TABS as readonly string[]).includes(tab) || more.length > 0) return null;", "if (more.length > 0) return null;"),
  one(2, "the parser takes any student id", ROUTE, "return verb === \"student\" && ID.test(studentId || \"\") ?", "return verb === \"student\" && Boolean(studentId) ?"),
  one(3, "the parser ignores extra parts", ROUTE, "if (!(TABS as readonly string[]).includes(tab) || more.length > 0) return null;", "if (!(TABS as readonly string[]).includes(tab)) return null;"),
  one(4, "leaving the page removes any fragment", ROUTE, "    if (readBagrutRoute() === null) return;\n", ""),
  one(5, "a link's tab is not honoured", PAGE, "const [tab, setTab] = useState(() => routeTab(initialRoute));", "const [tab, setTab] = useState(\"\");"),
  one(6, "opening a card replaces the entry (Back leaves the module)", PAGE, "opened ? \"push\" : \"replace\");", "\"replace\");"),
  one(7, "the card's «رجوع» leaves a duplicate entry instead of going back", PAGE, "if (pushedCard.current) { pushedCard.current = false; try { history.back(); return; }", "if (false) { pushedCard.current = false; try { history.back(); return; }"),
  one(8, "Back is not read into the page", PAGE, "    window.addEventListener(\"popstate\", back);\n", "    void back;\n"),
  one(9, "leaving the page keeps its fragment", PAGE, "return () => { window.removeEventListener(\"popstate\", back); clearBagrutRoute(); };", "return () => { window.removeEventListener(\"popstate\", back); };")
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};

// Importing this module (to read MUTANTS) runs nothing; the campaign runs only as a script.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
  process.on("exit", restoreAll);

  const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
  const results = [];
  for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
    for (const e of m.edits) if (!originals.has(e.file)) { const buf = readFileSync(path.join(root, e.file)); originals.set(e.file, { buf, hash: sha(buf) }); }
    const next = new Map();
    let invalid = "";
    for (const e of m.edits) {
      const source = next.get(e.file) ?? originals.get(e.file).buf.toString("utf8");
      const count = source.split(e.find).length - 1;
      if (count !== 1) { invalid = "INVALID (find matched " + count + "× in " + e.file + ")"; break; }
      next.set(e.file, source.replace(e.find, e.replace));
    }
    if (invalid) { results.push({ ...m, verdict: invalid }); console.log(m.id + " " + invalid); continue; }
    let verdict, killer = "";
    try {
      for (const [file, text] of next) writeFileSync(path.join(root, file), text);
      const run = spawnSync("npx", ["vitest", "run", ...TESTS], { cwd: root, encoding: "utf8", timeout: 600000 });
      if (run.error && run.error.code === "ETIMEDOUT") verdict = "TIMEOUT";
      else if (run.status === 0) verdict = "SURVIVED";
      else {
        const out = (run.stdout || "") + (run.stderr || "");
        const failed = [...new Set([...out.matchAll(/FAIL\s+(\S+)\s+>\s+([^\n]+)/g)].map(f => f[1] + " > " + f[2].trim()))];
        verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
        killer = failed.join("\n               ");
      }
    } finally {
      for (const file of next.keys()) {
        const { buf, hash } = originals.get(file);
        writeFileSync(path.join(root, file), buf);
        if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exit(3); }
      }
    }
    results.push({ ...m, verdict, killer });
    console.log(m.id + " " + verdict + " — " + m.what + (killer ? "\n    killed by: " + killer : ""));
  }
  const git = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" });
  const status = git.stdout.trim();
  console.log("\nBGR26 the module in the URL: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
  if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}
