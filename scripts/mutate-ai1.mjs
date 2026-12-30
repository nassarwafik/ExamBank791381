#!/usr/bin/env node
// AI1 (H7-1, docs/enterprise-assistant-retrieval-ai1.md) — mutation proof for the assistant retrieval index: the entitlement boundary
// (only the caller's (course, module) pairs are searched, scored and returned; a malformed scope searches nothing), the folding shared
// with the reader, the passage bound, top-k, the evaluation floors, the exclusion of exercises, configs and solution content (RF1, RF2 and RF3: solved tasks and answer reveals, owner decisions 2026-12-26), the statement field boost (RF3), the stemmer and its «و» reading, the cache bound, and the build gate that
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
  { id: "AI1-M15", what: "a compound token no longer yields its parts", edits: [{ file: TXT, find: "      if (COMPOUND_SPLIT.test(token)) for", replace: "      if (false) for" }] },
  { id: "AI1-M16", what: "a Cisco command word becomes a stop word", edits: [{ file: TXT, find: "  \"the\", \"a\", \"an\", \"of\",", replace: "  \"the\", \"a\", \"an\", \"no\", \"of\"," }] },
  { id: "AI1-M17", what: "«~» becomes a token character AND a token is no longer cut where Arabic meets Latin (a question can inject a loose term; either guard alone stops it, so removing one is an equivalent mutant)", edits: [{ file: TXT, find: ".replace(/[^\\p{L}\\p{N}\\p{M}.#+_/\\s-]+/gu, \" \")", replace: ".replace(/[^\\p{L}\\p{N}\\p{M}.#+_/\\s~-]+/gu, \" \")" }, { file: TXT, find: "    for (const run of raw.match(ARABIC_RUN) || []) {", replace: "    for (const run of [raw]) {" }] },
  { id: "AI1-M18", what: "the question's loose companions are not searched", edits: [{ file: IDX, find: "  const queryTerms = strict.concat([...new Set(looseTerms(strict).concat(wawCompanions(text).filter(([t]) => strict.includes(t)).map(([, c]) => c)))]);", replace: "  const queryTerms = strict;" }] },
  { id: "AI1-M19", what: "the title field (page title + keywords) is ignored", edits: [{ file: IDX, find: "title: { weight: 2, b: 0.5 } };", replace: "title: { weight: 0, b: 0.5 } };" }] },
  { id: "AI1-M20", what: "the passage-length bound is removed (a long block is one passage)", edits: [{ file: IDX, find: "    if (text.length > MAX_PASSAGE_CHARS) {", replace: "    if (false) {" }] },
  { id: "AI1-M21", what: "top-k is lowered (default 2)", edits: [{ file: IDX, find: "const DEFAULT_K = 3;", replace: "const DEFAULT_K = 2;" }] },
  { id: "AI1-M22", what: "k is not clamped to MAX_K", edits: [{ file: IDX, find: "  const k = Math.min(MAX_K, ", replace: "  const k = Math.min(Infinity, " }] },
  { id: "AI1-M23", what: "the question is read past MAX_QUERY_CHARS", edits: [{ file: IDX, find: "const text = query.slice(0, MAX_QUERY_CHARS);", replace: "const text = query;" }] },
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
  { id: "AI1-M34", what: "(review R9) the 32-term bound of a question is not applied", edits: [{ file: IDX, find: "const strict = [...new Set(tokenize(text))].slice(0, MAX_QUERY_TERMS);", replace: "const strict = [...new Set(tokenize(text))];" }] },
  { id: "AI1-M35", what: "(review R10) the gate looks for the marker only in .js files", edits: [{ file: GATE, find: "      if (bytes.includes(needle)) issues.push(", replace: "      if (f.endsWith(\".js\") && bytes.includes(needle)) issues.push(" }] },
  { id: "AI1-M36", what: "(review R11) the gate knows a body copy only under a .json name", edits: [{ file: GATE, find: "      const hit = bySha.get(createHash(\"sha256\").update(bytes).digest(\"hex\"));", replace: "      const hit = f.endsWith(\".json\") ? bySha.get(createHash(\"sha256\").update(bytes).digest(\"hex\")) : undefined;" }] },
  { id: "AI1-M37", what: "(review R12) the gate knows only the first 4 module bodies", edits: [{ file: GATE, find: "  const bodies = walk(learningContentDir).filter(f => f.endsWith(\".json\"));", replace: "  const bodies = walk(learningContentDir).filter(f => f.endsWith(\".json\")).slice(0, 4);" }] },
  { id: "AI1-M38", what: "(review R15, finds adapted in RF2) «و» is read off a short word: both length guards (the stemmer's and the question companion's) lowered to 3 letters", edits: [{ file: TXT, find: "    if (p.length === 1 && w.length < WAW_MIN_LENGTH) continue;", replace: "    if (p.length === 1 && w.length < 3) continue;" }, { file: TXT, find: "piece[0] !== \"و\" || piece.length < WAW_MIN_LENGTH) continue;", replace: "piece[0] !== \"و\" || piece.length < 3) continue;" }] },
  { id: "AI1-M39", what: "(review R16) a Latin plural «s» is stripped from words of 3+ letters", edits: [{ file: TXT, find: "const stemLatin = word => (/^[a-z]{4,}s$/", replace: "const stemLatin = word => (/^[a-z]{2,}s$/" }] },
  { id: "AI1-M40", what: "(review R19) «the» is no longer a stop word", edits: [{ file: TXT, find: "  \"the\", \"a\", \"an\",", replace: "  \"a\", \"an\"," }] },
  { id: "AI1-M41", what: "(review R20) ids accept a dot", edits: [{ file: IDX, find: "const ID = /^[A-Za-z0-9_-]{1,64}$/;", replace: "const ID = /^[A-Za-z0-9_.-]{1,64}$/;" }] },
  { id: "AI1-M42", what: "(review R21) foldText keeps the Markdown markers * and `", edits: [{ file: TXT, find: "  return normalizeSearchText(text.replace(DIGITS, foldDigit).replace(/[`*]/g, \" \"));", replace: "  return normalizeSearchText(text.replace(DIGITS, foldDigit));" }] },
  // RF1 — solution exclusion (owner decision 2026-12-26), the stemmer fixes and the cache bound.
  { id: "AI1-M43", what: "solution blocks are indexed (the exclusion in pagePassages is dropped)", edits: [{ file: IDX, find: "reason ? \"\" : blockText(b);", replace: "blockText(b);" }] },
  { id: "AI1-M44", what: "a «حلّ السؤال» page is indexed (the page rule is dropped)", edits: [{ file: IDX, find: "isSolutionLabel(page?.title, SOLUTION_PAGE_LABELS)) return", replace: "false) return" }] },
  { id: "AI1-M45", what: "an answer before a labelled trace is indexed (no backfill to the statement)", edits: [{ file: IDX, find: "if (!window && statementAt >= 0 && isSolutionLabel(b.type === \"heading\" ? b.text : b.title, ANSWER_FOLLOWS_LABELS)) markAnswer(statementAt + 1, i);", replace: "if (false) markAnswer(statementAt + 1, i);" }] },
  { id: "AI1-M46", what: "backfill also before a «الحل» window (the given statement code is lost)", edits: [{ file: IDX, find: "if (!window && statementAt >= 0 && isSolutionLabel(b.type === \"heading\" ? b.text : b.title, ANSWER_FOLLOWS_LABELS)) markAnswer(statementAt + 1, i);", replace: "if (statementAt >= 0 && (window || isSolutionLabel(b.type === \"heading\" ? b.text : b.title, ANSWER_FOLLOWS_LABELS))) markAnswer(statementAt + 1, i);" }] },
  { id: "AI1-M47", what: "a «الحل» window is not a solution", edits: [{ file: IDX, find: "const SOLUTION_WINDOWS = new Set([\"ds-solution\"]);", replace: "const SOLUTION_WINDOWS = new Set([]);" }] },
  { id: "AI1-M48", what: "a solution section stops after its label (the blocks under it are indexed)", edits: [{ file: IDX, find: "    if (inSolution) { out.set(i, \"inSolutionSection\"); return; }\n", replace: "" }] },
  { id: "AI1-M49", what: "a solution section runs past the next heading", edits: [{ file: IDX, find: "    if (b.type === \"heading\") { inSolution = false; statementAt = -1; return; }", replace: "    if (b.type === \"heading\") { statementAt = -1; if (!inSolution) return; }" }] },
  { id: "AI1-M50", what: "labels match inside a word («الحلقة» excluded)", edits: [{ file: IDX, find: "labels.some(label => t === label || t.startsWith(label + \" \"))", replace: "labels.some(label => t.startsWith(label))" }] },
  { id: "AI1-M51", what: "the «فكرة الحل» label is forgotten", edits: [{ file: IDX, find: "\"فكره الحل\", ", replace: "" }] },
  { id: "AI1-M52", what: "an «مثال للحل» statement indexes its result and explanation", edits: [{ file: IDX, find: "    case \"example\": if (b.mode === \"practice\") return lines(b.title, b.prompt, ...(Array.isArray(b.steps) ? b.steps.map(plain) : []));\n", replace: "    case \"example\":\n" }] },
  { id: "AI1-M53", what: "the cache bound is dropped (an unknown course id is cached)", edits: [{ file: IDX, find: "  if (!KNOWN_COURSES.has(courseId)) return null;\n", replace: "" }] },
  { id: "AI1-M54", what: "«و» is stripped in the main term again («وحدة» meets «حد»)", edits: [{ file: TXT, find: "    if (p === \"و\" && !stripWaw) continue;\n", replace: "" }] },
  { id: "AI1-M55", what: "the 3-letter rule of «ان ين ون يه» is dropped («مكان» → «مك»)", edits: [{ file: TXT, find: "(LONG_STEM_SUFFIXES.has(s) ? 3 : 2)", replace: "2" }] },
  { id: "AI1-M56", what: "an article written apart with a tatweel is not a stop word", edits: [{ file: TXT, find: "  \"وال\", \"بال\", \"كال\", \"فال\", \"لل\",\n", replace: "" }] },
  { id: "AI1-M57", what: "(RF2) the «ما يُفحص في الحل» checklist is not a label (a solved writing question's answer is indexed)", edits: [{ file: IDX, find: "\"الاجابه علي\", \"ما يفحص في الحل\"];", replace: "\"الاجابه علي\"];" }] },
  { id: "AI1-M58", what: "(RF2) «الحلول» is not a label", edits: [{ file: IDX, find: "\"الحل\", \"الحلول\", \"جرب الحل\",", replace: "\"الحل\", \"جرب الحل\"," }] },
  { id: "AI1-M59", what: "(RF2) «الإجابة على …» is not a label", edits: [{ file: IDX, find: "\"خطه الحل\", \"الاجابه علي\", ", replace: "\"خطه الحل\", " }] },
  { id: "AI1-M60", what: "(RF2) «جرّب الحل» is not a label", edits: [{ file: IDX, find: "\"الحلول\", \"جرب الحل\", \"حل سؤال\"", replace: "\"الحلول\", \"حل سؤال\"" }] },
  { id: "AI1-M61", what: "(RF2) «خطة الحل» is not a label", edits: [{ file: IDX, find: "\"فكره الحل\", \"خطه الحل\", ", replace: "\"فكره الحل\", " }] },
  { id: "AI1-M62", what: "(RF2) a title ending «: الحل» («بجروت 2010: الحل») is not a label", edits: [{ file: IDX, find: "const endsWithSolutionLabel = text => typeof text === \"string\" &&", replace: "const endsWithSolutionLabel = text => false &&" }] },
  { id: "AI1-M63", what: "(RF2) a «✅ الحل:» line does not open the solution", edits: [{ file: IDX, find: "    if (opensSolution(b) || cut === 0) {", replace: "    if (opensSolution(b)) {" }] },
  { id: "AI1-M64", what: "(RF2) «✅ الحل:» after question text in one block is not cut (the block and what follows are indexed)", edits: [{ file: IDX, find: "    if (cut > 0) { out.set(i, \"inlineSolution\"); inSolution = true; statementAt = -1; }\n", replace: "" }] },
  { id: "AI1-M65", what: "(RF2) an inline-solution block is indexed whole (the text after «✅ الحل:» stays)", edits: [{ file: IDX, find: "const text = reason === \"inlineSolution\" ? clean(blockText(b).slice(0, solutionCut(blockText(b))))", replace: "const text = reason === \"inlineSolution\" ? blockText(b)" }] },
  { id: "AI1-M66", what: "(RF2, LOW-A) any label back-fills to the statement again («الحل» removes the given code)", edits: [{ file: IDX, find: "statementAt >= 0 && isSolutionLabel(b.type === \"heading\" ? b.text : b.title, ANSWER_FOLLOWS_LABELS)) markAnswer(", replace: "statementAt >= 0 && true) markAnswer(" }] },
  { id: "AI1-M67", what: "(RF2, LOW-A) the back-fill starts right after the statement (the given material is removed)", edits: [{ file: IDX, find: "    if (start >= 0) for (let j = start; j < to; j++)", replace: "    if (start >= 0) for (let j = from; j < to; j++)" }] },
  { id: "AI1-M68", what: "(RF2) the back-fill ignores the answer code (only from the first non-given block)", edits: [{ file: IDX, find: "    for (let j = to - 1; j >= from; j--) if (blocks[j]?.type === \"code\") { if (start < 0 || j < start) start = j; break; }\n", replace: "" }] },
  { id: "AI1-M69", what: "(RF2, LOW-A) a note on the question («في الكتاب:») is not given material", edits: [{ file: IDX, find: "\"interactive-diagram\", \"visual\", \"callout\"]);", replace: "\"interactive-diagram\", \"visual\"]);" }] },
  { id: "AI1-M70", what: "(RF2) a self-contained answer list («الحلول») swallows the teaching after it", edits: [{ file: IDX, find: "      inSolution = !isSolutionLabel(b.title, SELF_CONTAINED_LABELS); statementAt = -1;", replace: "      inSolution = true; statementAt = -1;" }] },
  { id: "AI1-M71", what: "(RF2) a new exercise statement does not end the solution before it", edits: [{ file: IDX, find: "    if (isExerciseStatement(b)) { inSolution = false; statementAt = i; return; }", replace: "    if (isExerciseStatement(b) && !inSolution) { statementAt = i; return; }" }] },
  { id: "AI1-M72", what: "(RF2) a solved question indexes its steps and what follows it", edits: [{ file: IDX, find: "    if (isSolvedQuestion(b)) { out.set(i, \"solvedQuestion\"); inSolution = true; statementAt = -1; return; }\n", replace: "" }] },
  { id: "AI1-M73", what: "(RF2) a «بجروت» page's solved examples are not solved questions", edits: [{ file: IDX, find: "solutionBlocks(own.map(i => blocks[i]), isSolutionLabel(page?.title, EXAM_PAGE_LABELS));", replace: "solutionBlocks(own.map(i => blocks[i]), false);" }] },
  { id: "AI1-M74", what: "(RF3, re-planted on the owner decision) «تمرين …» is a worked example (a solved exercise indexes its steps)", edits: [{ file: IDX, find: "const WORKED_EXAMPLE_LABELS = [\"مثال\"];", replace: "const WORKED_EXAMPLE_LABELS = [\"مثال\", \"تمرين\"];" }] },
  { id: "AI1-M75", what: "(RF2) a solved question's text is indexed whole (steps and result)", edits: [{ file: IDX, find: ": reason === \"solvedQuestion\" ? solvedQuestionText(b) :", replace: ": reason === \"solvedQuestion\" ? blockText(b) :" }] },
  { id: "AI1-M76", what: "(RF2, LOW-B) the book side reads words without «و» again (as loose terms)", edits: [{ file: IDX, find: "const terms = text => { const t = tokenize(text); return t.concat(looseTerms(t)); };", replace: "const terms = text => { const t = tokenize(text); return t.concat(looseTerms(t), wawCompanions(text).map(([, c]) => c)); };" }] },
  { id: "AI1-M77", what: "(RF2, LOW-B) the stem-length condition of the «و» companion is 2 («وحدات» → «حد»)", edits: [{ file: TXT, find: "const WAW_MIN_STEM = 3;", replace: "const WAW_MIN_STEM = 2;" }] },
  { id: "AI1-M78", what: "(RF2, LOW-B) the «و» companion is a strict term (full weight)", edits: [{ file: TXT, find: "    out.push([term, looseTerms([stem])[0]]);", replace: "    out.push([term, stem]);" }] },
  { id: "AI1-M79", what: "(RF2, LOW-B) the question's «و» companions are not searched", edits: [{ file: IDX, find: ".concat(wawCompanions(text).filter(([t]) => strict.includes(t)).map(([, c]) => c))", replace: "" }] },
  { id: "AI1-M80", what: "(RF3, owner decision) a solved example titled «مثال …» is a solved question too (the worked-example exception is dropped)", edits: [{ file: IDX, find: "(examPage || !isSolutionLabel(b.title, WORKED_EXAMPLE_LABELS))", replace: "(examPage || true)" }] },
  { id: "AI1-M81", what: "(RF3, owner decision) solved tasks off the exam pages are worked examples again («المهمة N», «تدريب …», «ابنِ …» index their steps)", edits: [{ file: IDX, find: "(examPage || !isSolutionLabel(b.title, WORKED_EXAMPLE_LABELS))", replace: "(examPage || isSolutionLabel(b.title, [\"تمرين\"]))" }] },
  { id: "AI1-M82", what: "(RF3) «حل البند» is not a solution label (an item's solution becomes a solved question with its prompt indexed)", edits: [{ file: IDX, find: "\"حل السؤال\", \"حل البند\", ", replace: "\"حل السؤال\", " }] },
  { id: "AI1-M83", what: "(RF3, LOW-D) a reveal right after an exercise is not excluded", edits: [{ file: IDX, find: "    if (isAnswerReveal(blocks, i)) { out.set(i, \"answerReveal\"); return; }\n", replace: "" }] },
  { id: "AI1-M84", what: "(RF3, LOW-D) every reveal after any block is an answer (teaching reveals are lost)", edits: [{ file: IDX, find: "&& i > 0 && isExercise(blocks[i - 1]);", replace: "&& i > 0;" }] },
  { id: "AI1-M85", what: "(RF3, LOW-D) a reveal is an answer only after a practice block (exercise statements, tables and exam items forgotten)", edits: [{ file: IDX, find: "(EXERCISE_BLOCKS.has(b.type) || isExerciseStatement(b));", replace: "b.type === \"practice\";" }] },
  { id: "AI1-M86", what: "(RF3, LOW-D) an exam item is not an exercise (its reveal is indexed)", edits: [{ file: IDX, find: "const EXERCISE_BLOCKS = new Set([\"practice\", \"practice-table\", \"exam-item\"]);", replace: "const EXERCISE_BLOCKS = new Set([\"practice\", \"practice-table\"]);" }] },
  { id: "AI1-M87", what: "(RF3) the statement field boost is off (STATEMENT_BOOST 1)", edits: [{ file: IDX, find: "const STATEMENT_BOOST = 2;", replace: "const STATEMENT_BOOST = 1;" }] },
  { id: "AI1-M88", what: "(RF3) every block is boosted as a statement", edits: [{ file: IDX, find: "    const statement = isExerciseStatement(b) || reason === \"solvedQuestion\";", replace: "    const statement = true;" }] },
  { id: "AI1-M89", what: "(RF3) a solved question's kept statement is not boosted", edits: [{ file: IDX, find: "    const statement = isExerciseStatement(b) || reason === \"solvedQuestion\";", replace: "    const statement = isExerciseStatement(b);" }] },
  { id: "AI1-M90", what: "(RF3) the pieces of a long statement are not boosted", edits: [{ file: IDX, find: "statement: statement ? piece : \"\" }", replace: "statement: \"\" }" }] },
  { id: "AI1-M91", what: "(RF3) a passage's whole text is boosted as soon as it holds a statement", edits: [{ file: IDX, find: "statement: buf.filter(([, st]) => st).map(([t]) => t).join(\"\\n\") });", replace: "statement: buf.some(([, st]) => st) ? buf.map(([t]) => t).join(\"\\n\") : \"\" });" }] },
  { id: "AI1-M92", what: "(RF3) the boost replaces the statement's body frequency instead of adding to it", edits: [{ file: IDX, find: "bodyTf.set(t, bodyTf.get(t) + (STATEMENT_BOOST - 1) * c);", replace: "bodyTf.set(t, (STATEMENT_BOOST - 1) * c);" }] },
  { id: "AI1-M93", what: "(RF3, LOW-F) the reviewer's N10, re-planted exactly: the «و» companion loses its loose mark (a full-weight term)", edits: [{ file: IDX, find: ".filter(([t]) => strict.includes(t)).map(([, c]) => c)", replace: ".filter(([t]) => strict.includes(t)).map(([, c]) => c.slice(1))" }] },
  { id: "AI1-M94", what: "(CF1) rule off (a note never joins past the target)", edits: [{ file: IDX, find: "    const note = explained && NOTE_BLOCKS.has(b.type) && size + text.length <= MAX_PASSAGE_CHARS;", replace: "    const note = false;" }] },
  { id: "AI1-M95", what: "(CF1) rule ignores the hard cap (a note joins past MAX)", edits: [{ file: IDX, find: "    const note = explained && NOTE_BLOCKS.has(b.type) && size + text.length <= MAX_PASSAGE_CHARS;", replace: "    const note = explained && NOTE_BLOCKS.has(b.type);" }] },
  { id: "AI1-M96", what: "(CF1) hard cap off by one (< MAX instead of <= MAX)", edits: [{ file: IDX, find: "    const note = explained && NOTE_BLOCKS.has(b.type) && size + text.length <= MAX_PASSAGE_CHARS;", replace: "    const note = explained && NOTE_BLOCKS.has(b.type) && size + text.length < MAX_PASSAGE_CHARS;" }] },
  { id: "AI1-M97", what: "(CF1) rule applied to non-note blocks (any block joins a run)", edits: [{ file: IDX, find: "    const note = explained && NOTE_BLOCKS.has(b.type) && size + text.length <= MAX_PASSAGE_CHARS;", replace: "    const note = explained && size + text.length <= MAX_PASSAGE_CHARS;" }] },
  { id: "AI1-M98", what: "(CF1) a non-note block does not end the run", edits: [{ file: IDX, find: "    explained = EXPLAINED_BLOCKS.has(b.type) || (explained && NOTE_BLOCKS.has(b.type));", replace: "    explained = EXPLAINED_BLOCKS.has(b.type) || explained;" }] },
  { id: "AI1-M99", what: "(CF1) the run survives a flush (state not reset at a passage boundary)", edits: [{ file: IDX, find: "    buf = []; first = null; explained = false;", replace: "    buf = []; first = null;" }] },
  { id: "AI1-M100", what: "(CF1) only the first note joins (round 1's rule, no run)", edits: [{ file: IDX, find: "    explained = EXPLAINED_BLOCKS.has(b.type) || (explained && NOTE_BLOCKS.has(b.type));", replace: "    explained = EXPLAINED_BLOCKS.has(b.type);" }] },
  { id: "AI1-M101", what: "(CF1) notes count as explained material (text after text joins)", edits: [{ file: IDX, find: "    explained = EXPLAINED_BLOCKS.has(b.type) || (explained && NOTE_BLOCKS.has(b.type));", replace: "    explained = EXPLAINED_BLOCKS.has(b.type) || NOTE_BLOCKS.has(b.type);" }] },
  { id: "AI1-M102", what: "(CF1) the run crosses a page boundary (packing state shared across pages, no end-of-page flush)", edits: [{ file: IDX, find: "function pagePassages(page, tally) {\n  const out = [];\n  let buf = [], first = null, explained = false;\n", replace: "let buf = [], first = null, explained = false;\nfunction pagePassages(page, tally) {\n  const out = [];\n" }, { file: IDX, find: "  flush();\n  return out;\n}\n", replace: "  return out;\n}\n" }] },
  { id: "AI1-M103", what: "(CF1) explained material widened to simulators (interactive-diagram)", edits: [{ file: IDX, find: "const EXPLAINED_BLOCKS = new Set([\"code\", \"table\", \"diagram\", \"visual\"]);", replace: "const EXPLAINED_BLOCKS = new Set([\"code\", \"table\", \"diagram\", \"visual\", \"interactive-diagram\"]);" }] },
  { id: "AI1-M104", what: "(CF1) notes widened to headings", edits: [{ file: IDX, find: "const NOTE_BLOCKS = new Set([\"text\", \"callout\"]);", replace: "const NOTE_BLOCKS = new Set([\"text\", \"callout\", \"heading\"]);" }] },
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
