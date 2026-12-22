#!/usr/bin/env node
// Phase I1 — mutation proof for pseudonymous names in the teacher's AI analytics (docs/enterprise-ai-analytics-pseudonyms-i1.md):
// each name field mapped to a code, the free-text search (titles, topics), the two masking layers, the collision guard, the
// tolerant restoration and its ambiguity guard, and no logging of names or of the map; Review Fix 1 adds the one-pass and strict
// restoration (M30-M32, M38), compound names (M33-M35), the letter equivalences (M36-M37), seal()'s strip (M39), order (M40);
// Review Fix 2 re-aims M25-M32, M35, M38 at the bracket-only restore and adds every spelling in the matcher (M41), the ambiguity
// guard (M42-M44), the broad collision read (M45), joiners (M46), «أبو» (M47) and the system instruction (M48). Same engine and rules as
// scripts/mutate-p7a1.mjs: one mutant at a time, every file restored byte for byte (sha256 verified), git status checked at the end.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha = buf => createHash("sha256").update(buf).digest("hex");
const TESTS = ["api/tests/ai-analytics-pseudonyms-i1.test.js", "api/tests/ai-pseudonyms-lib-i1.test.js", "api/tests/teacher-analytics-scope-8a.test.js", "api/tests/analytics-scope-reads-8e3.test.js"];
const AI = "api/src/functions/teacher-analytics-ai.js";
const LIB = "api/src/lib/ai-pseudonyms.js";

