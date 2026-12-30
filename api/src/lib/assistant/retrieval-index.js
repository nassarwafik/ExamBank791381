// AI1 (H7-1 of docs/enterprise-h7-ai-educational-assistant.md; design record docs/enterprise-assistant-retrieval-ai1.md) — the student
// assistant's RETRIEVAL INDEX: a deterministic keyword index over the learning books' module bodies (api/src/data/learning-content, the
// very files GET /api/learning-content serves after its entitlement check), and ONE pure search function over it.
//
// What it is NOT: it is not a route, it calls no provider, it reads no answer key (api/src/data/learning-check and the other
// server-only indexes are never opened), and it NEVER decides entitlement. `searchPassages` searches ONLY the (course, module) pairs its
// caller passes — the caller (the future H7-3 route) computes them with the same checks as the reader (classroomServing,
// classCanSeeLearningModule, classCourseDecision). A pair outside that scope never reaches a result, never contributes to a score, and
// never changes a ranking: the BM25 statistics (passage count, average length, document frequencies) are summed over the scoped modules
// only.
//
// The index is built per course, at the first question that scopes the course, from its module bodies on disk, and kept in this
// process's memory (no file is written, so nothing can be served as a static asset). Its serialised form would carry INDEX_FORMAT,
// which the build gate refuses in any public or built file (scripts/check-protected-assets.mjs, run by `npm run build` on public/ and
// dist/), together with any byte copy of a module body.
const fs = require("node:fs");
const path = require("node:path");
const { tokenize, looseTerms, wawCompanions, foldText } = require("./retrieval-text");

/** The indexed terms of a text: its strict terms and their loose companions (retrieval-text.js). */
const terms = text => { const t = tokenize(text); return t.concat(looseTerms(t)); };

const INDEX_FORMAT = "ASSISTANT_RETRIEVAL_INDEX_V1";
const DATA_DIR = path.join(__dirname, "../../data/learning-content");
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const isId = v => typeof v === "string" && ID.test(v);

/** Passage bounds (characters of the returned text). A block longer than MAX is cut at a sentence, else a word, boundary. */
const TARGET_PASSAGE_CHARS = 800;
const MAX_PASSAGE_CHARS = 1000;
/**
 * CF1 — notes stay with what they explain: a RUN of consecutive text or callout blocks (NOTE_BLOCKS) that directly follows a code,
 * table, diagram or visual block (EXPLAINED_BLOCKS) in the same passage stays in that passage even past TARGET, as long as the passage
 * stays within MAX. Hard cap: a note that would pass MAX starts a new passage and ends the run. Without it, a few characters added to
 * a code box or a table move a boundary and a note loses the words it explains. Structural (block types only), the same for every
 * page; chosen on the development questions only (docs/enterprise-assistant-retrieval-ai1.md §10).
 */
const EXPLAINED_BLOCKS = new Set(["code", "table", "diagram", "visual"]);
const NOTE_BLOCKS = new Set(["text", "callout"]);
/** Results: k defaults to 3 and is clamped to 1..MAX_K. */
const DEFAULT_K = 3;
const MAX_K = 10;
/** The query is bounded before it is read (characters, then distinct terms). */
const MAX_QUERY_CHARS = 500;
const MAX_QUERY_TERMS = 32;
/**
 * BM25F (Robertson, Zaragoza): two fields per passage, each with its own weight and length normalisation —
 *   body  = the passage text, with the text of a STATEMENT block counted STATEMENT_BOOST times (RF3, below);
 *   title = the page's title and keywords (the same for every passage of a page).
 *   score(passage) = Σ over query terms t of  w(t) · idf(t) · tf~ / (K1 + tf~),
 *   tf~ = Σ over fields f of weight_f · tf_f / (1 − b_f + b_f · length_f / average length_f),
 *   idf(t) = ln(1 + (N − df + 0.5) / (df + 0.5)), w(t) = 1 for a strict term and LOOSE_WEIGHT for a loose one.
 * N, df and the average lengths are those of the SCOPED modules. K1 and the body's b are the textbook BM25 values.
 */
const BM25_K1 = 1.2;
const FIELDS = { body: { weight: 1, b: 0.75 }, title: { weight: 2, b: 0.5 } };
/**
 * RF3 — the statement of a task counts STATEMENT_BOOST times in its passage's body (a field boost, as a heading would get in BM25F):
 * an exercise statement («مثال للحل», isExerciseStatement) and the kept statement of a solved question (reason "solvedQuestion").
 * Their solution steps are not indexed, so the statement is all that names the task; it is short, and counting it once lets a long
 * neighbouring passage that merely shares a word outrank it. The rule is structural (the block's type and mode), the same for every
 * course and question, and is applied when the passage is built, so a module's terms and statistics never depend on another module.
 * Chosen on the development questions only (docs/enterprise-assistant-retrieval-ai1.md, RF3).
 */
