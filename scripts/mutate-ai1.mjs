#!/usr/bin/env node
// AI1 (H7-1, docs/enterprise-assistant-retrieval-ai1.md) — mutation proof for the assistant retrieval index: the entitlement boundary
// (only the caller's (course, module) pairs are searched, scored and returned; a malformed scope searches nothing), the folding shared
// with the reader, the passage bound, top-k, the evaluation floors, the exclusion of exercises, configs and solution content (RF1, owner decision 2026-12-26), the stemmer, the cache bound, and the build gate that
// keeps the index and the module bodies out of the static site. Same engine and rules as scripts/mutate-p5c.mjs: each mutant plants ONE
// deliberate defect, runs the focused Vitest files, and is KILLED only if a test fails because of it; a timeout is TIMEOUT (never
// killed). Every mutated file is restored byte-for-byte and hash-verified after each mutant, also on error or interrupt.
//
//   node scripts/mutate-ai1.mjs [ids]      ids = comma-separated mutant ids to re-run in isolation
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/assistant-retrieval-ai1.test.js", "api/tests/assistant-retrieval-eval-ai1.test.js", "scripts/check-protected-assets.p5c.test.mjs"];
const IDX = "api/src/lib/assistant/retrieval-index.js";
const TXT = "api/src/lib/assistant/retrieval-text.js";
const NORM = "api/src/lib/shared-finalization/learning/content/searchNormalize.js";
const GATE = "scripts/check-protected-assets.mjs";