// `equivalent` (as in scripts/mutate-21e3.mjs): the reason a mutant cannot change behaviour (AGENTS.md §9). It is still planted
// and run; if it survives it is reported as EQUIVALENT with that reason, never silently, and if it is killed the reason was wrong.
export const MUTANTS = [
  { id: "I1-M1", what: "the comparison sends the class name (name field not mapped)", edits: [{ file: AI, find: "\"- \" + names.cls(c.classId, c.name) + \": المتوسط \"", replace: "\"- \" + c.name + \": المتوسط \"" }] },
  { id: "I1-M2", what: "the follow-up list sends the student name", edits: [{ file: AI, find: "\"- \" + names.student(f.userId, f.displayName) + \": المعدل \"", replace: "\"- \" + f.displayName + \": المعدل \"" }] },
  { id: "I1-M3", what: "the class scope line sends the class name", edits: [{ file: AI, find: "names.cls(data.scope.classId, data.scope.className) + \" · جميع طلاب الصف", replace: "data.scope.className + \" · جميع طلاب الصف" }] },
  { id: "I1-M4", what: "the student prompt sends the student name", edits: [{ file: AI, find: "\"اسم الطالب: \" + names.student(detail.userId, detail.displayName) + \"\\n\"", replace: "\"اسم الطالب: \" + detail.displayName + \"\\n\"" }] },
  { id: "I1-M5", what: "the student prompt sends the class name", edits: [{ file: AI, find: "names.cls(detail.classId, detail.className) : \"—\"", replace: "detail.className : \"—\"" }] },
  { id: "I1-M6", what: "scope topics bypass names.text (raw teacher text)", edits: [{ file: AI, find: ".map(t => \"- \" + names.text(t.topic) + \": \" + pct(t.average) + \" (\"", replace: ".map(t => \"- \" + t.topic + \": \" + pct(t.average) + \" (\"" }] },
  { id: "I1-M7", what: "student topics bypass names.text", edits: [{ file: AI, find: ".map(t => \"- \" + names.text(t.topic) + \": \" + pct(t.average))", replace: ".map(t => \"- \" + t.topic + \": \" + pct(t.average))" }] },
  { id: "I1-M8", what: "assignment titles bypass names.text", edits: [{ file: AI, find: "\"- \" + names.text(p.title) + \": \"", replace: "\"- \" + p.title + \": \"" }] },
  { id: "I1-M9", what: "follow-up reasons bypass names.text", equivalent: "the reasons are fixed phrases and numbers built by teacher-analytics-core.js (no teacher text, no stored text), and seal() masks the whole draft again", edits: [{ file: AI, find: "f.reasons.map(names.text).join(\"، \")", replace: "f.reasons.join(\"، \")" }] },
  { id: "I1-M10", what: "last login bypasses names.text", edits: [{ file: AI, find: "names.text(detail.lastLoginAt)", replace: "detail.lastLoginAt" }] },
  { id: "I1-M11", what: "the scope roster is not registered (classmates in titles not searched)", edits: [{ file: AI, find: "...data.students].map(s =>", replace: "].map(s =>" }] },
  { id: "I1-M12", what: "the teacher's other classes are not registered", edits: [{ file: AI, find: "...data.classes]\n", replace: "]\n" }] },
  { id: "I1-M13", what: "codes ignore the existing order (roster / class list first)", edits: [{ file: AI, find: "[...(mode === \"student\" ? [detail] : data.followUp.slice(0, 10)), ...data.students]", replace: "[...data.students, ...(mode === \"student\" ? [detail] : data.followUp.slice(0, 10))]" }] },
  { id: "I1-M14", what: "the class codes ignore the comparison order", edits: [{ file: AI, find: ": data.classComparison), ...data.classes]", replace: ": []), ...data.classes, ...data.classComparison]" }] },
  { id: "I1-M15", what: "the answer is not restored", edits: [{ file: AI, find: "advice: sealed.restore(String(advice)).trim()", replace: "advice: String(advice).trim()" }] },
  { id: "I1-M16", what: "the restored answer is logged (names reach the logs)", edits: [{ file: AI, find: "      if (!advice) throw new Error(\"AI returned no content.\");\n", replace: "      if (!advice) throw new Error(\"AI returned no content.\");\n      obs?.logInfo?.(\"teacher.analyticsAi.advice\", { advice: sealed.restore(String(advice)) });\n" }] },
  { id: "I1-M17", what: "text() does not search names", edits: [{ file: LIB, find: "text: value => mask(sanitize(value)),", replace: "text: value => sanitize(value)," }] },
  { id: "I1-M18", what: "seal() does not mask the whole draft (no second layer)", edits: [{ file: LIB, find: "const masked = mask(String(draft));", replace: "const masked = String(draft);" }] },
  { id: "I1-M19", what: "both masking layers removed", edits: [{ file: LIB, find: "text: value => mask(sanitize(value)),", replace: "text: value => sanitize(value)," }, { file: LIB, find: "const masked = mask(String(draft));", replace: "const masked = String(draft);" }] },
  { id: "I1-M20", what: "teacher text may forge a placeholder (private-use characters kept)", edits: [{ file: LIB, find: "const sanitize = value => String(value ?? \"\").replace(PRIVATE_USE, \"\");", replace: "const sanitize = value => String(value ?? \"\");" }] },
  { id: "I1-M21", what: "name search ignores the start-of-word boundary", edits: [{ file: LIB, find: "matcher = keys.length ? new RegExp(BEFORE + \"([وف]?[بلك]?)(", replace: "matcher = keys.length ? new RegExp(\"([وف]?[بلك]?)(" }] },
  { id: "I1-M22", what: "digit-only names are searched (figures get masked)", edits: [{ file: LIB, find: "const searchable = key => key && /\\p{L}/u.test(key) && !GENERIC_NAMES.has(key);", replace: "const searchable = key => key && !GENERIC_NAMES.has(key);" }] },
  { id: "I1-M23", what: "student collision guard removed", edits: [{ file: LIB, find: "          while (taken.student.has(String(nextStudent))) nextStudent += 1;\n", replace: "" }] },
  { id: "I1-M24", what: "class collision guard removed", edits: [{ file: LIB, find: "          while (taken.class.has(classId(classLetter(nextClass)))) nextClass += 1;\n", replace: "" }] },
  { id: "I1-M25", what: "restore() returns the answer unchanged", edits: [{ file: LIB, find: "        restore: answer => String(answer).replace(restorePattern(), (whole, number, letter) => {", replace: "        restore: answer => String(answer) || String(answer).replace(restorePattern(), (whole, number, letter) => {" }] },
  { id: "I1-M26", what: "an unknown code is guessed as some known name (ambiguity guard removed)", edits: [{ file: LIB, find: "          return name === undefined ? whole : name;", replace: "          return name === undefined ? [...nameOf.student.values(), ...nameOf.class.values()][0] ?? whole : name;" }] },
  { id: "I1-M27", what: "restoration intolerant of spacing inside «»", edits: [{ file: LIB, find: "const BRACKET_SPACE = \"[ \\\\t\\\\u00A0\" + JOINERS + \"]*\";", replace: "const BRACKET_SPACE = \"\";" }] },
  { id: "I1-M28", what: "restoration intolerant of Arabic digits", edits: [{ file: LIB, find: "const studentId = raw => String(Number(canonicalKey(raw)));", replace: "const studentId = raw => String(Number(raw));" }] },
  { id: "I1-M29", what: "the map is logged to the console", edits: [{ file: LIB, find: "      const text = masked.replace(PLACEHOLDER,", replace: "      console.info(\"pseudonyms\", nameOf);\n      const text = masked.replace(PLACEHOLDER," }] },
  { id: "I1-M30", what: "restoration runs twice (an inserted name is read again)", edits: [{ file: LIB, find: "        restore: answer => String(answer).replace(restorePattern(), (whole, number, letter) => {", replace: "        restore: answer => [0, 1].reduce(t => t.replace(restorePattern(), (whole, number, letter) => {" }, { file: LIB, find: "          return name === undefined ? whole : name;\n        })\n", replace: "          return name === undefined ? whole : name;\n        }), String(answer))\n" }] },
  { id: "I1-M31", what: "a code outside «» is restored (the brackets are optional)", edits: [{ file: LIB, find: "  return new RegExp(\"«\" + BRACKET_SPACE + \"(?:\"", replace: "  return new RegExp(\"«?\" + BRACKET_SPACE + \"(?:\"" }, { file: LIB, find: "BRACKET_SPACE + \"»\", \"gu\");", replace: "BRACKET_SPACE + \"»?\", \"gu\");" }] },
  { id: "I1-M32", what: "an article inside «» is accepted for a student code («الطالب ٢»)", edits: [{ file: LIB, find: "\"(?:\" + STUDENT_LABEL + BRACKET_SPACE", replace: "\"(?:(?:ال)?\" + STUDENT_LABEL + BRACKET_SPACE" }] },
  { id: "I1-M33", what: "«عبد» / «أبو» must be followed by a space", edits: [{ file: LIB, find: "    if (COMPOUND_HEADS.has(word)) out += NAME_GAP_OPT;\n", replace: "" }] },
  { id: "I1-M34", what: "the space between the words of a name is mandatory again", edits: [{ file: LIB, find: "    if (ch === \" \") { if (word) out += NAME_GAP_OPT; word = \"\"; continue; }", replace: "    if (ch === \" \") { if (word) out += NAME_GAP; word = \"\"; continue; }" }] },
  { id: "I1-M35", what: "the lookup ignores the space-less key (a glued compound finds no entity)", edits: [{ file: LIB, find: "const candidates = byKey.get(key) || byCompact.get(compactKey(key));", replace: "const candidates = byKey.get(key);" }] },
  { id: "I1-M36", what: "ta marbuta / ha are no longer equivalent", edits: [{ file: LIB, find: "const EQUIVALENT = [\"اأإآٱ\", \"هة\", \"يى\"];", replace: "const EQUIVALENT = [\"اأإآٱ\", \"يى\"];" }] },
  { id: "I1-M37", what: "alef maqsura / ya are no longer equivalent", edits: [{ file: LIB, find: "const EQUIVALENT = [\"اأإآٱ\", \"هة\", \"يى\"];", replace: "const EQUIVALENT = [\"اأإآٱ\", \"هة\"];" }] },
  { id: "I1-M38", what: "a tatweel counts as spacing inside «» («صف ـر»)", edits: [{ file: LIB, find: "const BRACKET_SPACE = \"[ \\\\t\\\\u00A0\" + JOINERS + \"]*\";", replace: "const BRACKET_SPACE = \"[ \\\\t\\\\u00A0\\\\u0640\" + JOINERS + \"]*\";" }] },
  { id: "I1-M39", what: "seal() keeps a stray private-use character", edits: [{ file: LIB, find: "codeOf.get(placeholderIndex(hi, lo)) || \"\").replace(PRIVATE_USE, \"\");", replace: "codeOf.get(placeholderIndex(hi, lo)) || \"\");" }] },
  { id: "I1-M40", what: "the follow-up list is not registered first (codes in roster order)", edits: [{ file: AI, find: "[...(mode === \"student\" ? [detail] : data.followUp.slice(0, 10)), ...data.students]", replace: "[...(mode === \"student\" ? [detail] : []), ...data.students]" }] },
  { id: "I1-M41", what: "one spelling per space-less key enters the matcher (the re-review's M1 regression)", edits: [{ file: LIB, find: "const keys = [...byKey.keys()].sort(", replace: "const keys = [...byKey.keys()].filter((k, i, all) => all.findIndex(x => compactKey(x) === compactKey(k)) === i).sort(" }] },
  { id: "I1-M42", what: "a match shared by students with different names takes the first one (ambiguity guard removed)", edits: [{ file: LIB, find: "    if (candidates.every(e => e.name === candidates[0].name)) return candidates[0];", replace: "    return candidates[0];" }] },
  { id: "I1-M43", what: "the exact spelling is not preferred (every match goes through the space-less key)", edits: [{ file: LIB, find: "const candidates = byKey.get(key) || byCompact.get(compactKey(key));", replace: "const candidates = byCompact.get(compactKey(key));" }] },
  { id: "I1-M44", what: "an ambiguous match is restored as the first candidate's name", edits: [{ file: LIB, find: "const entity = { kind: candidates[0].kind, name: \"\", index: entities.length, ambiguous: true };", replace: "const entity = { kind: candidates[0].kind, name: candidates[0].name, index: entities.length };" }] },
  { id: "I1-M45", what: "the collision read needs a space between label and id (a teacher's «صفب» is not reserved)", edits: [{ file: LIB, find: "labelPattern(label) + CODE_GAP + \"(\" + id + \")\"", replace: "labelPattern(label) + \"[ \\\\t]\" + CODE_GAP + \"(\" + id + \")\"" }] },
  { id: "I1-M46", what: "the optional gap between the words of a name ignores invisible joiners", edits: [{ file: LIB, find: "const NAME_GAP_OPT = \"[\\\\s\\\\u00A0\" + JOINERS + \"]*\";", replace: "const NAME_GAP_OPT = \"[\\\\s\\\\u00A0]*\";" }] },
  { id: "I1-M47", what: "«أبو» is no longer a compound head (a glued «أبوبكر» is not found spaced)", edits: [{ file: LIB, find: "const COMPOUND_HEADS = new Set([\"عبد\", \"ابو\"]);", replace: "const COMPOUND_HEADS = new Set([\"عبد\"]);" }] },
  { id: "I1-M48", what: "the system message no longer asks for the codes as written", edits: [{ file: AI, find: " أسماء الطلاب والصفوف في البيانات مستبدلة برموز بين «»؛ عند الإشارة إلى طالب أو صف اكتب رمزه كما ورد تمامًا.", replace: "" }] }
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
    else if (run.status === 0) verdict = m.equivalent ? "EQUIVALENT (" + m.equivalent + ")" : "SURVIVED";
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
console.log("\nI1: " + results.filter(r => r.verdict === "KILLED").length + "/" + results.length + " KILLED, " + results.filter(r => r.verdict.startsWith("EQUIVALENT")).length + " EQUIVALENT; every mutated file restored byte-for-byte (sha256 verified); git status: " + (status ? "\n" + status : "clean"));
if (results.some(r => r.verdict !== "KILLED" && !r.verdict.startsWith("EQUIVALENT"))) process.exitCode = 1;