const STATEMENT_BOOST = 2;
/** A loose term (retrieval-text.js looseTerms) counts at this fraction of a strict one. */
const LOOSE_WEIGHT = 0.5;

/** Blocks that are exercises or launchers, never explanation: a book exercise's question is not a source to answer from. */
const SKIPPED_BLOCKS = new Set(["practice", "practice-table", "exam-item", "library-training"]);

/**
 * Owner decision (2026-12-26): SOLUTION content is never indexed — the assistant explains and points to the place in the book; the
 * student opens a solution in the reader. Solutions are recognised by the books' own structure, never by words in the body text:
 *   • a SOLUTION WINDOW: a guided block whose guidedType is "ds-solution" (the «الحل» window of an assignment page);
 *   • a block LABELLED as the solution: a heading's text, or another block's title, that begins with one of SOLUTION_LABELS
 *     («الحل المقترح», «تتبّع الحل: …», «فكرة الحل», «حل سؤال 2 — …», «حل البند 1», «الحلول», «الإجابة على …», the «ما يُفحص في الحل»
 *     checklist of a solved writing question) or ends with «: الحل» («بجروت 2010: الحل»);
 *   • a TEXT block that is the label itself («✅ الحل:»), or that carries the check-marked label «✅ الحل:» after its question
 *     text: the text before the mark stays, the rest does not (solutionCut);
 *   • the rest of a solution section, and the answer an exercise statement shows before its labelled trace or checklist
 *     (solutionBlocks);
 *   • a whole page titled as the solution of a numbered question (SOLUTION_PAGE_LABELS).
 * A REVISION page (`revision: true`, src/learning/content/types.ts) is not a source either: it is added material that restates what
 * another page of the course teaches, and the assistant points to the page that teaches it. A revision BLOCK (a question's level card,
 * its staged help) is skipped the same way.
 * An «مثال للحل» block (example, mode "practice") is an exercise STATEMENT by its type (src/learning/content/types.ts): it is
 * indexed — its title, prompt and parts (steps), never a result or an explanation. So is a SOLVED QUESTION. A solved example
 * (example, mode "solved") is a WORKED EXAMPLE of the lesson only when its title names it one (WORKED_EXAMPLE_LABELS: «مثال»,
 * «مثال محلول: …», «مثال 2: أجب») and it is not on an exam page (EXAM_PAGE_LABELS: «بجروت صيف 2010: …»). Any other solved example
 * is a solved question or task: «بجروت 2018», «تمرين ج», «الأسئلة والحلول», «المهمة 4», «تدريب …», «ابنِ …», «ب. ابنِ …»
 * (owner decisions 2026-12-26). Its title and prompt are the question and are indexed; its steps, its result and what follows it
 * up to the next heading or exercise are the published solution.
 * A REVEAL window (guided, "reveal") right after an exercise block (a practice question, a practice table, an exam item or an
 * «مثال للحل» statement) reveals that exercise's answer («تحقّق من إجاباتك: لماذا؟»): it is solution content too (answerReveal).
 * A reveal elsewhere («نحلّ معًا» after the lesson's text or code) is a worked example and stays.
 * Explanations, headings, worked examples outside a solution section and every exercise statement stay.
 */
const SOLUTION_WINDOWS = new Set(["ds-solution"]);
const SOLUTION_LABELS = ["الحل", "الحلول", "جرب الحل", "حل سؤال", "حل السؤال", "حل البند", "حل المهمه", "تتبع الحل", "فكره الحل", "خطه الحل", "الاجابه علي", "ما يفحص في الحل"];
/** Labels after which the blocks back to the exercise statement are its ANSWER (answerBeforeLabel): the trace of a solution and
 *  the checklist of a solved writing question come after the answer code. Not «الحل» itself: on a solved TRACING page «الحل»
 *  follows the question's own given code, which stays. */
const ANSWER_FOLLOWS_LABELS = ["تتبع الحل", "ما يفحص في الحل"];
/** Labels of a block that is a complete answer list by itself («الحلول: 1) … 5) …», «الإجابة على الأمثلة الأربعة: …»): the block
 *  is excluded, and the teaching after it is not a solution section. */
const SELF_CONTAINED_LABELS = ["الحلول", "الاجابه علي"];
/** Blocks that can be the GIVEN material of an exercise (its code, table, figure, or a note on the question such as «في الكتاب:»),
 *  shown right after the statement. */