export const MUTANTS = [
  { id: "AI1-M1", what: "the entitlement filter is dropped (a passage of a module outside the scope is admitted)", edits: [{ file: IDX, find: "        if (!keys.has(p.courseId + \"/\" + p.moduleId)) continue;\n", replace: "" }] },
  { id: "AI1-M2", what: "a course outside the scope is searched (its index loaded, its passages admitted)", edits: [{ file: IDX, find: "for (const courseId of [...new Set([...keys].map(key => key.slice(0, key.indexOf(\"/\"))))].sort()) {", replace: "for (const courseId of [...new Set([...keys].map(key => key.slice(0, key.indexOf(\"/\"))).concat([\"B\", \"791381\", \"791381s\"]))].sort()) {" }, { file: IDX, find: "    for (const [key, s] of index.modules) if (keys.has(key)) {", replace: "    for (const [key, s] of index.modules) { keys.add(key);" }] },
  { id: "AI1-M3", what: "the collection statistics count every module of a scoped course, not only the scoped ones", edits: [{ file: IDX, find: "    for (const [key, s] of index.modules) if (keys.has(key)) {", replace: "    for (const [key, s] of index.modules) if (true) {" }] },
  { id: "AI1-M4", what: "document frequencies are read from every module of the course (out-of-scope content changes the scores)", edits: [{ file: IDX, find: "      for (const s of scoped) df += s.df.get(t) || 0;", replace: "      for (const s of index.modules.values()) df += s.df.get(t) || 0;" }] },
  { id: "AI1-M5", what: "a malformed scope entry is skipped instead of refusing the whole scope", edits: [{ file: IDX, find: "|| !Array.isArray(entry.moduleIds)) return null;", replace: "|| !Array.isArray(entry.moduleIds)) continue;" }] },
  { id: "AI1-M6", what: "an entry without a module list means the whole course", edits: [{ file: IDX, find: "|| !Array.isArray(entry.moduleIds)) return null;", replace: "|| !Array.isArray(entry.moduleIds)) { const ix = courseIndex(entry.courseId); if (ix) for (const key of ix.modules.keys()) keys.add(key); continue; }" }] },
  { id: "AI1-M7", what: "module ids in the scope are not validated", edits: [{ file: IDX, find: "    for (const m of entry.moduleIds) { if (!isId(m)) return null; keys.add(entry.courseId + \"/\" + m); }", replace: "    for (const m of entry.moduleIds) keys.add(entry.courseId + \"/\" + m);" }] },
  { id: "AI1-M8", what: "the course id check accepts any string (String(undefined) and path-like ids pass)", edits: [{ file: IDX, find: "const isId = v => typeof v === \"string\" && ID.test(v);", replace: "const isId = v => ID.test(v) || typeof v === \"string\";" }] },
  { id: "AI1-M9", what: "normalisation is skipped (no tashkeel / alef / taa marbuta folding)", edits: [{ file: TXT, find: "  return normalizeSearchText(text.replace(DIGITS, foldDigit).replace(/[`*]/g, \" \"));", replace: "  return text.replace(DIGITS, foldDigit).replace(/[`*]/g, \" \").toLowerCase();" }] },
  { id: "AI1-M10", what: "the shared fold of taa marbuta is broken", edits: [{ file: NORM, find: "        .replace(/ة/g, \"ه\")\n", replace: "" }] },
  { id: "AI1-M11", what: "the shared alef fold forgets آ and ٱ", edits: [{ file: NORM, find: ".replace(/[أإآٱ]/g, \"ا\")", replace: ".replace(/[أإ]/g, \"ا\")" }] },
  { id: "AI1-M12", what: "Arabic-Indic digits are not folded", edits: [{ file: TXT, find: "text.replace(DIGITS, foldDigit)", replace: "text" }] },
  { id: "AI1-M13", what: "the definite article is not removed", edits: [{ file: TXT, find: "const PREFIXES = [\"ال\", \"وال\", \"بال\", \"كال\", \"فال\", \"لل\", \"و\"];", replace: "const PREFIXES = [\"وال\", \"بال\", \"كال\", \"فال\", \"لل\", \"و\"];" }] },
  { id: "AI1-M14", what: "the stemmer drops no suffix (plurals no longer meet the singular)", edits: [{ file: TXT, find: "  for (const s of SUFFIXES) if (w.length >= s.length + (LONG_STEM_SUFFIXES.has(s) ? 3 : 2) && w.endsWith(s)) w = w.slice(0, w.length - s.length);\n", replace: "" }] },
  { id: "AI1-M15", what: "a compound token no longer yields its parts", edits: [{ file: TXT, find: "      if (COMPOUND_SPLIT.test(token)) {", replace: "      if (false) {" }] },
  { id: "AI1-M16", what: "a Cisco command word becomes a stop word", edits: [{ file: TXT, find: "  \"the\", \"a\", \"an\", \"of\",", replace: "  \"the\", \"a\", \"an\", \"no\", \"of\"," }] },
  { id: "AI1-M17", what: "«~» becomes a token character AND a token is no longer cut where Arabic meets Latin (a question can inject a loose term; either guard alone stops it, so removing one is an equivalent mutant)", edits: [{ file: TXT, find: ".replace(/[^\\p{L}\\p{N}\\p{M}.#+_/\\s-]+/gu, \" \")", replace: ".replace(/[^\\p{L}\\p{N}\\p{M}.#+_/\\s~-]+/gu, \" \")" }, { file: TXT, find: "    for (const run of raw.match(ARABIC_RUN) || []) {", replace: "    for (const run of [raw]) {" }] },
  { id: "AI1-M18", what: "the question's loose companions are not searched", edits: [{ file: IDX, find: "  const queryTerms = strict.concat([...new Set(looseTerms(strict))]);", replace: "  const queryTerms = strict;" }] },
  { id: "AI1-M19", what: "the title field (page title + keywords) is ignored", edits: [{ file: IDX, find: "title: { weight: 2, b: 0.5 } };", replace: "title: { weight: 0, b: 0.5 } };" }] },
  { id: "AI1-M20", what: "the passage-length bound is removed (a long block is one passage)", edits: [{ file: IDX, find: "    if (text.length > MAX_PASSAGE_CHARS) {", replace: "    if (false) {" }] },
  { id: "AI1-M21", what: "top-k is lowered (default 2)", edits: [{ file: IDX, find: "const DEFAULT_K = 3;", replace: "const DEFAULT_K = 2;" }] },
  { id: "AI1-M22", what: "k is not clamped to MAX_K", edits: [{ file: IDX, find: "  const k = Math.min(MAX_K, ", replace: "  const k = Math.min(Infinity, " }] },
  { id: "AI1-M23", what: "the question is read past MAX_QUERY_CHARS", edits: [{ file: IDX, find: "tokenize(query.slice(0, MAX_QUERY_CHARS))", replace: "tokenize(query)" }] },
  { id: "AI1-M24", what: "practice blocks are indexed", edits: [{ file: IDX, find: "const SKIPPED_BLOCKS = new Set([\"practice\", \"practice-table\", \"exam-item\", \"library-training\"]);", replace: "const SKIPPED_BLOCKS = new Set([\"practice-table\", \"exam-item\", \"library-training\"]);" }] },
  { id: "AI1-M25", what: "a block's config is indexed", edits: [{ file: IDX, find: "    default: return lines(b.title, b.description, b.fallback?.text);", replace: "    default: return lines(b.title, b.description, b.fallback?.text, b.config ? JSON.stringify(b.config) : \"\");" }] },
  { id: "AI1-M26", what: "the index is read from the static site folder (public/) instead of the API's data", edits: [{ file: IDX, find: "const DATA_DIR = path.join(__dirname, \"../../data/learning-content\");", replace: "const DATA_DIR = path.join(__dirname, \"../../../../public\");" }] },
  { id: "AI1-M27", what: "the build gate ignores the index marker in a public file", edits: [{ file: GATE, find: "      if (bytes.includes(needle)) issues.push(", replace: "      if (false) issues.push(" }] },
  { id: "AI1-M28", what: "the build gate ignores a byte copy of a module body", edits: [{ file: GATE, find: "      if (hit) issues.push(\"public file \" + path.relative(process.cwd(), f) + \" is the learning module body \" + hit);", replace: "      if (false) issues.push(\"public file \" + path.relative(process.cwd(), f) + \" is the learning module body \" + hit);" }] },
  { id: "AI1-M29", what: "the build no longer runs the index check (main block drops it)", edits: [{ file: GATE, find: "  }).concat(checkAssistantIndexNotPublic({ learningContentDir: path.join(root, \"api\", \"src\", \"data\", \"learning-content\"), publicDirs }));", replace: "  });" }] },
  { id: "AI1-M30", what: "the build gate looks for another marker than the index format", edits: [{ file: GATE, find: "export const ASSISTANT_INDEX_MARKER = \"ASSISTANT_RETRIEVAL_INDEX_V1\";", replace: "export const ASSISTANT_INDEX_MARKER = \"ASSISTANT_INDEX\";" }] },
  // RF1 — the independent review's surviving mutants, re-planted with its exact edits (R15's find adapted to the RF1 «و» rule: the
  // one-letter-prefix length guard now reads WAW_MIN_LENGTH; the planted defect is the same, «و» stripped from a 3-letter word).
  { id: "AI1-M31", what: "(review R4) ties ordered by REVERSE reading order", edits: [{ file: IDX, find: "a.p.courseId > b.p.courseId ? 1 : a.i - b.i));", replace: "a.p.courseId > b.p.courseId ? 1 : b.i - a.i));" }] },
  { id: "AI1-M32", what: "(review R5) ties ordered by course id DESCENDING", edits: [{ file: IDX, find: "(a.p.courseId < b.p.courseId ? -1 : a.p.courseId > b.p.courseId ? 1 : a.i - b.i)", replace: "(a.p.courseId < b.p.courseId ? 1 : a.p.courseId > b.p.courseId ? -1 : a.i - b.i)" }] },
  { id: "AI1-M33", what: "(review R7) the hard cut is one character too long (a piece of MAX + 1)", edits: [{ file: IDX, find: "    if (cut < max * 0.4) cut = max - 1;", replace: "    if (cut < max * 0.4) cut = max;" }] },
  { id: "AI1-M34", what: "(review R9) the 32-term bound of a question is not applied", edits: [{ file: IDX, find: "const strict = [...new Set(tokenize(query.slice(0, MAX_QUERY_CHARS)))].slice(0, MAX_QUERY_TERMS);", replace: "const strict = [...new Set(tokenize(query.slice(0, MAX_QUERY_CHARS)))];" }] },
  { id: "AI1-M35", what: "(review R10) the gate looks for the marker only in .js files", edits: [{ file: GATE, find: "      if (bytes.includes(needle)) issues.push(", replace: "      if (f.endsWith(\".js\") && bytes.includes(needle)) issues.push(" }] },
  { id: "AI1-M36", what: "(review R11) the gate knows a body copy only under a .json name", edits: [{ file: GATE, find: "      const hit = bySha.get(createHash(\"sha256\").update(bytes).digest(\"hex\"));", replace: "      const hit = f.endsWith(\".json\") ? bySha.get(createHash(\"sha256\").update(bytes).digest(\"hex\")) : undefined;" }] },
  { id: "AI1-M37", what: "(review R12) the gate knows only the first 4 module bodies", edits: [{ file: GATE, find: "  const bodies = walk(learningContentDir).filter(f => f.endsWith(\".json\"));", replace: "  const bodies = walk(learningContentDir).filter(f => f.endsWith(\".json\")).slice(0, 4);" }] },
  { id: "AI1-M38", what: "(review R15, find adapted) «و» is stripped from a 3-letter word", edits: [{ file: TXT, find: "    if (p.length === 1 && w.length < WAW_MIN_LENGTH) continue;", replace: "    if (p.length === 1 && w.length < 3) continue;" }] },
  { id: "AI1-M39", what: "(review R16) a Latin plural «s» is stripped from words of 3+ letters", edits: [{ file: TXT, find: "const stemLatin = word => (/^[a-z]{4,}s$/", replace: "const stemLatin = word => (/^[a-z]{2,}s$/" }] },
  { id: "AI1-M40", what: "(review R19) «the» is no longer a stop word", edits: [{ file: TXT, find: "  \"the\", \"a\", \"an\",", replace: "  \"a\", \"an\"," }] },
  { id: "AI1-M41", what: "(review R20) ids accept a dot", edits: [{ file: IDX, find: "const ID = /^[A-Za-z0-9_-]{1,64}$/;", replace: "const ID = /^[A-Za-z0-9_.-]{1,64}$/;" }] },
  { id: "AI1-M42", what: "(review R21) foldText keeps the Markdown markers * and `", edits: [{ file: TXT, find: "  return normalizeSearchText(text.replace(DIGITS, foldDigit).replace(/[`*]/g, \" \"));", replace: "  return normalizeSearchText(text.replace(DIGITS, foldDigit));" }] },
  // RF1 — solution exclusion (owner decision 2026-12-26), the stemmer fixes and the cache bound.
  { id: "AI1-M43", what: "solution blocks are indexed (the exclusion in pagePassages is dropped)", edits: [{ file: IDX, find: "    if (solution.has(i)) {", replace: "    if (false) {" }] },
  { id: "AI1-M44", what: "a «حلّ السؤال» page is indexed (the page rule is dropped)", edits: [{ file: IDX, find: "isSolutionLabel(page.title, SOLUTION_PAGE_LABELS) ?", replace: "false ?" }] },
  { id: "AI1-M45", what: "an answer before a labelled trace is indexed (no backfill to the statement)", edits: [{ file: IDX, find: "      if (!window && statementAt >= 0) for", replace: "      if (false) for" }] },
  { id: "AI1-M46", what: "backfill also before a «الحل» window (the given statement code is lost)", edits: [{ file: IDX, find: "      if (!window && statementAt >= 0) for", replace: "      if (statementAt >= 0) for" }] },
  { id: "AI1-M47", what: "a «الحل» window is not a solution", edits: [{ file: IDX, find: "const SOLUTION_WINDOWS = new Set([\"ds-solution\"]);", replace: "const SOLUTION_WINDOWS = new Set([]);" }] },
  { id: "AI1-M48", what: "a solution section stops after its label (the blocks under it are indexed)", edits: [{ file: IDX, find: "    if (inSolution) { out.set(i, \"inSolutionSection\"); return; }\n", replace: "" }] },
  { id: "AI1-M49", what: "a solution section runs past the next heading", edits: [{ file: IDX, find: "    if (b.type === \"heading\") { inSolution = false; statementAt = -1; return; }", replace: "    if (b.type === \"heading\") { statementAt = -1; if (!inSolution) return; }" }] },
  { id: "AI1-M50", what: "labels match inside a word («الحلقة» excluded)", edits: [{ file: IDX, find: "labels.some(label => t === label || t.startsWith(label + \" \"))", replace: "labels.some(label => t.startsWith(label))" }] },
  { id: "AI1-M51", what: "the «فكرة الحل» label is forgotten", edits: [{ file: IDX, find: "\"تتبع الحل\", \"فكره الحل\"];", replace: "\"تتبع الحل\"];" }] },
  { id: "AI1-M52", what: "an «مثال للحل» statement indexes its result and explanation", edits: [{ file: IDX, find: "    case \"example\": if (b.mode === \"practice\") return lines(b.title, b.prompt, ...(Array.isArray(b.steps) ? b.steps.map(plain) : []));\n", replace: "    case \"example\":\n" }] },
  { id: "AI1-M53", what: "the cache bound is dropped (an unknown course id is cached)", edits: [{ file: IDX, find: "  if (!KNOWN_COURSES.has(courseId)) return null;\n", replace: "" }] },
  { id: "AI1-M54", what: "«و» is stripped in the main term again («وحدة» meets «حد»)", edits: [{ file: TXT, find: "    if (p === \"و\" && !stripWaw) continue;\n", replace: "" }] },
  { id: "AI1-M55", what: "the 3-letter rule of «ان ين ون يه» is dropped («مكان» → «مك»)", edits: [{ file: TXT, find: "(LONG_STEM_SUFFIXES.has(s) ? 3 : 2)", replace: "2" }] },
  { id: "AI1-M56", what: "an article written apart with a tatweel is not a stop word", edits: [{ file: TXT, find: "  \"وال\", \"بال\", \"كال\", \"فال\", \"لل\",\n", replace: "" }] },
];

const originals = new Map();
const restoreAll = () => {
  for (const [file, { buf, hash }] of originals) {
    writeFileSync(path.join(root, file), buf);
    if (sha(readFileSync(path.join(root, file))) !== hash) { console.error("RESTORE FAILED for " + file); process.exitCode = 3; }
  }
};
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { restoreAll(); process.exit(130); });
process.on("exit", restoreAll);

// Run only when executed (`node scripts/mutate-ai1.mjs`); importing the module (to read MUTANTS) plants nothing.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const results = [];
for (const m of MUTANTS.filter(x => !only || only.has(x.id))) {
  for (const e of m.edits) if (!originals.has(e.file)) { const buf = readFileSync(path.join(root, e.file)); originals.set(e.file, { buf, hash: sha(buf) }); }
  // Apply every edit to the ORIGINAL text of its file (several edits on one file are applied in sequence).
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
      const failed = out.match(/FAIL\s+(\S+)\s+>\s+([^\n]+)/);
      verdict = /Tests\s+\d+ failed/.test(out) ? "KILLED" : "ERROR (suite did not run)";
      killer = failed ? failed[1] + " > " + failed[2].trim() : "";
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
console.log("\nAI1: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED")) process.exitCode = 1;
}