const GIVEN_TYPES = new Set(["code", "table", "diagram", "interactive-diagram", "visual", "callout"]);
/** A solved example is a worked example only when its title begins with one of these, and it is not on a page titled with one
 *  of EXAM_PAGE_LABELS; every other solved example is a solved question (whole words: «مثالان» is not «مثال»). */
const WORKED_EXAMPLE_LABELS = ["مثال"];
const EXAM_PAGE_LABELS = ["بجروت"];
/** Blocks that draw a machine or a figure: one whose title begins with the title of an exercise solved in a window earlier on the page
 *  draws that exercise's solution (solvedDrawing), wherever it stands after the window. */
const DRAWING_BLOCKS = new Set(["simulation", "visual", "diagram", "interactive-diagram"]);
/** Blocks that are an exercise the learner answers: a reveal window right after one is its answer. */
const EXERCISE_BLOCKS = new Set(["practice", "practice-table", "exam-item"]);
/** The indexed text of a solved question: its statement only. */
const solvedQuestionText = b => lines(b.title, b.prompt);
/** A PAGE whose title labels it as the solution of a numbered question («حلّ السؤال 7 ب: الأوتومات») is solution content whole.
 *  Only the question form: a teaching page titled «الحل: البارامتر» (the remedy, not an answer) is not a solution page. */
const SOLUTION_PAGE_LABELS = ["حل سؤال", "حل السؤال"];
const labelWords = text => (typeof text === "string" ? foldText(text).replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim() : "");
/** True when a heading's text or a block's title begins with a solution label (whole words: «الحلقة» is not «الحل»). */
function isSolutionLabel(text, labels = SOLUTION_LABELS) {
  const t = labelWords(text);
  return labels.some(label => t === label || t.startsWith(label + " "));
}
/** True when a title ENDS with the label after a colon («بجروت 2010: الحل»; not «… تفتح نافذة الحل», which has no colon). */
const endsWithSolutionLabel = text => typeof text === "string" && /[:：]\s*الحل\s*$/.test(text.replace(/[\u064B-\u0652\u0640]/g, "").trim());
const CHECK_MARK = "\u2705";
/**
 * Where a text block's solution begins: 0 when the block IS a label line («✅ الحل:», «الحل:») or starts with the check-marked
 * label, the index of the check mark when «✅ الحل:» follows question text inside the block, −1 when the block has none. A label in
 * mid-sentence without the check mark («… جذر واحد. الحل: الجذر هو الجدول») is teaching prose and is not cut.
 */
function solutionCut(text) {
  if (typeof text !== "string" || !text) return -1;
  if (SOLUTION_LABELS.includes(labelWords(text))) return 0;
  for (let i = text.indexOf(CHECK_MARK); i >= 0; i = text.indexOf(CHECK_MARK, i + 1)) if (isSolutionLabel(text.slice(i))) return i;
  return -1;
}
/** True when a block opens a solution section (it is itself solution content). */
const opensSolution = b => (b.type === "guided" && SOLUTION_WINDOWS.has(b.guidedType))
  || isSolutionLabel(b.type === "heading" ? b.text : b.title) || endsWithSolutionLabel(b.type === "heading" ? b.text : b.title);
const isExerciseStatement = b => b.type === "example" && b.mode === "practice";
const isExercise = b => !!b && typeof b === "object" && (EXERCISE_BLOCKS.has(b.type) || isExerciseStatement(b));
const isAnswerReveal = (blocks, i) => blocks[i].type === "guided" && blocks[i].guidedType === "reveal" && i > 0 && isExercise(blocks[i - 1]);

const clean = s => s.replace(/[ \t\u00A0]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
/** The plain text of a span array, a string, or an object with `text` (the books' rich-text shapes). Markdown markers are dropped. */
function plain(x) {
  if (typeof x === "string") return x.replace(/\*\*|`/g, "");
  if (Array.isArray(x)) return x.map(plain).join("");
  if (x && typeof x === "object" && "text" in x) return plain(x.text);
  return "";
}
const lines = (...parts) => clean(parts.map(p => (typeof p === "string" ? p : plain(p))).filter(Boolean).join("\n"));

/** The readable text of one block (never its `config`: simulators, labs and drawings contribute their title, description and fallback). */
function blockText(b) {
  if (!b || typeof b !== "object" || SKIPPED_BLOCKS.has(b.type)) return "";
  switch (b.type) {
    case "heading": return lines(b.text);
    case "text": return lines(b.spans);
    case "callout": return lines(b.title ? plain(b.title) + ":" : "", b.spans);
    case "list": return lines(b.title, ...(Array.isArray(b.items) ? b.items.map(i => [plain(i?.term), plain(i?.text)].filter(Boolean).join(": ")) : []));
    case "table": return lines(b.caption, Array.isArray(b.headers) ? b.headers.map(plain).join(" | ") : "",
      ...(Array.isArray(b.rows) ? b.rows.map(r => (Array.isArray(r) ? r.map(plain).join(" | ") : plain(r))) : []));
    // An «مثال للحل» (mode "practice") is a statement: its parts, never a result or an explanation.
    case "example": if (b.mode === "practice") return lines(b.title, b.prompt, ...(Array.isArray(b.steps) ? b.steps.map(plain) : []));
      return lines(b.title, b.prompt, ...(Array.isArray(b.steps) ? b.steps.map(plain) : []), b.result, b.explanation);
    case "guided": return lines(b.title, b.prompt, ...(Array.isArray(b.steps) ? b.steps.map(plain) : []), b.result, b.explanation);
    case "code": return typeof b.code === "string" ? b.code.replace(/[ \t]+$/gm, "").trim() : "";
    case "unit-opener": return lines([b.unitLabel, b.title].filter(Boolean).join(": "), b.subtitle, b.goal);
    case "visual": return lines(b.title, b.alt, b.caption);
    case "diagram": return lines(b.alt, b.caption);
    // DS4 — the fallback of a recorded trace is its number of steps and its output: it explains nothing, its title and description do.
    case "simulation": return lines(b.title, b.description, b.simulationType === "ds-trace" ? "" : b.fallback?.text);
    default: return lines(b.title, b.description, b.fallback?.text);
  }
}

/** Cut a long text into pieces of at most `max` characters, at a line / sentence end, else a space, else hard. */
function splitLong(text, max) {
  const out = [];
  let rest = text;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = Math.max(head.lastIndexOf("\n"), head.lastIndexOf(". "), head.lastIndexOf("؟"), head.lastIndexOf("! "), head.lastIndexOf("، "));
    if (cut < max * 0.4) cut = head.lastIndexOf(" ");
    if (cut < max * 0.4) cut = max - 1;
    out.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) out.push(rest);
  return out.filter(Boolean);
}

/**
 * The solution blocks of a page (owner decision 2026-12-26, see SOLUTION_LABELS): a Map block index → reason. A solution window, a
 * solution-labelled block or a label line («✅ الحل:») opens a solution section that runs to the next heading or exercise statement
 * (a self-contained answer list, «الحلول: …», closes at once). An exercise statement («مثال للحل») followed by a trace of its
 * solution or by the «ما يُفحص في الحل» checklist: the blocks between the two from the answer on are the exercise's published
 * answer (a solved writing question shows its answer code before them; ANSWER_FOLLOWS_LABELS, markAnswer); the question's given
 * code, table or figure right after the statement stays. Not before «الحل» itself nor a solution WINDOW: on a solved tracing page
 * «الحل» follows the question's given code, and a window holds its whole solution. `examPage`: the page is an exam page
 * (EXAM_PAGE_LABELS), whose every solved example is a solved question. Reasons: solutionWindow, solutionLabel, inSolutionSection,
 * answerBeforeLabel, answerReveal, solvedDrawing (a drawing titled with the title of an exercise solved in a window earlier on the
 * page: the window's solution drawn, wherever it stands after it); inlineSolution and solvedQuestion mark a block that keeps its
 * question part (pagePassages).
 */
function solutionBlocks(blocks, examPage = false) {
  const out = new Map();
  const isSolvedQuestion = b => b.type === "example" && b.mode === "solved" && (examPage || !isSolutionLabel(b.title, WORKED_EXAMPLE_LABELS));
  let inSolution = false, statementAt = -1;
  // The titles (labelWords) of the exercises solved in a window so far on this page.
  const solvedInWindow = [];
  // The answer between an exercise statement and the trace / checklist that follows it: from the first block that is not given
  // material (the explanation of the answer), or from the last code block (the answer code), whichever comes first. Code, a table
  // or a figure shown right after the statement and before either is the question's given material and stays.
  const markAnswer = (from, to) => {
    let start = -1;
    for (let j = from; j < to; j++) if (blocks[j] && !GIVEN_TYPES.has(blocks[j].type)) { start = j; break; }
    for (let j = to - 1; j >= from; j--) if (blocks[j]?.type === "code") { if (start < 0 || j < start) start = j; break; }
    if (start >= 0) for (let j = start; j < to; j++) if (!out.has(j)) out.set(j, "answerBeforeLabel");
  };
  blocks.forEach((b, i) => {
    if (!b || typeof b !== "object") return;
    const cut = b.type === "text" ? solutionCut(blockText(b)) : -1;
    if (opensSolution(b) || cut === 0) {
      const window = b.type === "guided" && SOLUTION_WINDOWS.has(b.guidedType);
      out.set(i, window ? "solutionWindow" : "solutionLabel");
      if (window && statementAt >= 0 && labelWords(blocks[statementAt].title)) solvedInWindow.push(labelWords(blocks[statementAt].title));
      // A window holds its whole solution (what precedes it on an assignment page is the statement); a trace or a checklist
      // follows its answer.
      if (!window && statementAt >= 0 && isSolutionLabel(b.type === "heading" ? b.text : b.title, ANSWER_FOLLOWS_LABELS)) markAnswer(statementAt + 1, i);
      inSolution = !isSolutionLabel(b.title, SELF_CONTAINED_LABELS); statementAt = -1;
      return;
    }
    // The machine or figure of an exercise solved in a window, drawn after the window (owner decision 2026-12-26: it never comes before it).
    if (DRAWING_BLOCKS.has(b.type) && solvedInWindow.length && isSolutionLabel(b.title, solvedInWindow)) { out.set(i, "solvedDrawing"); return; }
    if (b.type === "heading") { inSolution = false; statementAt = -1; return; }
    // A reveal window right after an exercise is that exercise's answer.
    if (isAnswerReveal(blocks, i)) { out.set(i, "answerReveal"); return; }
    // A new exercise statement ends the solution before it (the next exercise begins).
    if (isExerciseStatement(b)) { inSolution = false; statementAt = i; return; }
    // A solved question: its statement stays (pagePassages), its solution and what follows it do not.
    if (isSolvedQuestion(b)) { out.set(i, "solvedQuestion"); inSolution = true; statementAt = -1; return; }
    if (inSolution) { out.set(i, "inSolutionSection"); return; }
    // «✅ الحل:» after the question text inside one text block: the block keeps its question (pagePassages cuts it).
    if (cut > 0) { out.set(i, "inlineSolution"); inSolution = true; statementAt = -1; }
  });
  return out;
}

/** The solution blocks of a whole page: every block of a solution page (SOLUTION_PAGE_LABELS), else solutionBlocks. */
function pageSolutionBlocks(page) {
  const blocks = Array.isArray(page?.blocks) ? page.blocks : [];
  if (isSolutionLabel(page?.title, SOLUTION_PAGE_LABELS)) return new Map(blocks.map((_, i) => [i, "solutionPage"]));
  // A revision block (added beside the page's own material, never a source) neither opens, continues, closes nor separates a solution:
  // the page's own blocks are read as if it were not there (NET2).
  const own = blocks.map((_, i) => i).filter(i => blocks[i]?.revision !== true);
  const found = solutionBlocks(own.map(i => blocks[i]), isSolutionLabel(page?.title, EXAM_PAGE_LABELS));
  return new Map([...found].map(([i, reason]) => [own[i], reason]));
}

/**
 * DS3 — a WRITTEN EXERCISE (docs/enterprise-ds3-exercise-bank.md): the blocks between a heading and a solution window that offers staged
 * hints. The heading (the exercise's name) is indexed, so the assistant can point to its place; the statement, its given / wanted
 * table, its signature and its drawing are not: they explain nothing and are no source to answer from, as the questions of a practice
 * block (SKIPPED_BLOCKS), and an exercise bank would fill the index with them. Structural, the same for every course.
 * DS4 — nor is the CARD of an exam question (a table headed «بطاقة السؤال»: source, skills, level, pages to review): it is about the
 * question, and the page's own title and keywords already name it.
 */
const isHintedWindow = b => b?.type === "guided" && SOLUTION_WINDOWS.has(b.guidedType) && Array.isArray(b.config?.hints) && b.config.hints.length > 0;
function writtenExercises(blocks) {
  const out = new Set();
  blocks.forEach((w, at) => {
    if (w?.type === "table" && Array.isArray(w.headers) && labelWords(plain(w.headers[0])) === "بطاقه السؤال") out.add(at);
    if (!isHintedWindow(w)) return;
    for (let i = at - 1; i >= 0 && blocks[i]?.type !== "heading" && blocks[i]?.type !== "guided" && !isExercise(blocks[i]); i--) out.add(i);
  });
  return out;
}

/**
 * The passages of one page: its blocks in reading order, grouped into passages of about TARGET characters (never more than MAX; a run
 * of notes right after a code, table, diagram or visual block stays in its passage, EXPLAINED_BLOCKS). A
 * passage's id is "<courseId>/<pageId>/<first block id>" (a cut block's later pieces add "~2", "~3"…), stable while the book is.
 * Solution blocks (solutionBlocks, or the whole page when its title labels it a solution page) are never indexed; `tally`, when
 * given, counts them by reason.
 */
function pagePassages(page, tally) {
  const out = [];
  let buf = [], first = null, explained = false;
  // A passage carries its text and, apart, the text of its statement blocks (STATEMENT_BOOST); `statement` is never returned to a caller.
  const flush = () => {
    if (buf.length) out.push({ blockId: first, text: buf.map(([t]) => t).join("\n"), statement: buf.filter(([, st]) => st).map(([t]) => t).join("\n") });
    buf = []; first = null; explained = false;
  };
  const blocks = Array.isArray(page.blocks) ? page.blocks : [];
  const solution = pageSolutionBlocks(page), written = writtenExercises(blocks);
  for (const [i, b] of blocks.entries()) {
    if (written.has(i)) continue;
    const reason = solution.get(i);
    if (reason && tally && blockText(b)) tally[reason] = (tally[reason] || 0) + 1;
    // A block that keeps its question and loses its solution: the text before «✅ الحل:», a solved question's statement.
    const text = reason === "inlineSolution" ? clean(blockText(b).slice(0, solutionCut(blockText(b))))
      : reason === "solvedQuestion" ? solvedQuestionText(b) : reason ? "" : blockText(b);
    if (!text || typeof b.id !== "string" || b.revision === true) continue;
    const statement = isExerciseStatement(b) || reason === "solvedQuestion";
    if (text.length > MAX_PASSAGE_CHARS) {
      flush();
      splitLong(text, MAX_PASSAGE_CHARS).forEach((piece, i) => out.push({ blockId: i ? b.id + "~" + (i + 1) : b.id, text: piece, statement: statement ? piece : "" }));
      continue;
    }
    const size = buf.reduce((n, [t]) => n + t.length + 1, 0);
    // `explained`: the passage ends with explained material or with a run of notes right after it.
    const note = explained && NOTE_BLOCKS.has(b.type) && size + text.length <= MAX_PASSAGE_CHARS;
    if (buf.length && size + text.length > TARGET_PASSAGE_CHARS && !note) flush();
    if (!buf.length) first = b.id;
    buf.push([text, statement]);
    explained = EXPLAINED_BLOCKS.has(b.type) || (explained && NOTE_BLOCKS.has(b.type));
  }
  flush();
  return out;
}

/** The module body files of ONE course of the book data: [{ courseId, moduleId, module }], sorted; [] for a course the data lacks. */
function readCourseModules(dataDir, courseId) {
  const out = [];
  if (!isId(courseId)) return out;
  const dir = path.join(dataDir, courseId);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return out;
  for (const file of fs.readdirSync(dir).sort()) {
    const moduleId = file.endsWith(".json") ? file.slice(0, -5) : "";
    if (!ID.test(moduleId)) continue;
    const module = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    if (module && module.id === moduleId && Array.isArray(module.lessons)) out.push({ courseId, moduleId, module });
  }
  return out;
}

/** The course ids of the book data, sorted. */
function courseIds(dataDir = DATA_DIR) {
  return fs.readdirSync(dataDir).filter(c => ID.test(c) && fs.statSync(path.join(dataDir, c)).isDirectory()).sort();
}

/** Every module body file of the book data: [{ courseId, moduleId, module }], in a fixed (sorted) order. */
function readModules(dataDir = DATA_DIR) {
  return courseIds(dataDir).flatMap(c => readCourseModules(dataDir, c));
}

const counts = terms => { const m = new Map(); for (const t of terms) m.set(t, (m.get(t) || 0) + 1); return m; };
const sum = m => { let n = 0; for (const c of m.values()) n += c; return n; };

/**
 * Build the index from module bodies ([{ courseId, moduleId, module }]). Pure: the same input gives the same index.
 *   passages[i]  { id, courseId, moduleId, lessonId, pageId, blockId, moduleTitle, lessonTitle, pageTitle, source, text, bodyLength, titleLength }
 *   postings     term → [[passageIndex, tf in body, tf in title], …] (passage order)
 *   modules      "courseId/moduleId" → { passages, bodyLength, titleLength, df: Map(term → passages containing it) }
 */
function buildIndex(moduleBodies) {
  const passages = [];
  const postings = new Map();
  const modules = new Map();
  const ids = new Set();
  for (const { courseId, moduleId, module } of moduleBodies) {
    const key = courseId + "/" + moduleId;
    const stats = { passages: 0, bodyLength: 0, titleLength: 0, df: new Map() };
    modules.set(key, stats);
    for (const lesson of module.lessons) {
      for (const page of (lesson && Array.isArray(lesson.pages) ? lesson.pages : [])) {
        if (!page || typeof page.id !== "string" || page.revision === true) continue;
        const titleTf = counts(terms([page.title, ...(Array.isArray(page.keywords) ? page.keywords : [])].filter(t => typeof t === "string").join(" ")));
        const titleLength = sum(titleTf);
        for (const p of pagePassages(page)) {
          let id = courseId + "/" + page.id + "/" + p.blockId;
          for (let n = 2; ids.has(id); n++) id = courseId + "/" + page.id + "/" + p.blockId + "#" + n;
          ids.add(id);
          const bodyTf = counts(terms(p.text));
          for (const [t, c] of counts(terms(p.statement))) bodyTf.set(t, bodyTf.get(t) + (STATEMENT_BOOST - 1) * c);
          const index = passages.length;
          passages.push({
            id, courseId, moduleId, lessonId: lesson.id, pageId: page.id, blockId: p.blockId,
            moduleTitle: module.title, lessonTitle: lesson.title, pageTitle: page.title,
            source: page.source && typeof page.source === "object" ? { pdfPageStart: page.source.pdfPageStart ?? null, printedPage: page.source.printedPage ?? null } : null,
            text: p.text, bodyLength: sum(bodyTf), titleLength,
          });
          stats.passages += 1;
          stats.bodyLength += passages[index].bodyLength;
          stats.titleLength += titleLength;
          for (const t of new Set([...bodyTf.keys(), ...titleTf.keys()])) {
            if (!postings.has(t)) postings.set(t, []);
            postings.get(t).push([index, bodyTf.get(t) || 0, titleTf.get(t) || 0]);
            stats.df.set(t, (stats.df.get(t) || 0) + 1);
          }
        }
      }
    }
  }
  return { format: INDEX_FORMAT, passages, postings, modules };
}

const CACHE = new Map();
let KNOWN_COURSES = null;
/**
 * The index of ONE deployed course, built from its module bodies at the first question that scopes it and kept for the life of the
 * process (null for a course the data lacks). A cold process therefore reads only the courses its questions reach. The cache is
 * BOUNDED by the deployed courses: an id that is not one of them (listed once, at the first question) is answered null without a
 * file-system probe and is never stored, so unknown ids cannot grow it.
 */
function courseIndex(courseId) {
  if (!isId(courseId)) return null;
  if (!KNOWN_COURSES) KNOWN_COURSES = new Set(courseIds());
  if (!KNOWN_COURSES.has(courseId)) return null;
  if (!CACHE.has(courseId)) {
    const bodies = readCourseModules(DATA_DIR, courseId);
    CACHE.set(courseId, bodies.length ? buildIndex(bodies) : null);
  }
  return CACHE.get(courseId);
}
/** How many course indexes this process holds (for the cache-bound test). */
const cachedCourseCount = () => CACHE.size;

/**
 * The scope as a Set of "courseId/moduleId", or null when it is malformed (then nothing is searched: fail closed). The caller passes
 * [{ courseId, moduleIds: [moduleId, …] }, …] — explicit module ids, because a student's entitlement is per module (a class sees only
 * the modules its teacher published). A bare course id, "all", or an invalid id is refused.
 */
function scopeKeys(scope) {
  if (!Array.isArray(scope)) return null;
  const keys = new Set();
  for (const entry of scope) {
    if (!entry || typeof entry !== "object" || !isId(entry.courseId) || !Array.isArray(entry.moduleIds)) return null;
    for (const m of entry.moduleIds) { if (!isId(m)) return null; keys.add(entry.courseId + "/" + m); }
  }
  return keys;
}

/**
 * The top-k passages for a question, searched ONLY within `scope` (see scopeKeys). Returns [] for an empty question, a malformed scope
 * or no match. Each result: { passageId, courseId, moduleId, lessonId, pageId, blockId, moduleTitle, lessonTitle, pageTitle, source,
 * text (≤ MAX_PASSAGE_CHARS), score }. Ranking: BM25F over the scoped modules, ties by course id then reading order. Deterministic.
 * `options.k`: how many (default DEFAULT_K, clamped to 1..MAX_K). `options.courseIndex`: courseId → index (tests; default: the
 * deployed books, courseIndex above).
 */
function searchPassages(query, scope, options = {}) {
  const keys = scopeKeys(scope);
  if (!keys || !keys.size || typeof query !== "string") return [];
  const k = Math.min(MAX_K, Math.max(1, Number.isInteger(options.k) ? options.k : DEFAULT_K));
  const text = query.slice(0, MAX_QUERY_CHARS);
  const strict = [...new Set(tokenize(text))].slice(0, MAX_QUERY_TERMS);
  if (!strict.length) return [];
  // The loose terms: each strict term's, and the «و» companion of a question word whose term is among the strict ones.
  const queryTerms = strict.concat([...new Set(looseTerms(strict).concat(wawCompanions(text).filter(([t]) => strict.includes(t)).map(([, c]) => c)))]);
  const indexOf = typeof options.courseIndex === "function" ? options.courseIndex : courseIndex;
  // The scoped courses' indexes and the collection statistics of the scoped modules only.
  const indexes = [];
  let n = 0, bodyTotal = 0, titleTotal = 0;
  const scoped = [];
  for (const courseId of [...new Set([...keys].map(key => key.slice(0, key.indexOf("/"))))].sort()) {
    const index = indexOf(courseId);
    if (!index || index.format !== INDEX_FORMAT) continue;
    indexes.push(index);
    for (const [key, s] of index.modules) if (keys.has(key)) { n += s.passages; bodyTotal += s.bodyLength; titleTotal += s.titleLength; scoped.push(s); }
  }
  if (!n) return [];
  const avgBody = bodyTotal / n || 1, avgTitle = titleTotal / n || 1;
  const { body, title } = FIELDS;
  const hits = [];
  for (const index of indexes) {
    const scores = new Map();
    for (const t of queryTerms) {
      const list = index.postings.get(t);
      if (!list) continue;
      let df = 0;
      for (const s of scoped) df += s.df.get(t) || 0;
      if (!df) continue;
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      for (const [i, tfBody, tfTitle] of list) {
        const p = index.passages[i];
        if (!keys.has(p.courseId + "/" + p.moduleId)) continue;
        const tf = body.weight * tfBody / (1 - body.b + body.b * p.bodyLength / avgBody)
          + title.weight * tfTitle / (1 - title.b + title.b * p.titleLength / avgTitle);
        scores.set(i, (scores.get(i) || 0) + (t[0] === "~" ? LOOSE_WEIGHT : 1) * idf * tf / (BM25_K1 + tf));
      }
    }
    for (const [i, score] of scores) hits.push({ p: index.passages[i], i, score });
  }
  hits.sort((a, b) => b.score - a.score || (a.p.courseId < b.p.courseId ? -1 : a.p.courseId > b.p.courseId ? 1 : a.i - b.i));
  return hits.slice(0, k).map(({ p, score }) => ({
    passageId: p.id, courseId: p.courseId, moduleId: p.moduleId, lessonId: p.lessonId, pageId: p.pageId, blockId: p.blockId,
    moduleTitle: p.moduleTitle, lessonTitle: p.lessonTitle, pageTitle: p.pageTitle, source: p.source,
    text: p.text.slice(0, MAX_PASSAGE_CHARS), score: Math.round(score * 1e6) / 1e6,
  }));
}

/** Size facts of one index (for the size budget): passages, distinct terms, postings, passage text bytes, a compact serialised size. */
function indexStats(index) {
  let postings = 0;
  for (const list of index.postings.values()) postings += list.length;
  const textBytes = index.passages.reduce((n, p) => n + Buffer.byteLength(p.text, "utf8"), 0);
  const serialisedBytes = Buffer.byteLength(JSON.stringify({ format: index.format, passages: index.passages, postings: [...index.postings] }), "utf8");
  return { passages: index.passages.length, terms: index.postings.size, postings, textBytes, serialisedBytes, modules: index.modules.size };
}

module.exports = {
  INDEX_FORMAT, DATA_DIR, TARGET_PASSAGE_CHARS, EXPLAINED_BLOCKS, NOTE_BLOCKS, SOLUTION_LABELS, SOLUTION_PAGE_LABELS, ANSWER_FOLLOWS_LABELS, SELF_CONTAINED_LABELS, WORKED_EXAMPLE_LABELS, EXAM_PAGE_LABELS, EXERCISE_BLOCKS, STATEMENT_BOOST, isSolutionLabel, solutionCut, MAX_PASSAGE_CHARS, DEFAULT_K, MAX_K, MAX_QUERY_CHARS, MAX_QUERY_TERMS,
  blockText, pagePassages, solutionBlocks, pageSolutionBlocks, readModules, readCourseModules, courseIds, buildIndex, courseIndex, cachedCourseCount, searchPassages, scopeKeys,
  indexStats,
};
