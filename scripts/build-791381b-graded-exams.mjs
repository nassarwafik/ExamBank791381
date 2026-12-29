#!/usr/bin/env node
// BGB-G1 (docs/enterprise-bagrut-practice-exams-791381b.md §11) — builds the GRADED version of the two practice exams of the book
// «791381 حلول امتحانات بجروت» (791381b, modules m10 and m11): two ready exams of the Exam Library, BG791381-01 and BG791381-02, which a
// teacher assigns to a class in one step (the server freezes the item, keys included, into the assignment; the time limit is the
// assignment's own) or opens in the structured builder. The owner asked for it (2026-12-15: «أضف نسخة بعلامة للامتحانين التدريبيين»),
// which D4 of docs/enterprise-bagrut-exam-books.md reserves to the owner. The practice exams in the book stay as they are.
//   node scripts/build-791381b-graded-exams.mjs
//
// Source: the book's own build (scripts/build-bagrut-course.mjs → buildCourse, the blocks with their ids): every `practice` block of
// the two exams' question sections, in reading order. Each becomes the platform type that asks the same thing, its key the book's key
// (the mapping of AUTO-A14, scripts/build-899271-automata-theory.mjs):
//   multipleChoice → multipleChoice · trueFalse → trueFalse · shortInput → shortAnswer (an answer that is not the key exactly goes to the
//   teacher's review, never to zero) · classify → categorization@1 · matching (drop-down lists) → matching · ordering → ordering ·
//   wordBank → wordBank.
// What the page gives the question goes with it: the page's own text (a topology's lead, «حدّدوا … صحيح أو غير صحيح») opens the text of
// each of its questions, and the page's drawing — the Bagrut exam's protected image, or the network drawing the solver added (BGB-D1) —
// is the image of the first question after it. The network-lab exercises («جرّب في المختبر») stay in the book: the exam engine has no
// grader for them.
// Gates (the build writes nothing if one fails): every node passes the shared validator, every item the server's finalization, every
// image exists under its own sha256. The API's grader gives the key full marks and a wrong answer less (api/tests/bagrut-graded-791381b
// .test.js).
// Output: api/src/data/exam-library/items/BG791381-0N.json, their catalog entries (other sources' entries kept as they are, ours in
// place of their predecessors), and the items' images under api/src/data/content-assets/exam-library/BG791381-0N/ (protected, served
// only through a signed URL). Pure JavaScript, deterministic (regenerating changes no byte). Exit 0 when every item passes, 1 otherwise.
import { readFileSync, writeFileSync, readdirSync, existsSync, rmSync, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCourse, imageDir } from "./build-bagrut-course.mjs";
import { COURSE, UNITS } from "./bagrut-course/791381b/index.mjs";

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const LIBRARY_DIR = join(ROOT, "api", "src", "data", "exam-library");
export const ASSETS_DIR = join(ROOT, "api", "src", "data", "content-assets", "exam-library");
/** The images of the network drawings (BGB-D1) as the reader draws them: captured once from the trusted SVG (light theme, 2×). */
export const DRAWINGS_DIR = join(ROOT, "scripts", "bagrut-course", "791381b", "drawings");
export const REPOSITORY = "791381b-graded";
export const CATEGORY = "bagrut-791381b";
export const BUILT_AT = "2026-12-15T00:00:00.000Z";
/** Marks (as AUTO-A14): a single choice or a single answer 1; a question of several parts (graded part by part) 2. */
export const MARKS = Object.freeze({ multipleChoice: 1, trueFalse: 1, shortAnswer: 1, categorization: 2, matching: 2, ordering: 2, wordBank: 2 });
const { validateQuestionTypeNode } = require("../api/src/lib/shared-finalization/questionTypeValidation.js");
require("../api/src/lib/question-type-graders.js");
const { evaluateExamFinalization } = require("../api/src/lib/shared-finalization/examFinalization.js");

/** The two practice exams: the book's module, and the library item built from it. */
export const EXAMS = Object.freeze([
  Object.freeze({ n: 1, module: "m10", source: "scripts/bagrut-course/791381b/p1.mjs", minutes: 90 }),
  Object.freeze({ n: 2, module: "m11", source: "scripts/bagrut-course/791381b/p2.mjs", minutes: 90 }),
]);
/** Images of an earlier edition of an item. An exam already assigned was frozen with their paths, so they stay served when a drawing is replaced. */
export const EARLIER_IMAGES = Object.freeze({ "BG791381-01": ["b214df068642a8fb.png"], "BG791381-02": ["9f151c2eb079de58.png"] });
export const itemId = n => "BG791381-" + String(n).padStart(2, "0");
export const questionId = (n, i) => `${itemId(n)}-Q${String(i + 1).padStart(2, "0")}`;

const sha16 = buf => createHash("sha256").update(buf).digest("hex").slice(0, 16);
const textOf = b => (b.spans ?? []).map(s => s.text).join("");
/** A choice as the exam shows it: the book's letter («أ. ») is the exam's own numbering, not the choice's text. */
export const choiceText = t => t.replace(/^(?:أ|ب|ج|د|هـ|و)\. /, "");
/** The book's practice tells how to answer on ITS page («اضغط فراغًا، ثم الكلمة التي تلائمه»); the exam's form says it itself. */
export const promptText = t => t.replace(/: اضغط فراغًا، ثم الكلمة التي تلائمه\./, ".");
/** A statement as the exam shows it: the item letter of a group of statements («ب. ») dropped — each is its own question. */
export const statementText = t => t.replace(/^(?:أ|ب|ج|د|هـ|و)\. /, "");

/** The image file of a drawing block: the Bagrut exam's protected image, or the captured network drawing. */
export function drawingFile(block) {
  if (block.type === "diagram") {
    const m = /^\/learning-assets\/791381b\/([a-f0-9]{16})\.png$/.exec(block.src ?? "");
    if (!m) throw new Error(block.id + ": a drawing with no protected image of the book");
    return join(imageDir(COURSE.id), m[1] + ".png");
  }
  if (block.type === "visual") return join(DRAWINGS_DIR, block.visualId.split("/").pop() + ".png");
  throw new Error(block.id + ": not a drawing");
}

/**
 * Every exercise of one practice exam, in reading order, with what its page gives it: the lead (the page's own text before it) and
 * the drawing (before it on the page, given to the first exercise after it only). The lessons are the exam's sections; its first
 * lesson («عن الامتحان») holds no question.
 */
export function readExercises(exam, modules = buildCourse({ COURSE, UNITS }).modules) {
  const mod = modules.find(m => m.id === COURSE.id + "-" + exam.module);
  if (!mod) throw new Error("no module " + exam.module);
  const out = [];
  mod.lessons.slice(1).forEach(lesson => {
    for (const page of lesson.pages) {
      let lead = [], drawing = null;
      for (const b of page.blocks) {
        // the card of topic, level and skill (`-t01`) is help, never part of an exam's question
        if (b.type === "text") { if (!/-t\d+$/.test(b.id)) lead.push(textOf(b)); }
        else if (b.type === "diagram" || b.type === "visual") drawing = b;
        else if (b.type === "practice" && b.question) {
          out.push({ section: lesson.title, page: page.title, pageId: page.id, id: b.id, lead: lead.join("\n"), drawing, question: b.question });
          drawing = null;
        }
      }
    }
  });
  return out;
}

/** One exercise as the library ships it. */
export function questionNode(n, i, ex) {
  const q = ex.question;
  let text = q.kind === "trueFalse" ? statementText(q.prompt) : promptText(q.prompt), type, body;
  switch (q.kind) {
    case "multipleChoice": {
      const correct = q.options.map((o, k) => (o.correct ? k : -1)).filter(k => k >= 0);
      if (correct.length !== 1) throw new Error(ex.id + ": a multiple choice with " + correct.length + " correct options");
      type = "multipleChoice"; body = { options: q.options.map(o => ({ text: choiceText(o.text) })), answer: { correctOptionIndex: correct[0] } };
      break;
    }
    case "trueFalse":
      type = "trueFalse"; body = { options: [{ text: "صحيح" }, { text: "غير صحيح" }], answer: { correctOptionIndex: q.answer === true ? 0 : 1 } };
      break;
    case "shortInput":
      type = "shortAnswer"; body = { answer: { text: String(q.answer) } };
      break;
    case "classify":
      type = "categorization";
      body = { questionTypeVersion: 1, categorization: { categories: q.groups.map(g => ({ id: g.id, label: g.text })), items: q.items.map(it => ({ id: it.id, label: it.text })) }, answer: { correctCategoryByItem: { ...q.assign } } };
      break;
    case "matching": {
      const right = q.right.map(r => r.text), byId = Object.fromEntries(q.right.map(r => [r.id, r.text]));
      type = "matching";
      const fields = q.left.map(l => ({ id: l.id, label: l.text, kind: "select", options: right.map(t => ({ text: t })), correct: byId[q.pairs[l.id]] }));
      body = { fields, answer: { text: fields.map(f => f.label + "=" + f.correct).join(";") } };
      break;
    }
    case "ordering": {
      const byId = Object.fromEntries(q.items.map(it => [it.id, it.text])), values = q.order.map(id => byId[id]);
      type = "ordering";
      body = { fields: values.map((v, k) => ({ id: "o" + (k + 1), label: "الخطوة " + (k + 1), correct: v })), wordBank: q.items.map(it => it.text), answer: { mode: "exactSequence", values } };
      break;
    }
    case "wordBank": {
      const blanks = q.segments.filter(s => typeof s !== "string").map(s => s.blank);
      text = text + "\n" + q.segments.map(s => (typeof s === "string" ? s : "____")).join("");
      type = "wordBank";
      body = { wordBank: [...q.bank], fields: blanks.map((b, k) => ({ id: b, label: "الفراغ " + (k + 1), correct: q.answers[b] })), answer: { values: blanks.map(b => q.answers[b]) } };
      break;
    }
    default: throw new Error(ex.id + ": unknown exercise kind " + q.kind);
  }
  const node = { examQuestionId: questionId(n, i), origin: "imported", sourceId: itemId(n), sourceQuestionId: ex.id, presentationType: type, marks: MARKS[type], text: ex.lead ? ex.lead + "\n" + text : text };
  if (ex.drawing) {
    const file = drawingFile(ex.drawing);
    if (!existsSync(file)) throw new Error(ex.id + ": missing image " + file);
    const name = sha16(readFileSync(file)) + ".png";
    node.image = { exists: true, visible: true, origin: "uploaded", assets: [{ id: "img-0", origin: "uploaded", contentType: "image/png", dataUrl: "/exam-library/assets/" + itemId(n) + "/" + name }], prompt: null };
  }
  return { ...node, ...body };
}

/** The problems of one node under the shared validator (empty: valid). */
export function validatorProblems(node) {
  return validateQuestionTypeNode(node, node.presentationType, node.questionTypeVersion ?? 1).filter(x => x.severity === "error").map(x => x.code + " " + (x.message || ""));
}
/** The server's finalization authority on an item's exam: its blockers. */
export function finalizationProblems(examSnapshot) {
  const d = evaluateExamFinalization(examSnapshot);
  return d.canFinalize === true ? [] : [...(d.structuralErrors ?? []).map(e => "structure: " + (e.code ?? e.id ?? "") + " " + (e.message ?? "")), ...(d.blockers ?? []).map(b => "blocker: " + (b.id ?? "") + " " + (b.message ?? ""))];
}

const contentHash = v => createHash("sha256").update(JSON.stringify(v)).digest("hex");
const cover = exam => ({
  enabled: true, activityType: "exam", subtitle: "امتحان تدريبي بعلامة — من مخزن أسئلة البجروت 791381",
  instructions: "أجب عن كل الأسئلة. المبنى كمبنى البجروت الجديد: القسم الأول — أساس، والقسم الثاني — البنى التحتية للاتصالات. "
    + "الوقت المقترح " + exam.minutes + " دقيقة (يحدّده المعلم عند التعيين). سؤال من بند واحد علامة واحدة، وسؤال من عدّة أجزاء (مطابقة، ترتيب، تصنيف، مخزن كلمات) "
    + "علامتان تُعطيان جزءًا جزءًا. الإجابة القصيرة التي لا تطابق المفتاح حرفيًا تذهب إلى مراجعة المعلم.",
  showStudentName: true, showClassName: true, showExamDate: true, showDuration: true, showTotalMarks: true, showMarksDistribution: true,
});
/** One exam's library item + its catalog entry: a STRUCTURED exam, a section per part of the practice exam. */
export function libraryItem(exam, exercises, nodes, modules = buildCourse({ COURSE, UNITS }).modules) {
  const id = itemId(exam.n), mod = modules.find(m => m.id === COURSE.id + "-" + exam.module);
  const title = mod.title.replace(" — من مخزن الأسئلة", "") + " بعلامة — مخزن أسئلة البجروت 791381";
  const sectionTitles = [...new Set(exercises.map(e => e.section))];
  const sections = sectionTitles.map((t, k) => ({ id: "sec-" + (k + 1), title: t, gradingPolicy: "all", questions: nodes.filter((_, i) => exercises[i].section === t) }));
  const totalMarks = nodes.reduce((s, q) => s + q.marks, 0);
  const examSnapshot = { schemaVersion: 2, examId: "LIB-" + id, title, status: "final", metadata: {}, coverPage: cover(exam), presentation: { schemaVersion: 1, preset: "modernAcademic" }, sections };
  const entry = {
    libraryItemId: id, title, category: CATEGORY,
    description: "النسخة بعلامة من «" + mod.title + "» في كتاب «791381 حلول امتحانات بجروت»: أسئلة البجروت 2019–2026 بأنواعها — اختيار من متعدد، صح أو خطأ، "
      + "إجابة قصيرة، قوائم منسدلة (مطابقة)، ترتيب، تصنيف ومخزن كلمات — مع رسومات الشبكات؛ بلا تمارين المختبر، فهي تبقى تدريبًا في الكتاب.",
    tags: ["شبكات", "بجروت 791381", "امتحان تدريبي", "تصحيح آلي"], questionCount: nodes.length, totalMarks, pageRange: "", parserFamily: "bagrut-graded-791381b-v1",
    conversionStatus: "ready", publishable: true, autoGradableCount: nodes.length, manualReviewCount: 0, libraryVersion: 1,
    sourceSha: contentHash(exercises.map(e => ({ id: e.id, lead: e.lead, question: e.question, drawing: e.drawing ? (e.drawing.src ?? e.drawing.visualId) : null }))), contentHash: contentHash(examSnapshot), convertedAt: BUILT_AT,
    source: { repository: REPOSITORY, sourceFile: exam.source },
  };
  return { entry, item: { ...entry, schemaVersion: 1, examSnapshot } };
}

/** Every exam built: [{ exam, exercises, nodes, images, problems, entry, item }]. */
export function buildGraded() {
  const modules = buildCourse({ COURSE, UNITS }).modules;
  return EXAMS.map(exam => {
    const exercises = readExercises(exam, modules);
    const nodes = exercises.map((e, i) => questionNode(exam.n, i, e));
    const images = exercises.filter(e => e.drawing).map(e => { const file = drawingFile(e.drawing); return { file, name: sha16(readFileSync(file)) + ".png" }; });
    const problems = nodes.flatMap(node => validatorProblems(node).map(p => [node.examQuestionId, p]));
    const built = libraryItem(exam, exercises, nodes, modules);
    problems.push(...finalizationProblems(built.item.examSnapshot).map(p => [built.entry.libraryItemId, p]));
    return { exam, exercises, nodes, images, problems, ...built };
  });
}

/** The catalog with our entries: in place of their predecessors, else after everything else. */
export function mergeCatalog(catalog, entries) {
  const at = catalog.findIndex(e => e?.source?.repository === REPOSITORY);
  const others = catalog.filter(e => e?.source?.repository !== REPOSITORY);
  if (at < 0) return [...others, ...entries];
  const before = catalog.slice(0, at).filter(e => e?.source?.repository !== REPOSITORY).length;
  return [...others.slice(0, before), ...entries, ...others.slice(before)];
}

function main() {
  const built = buildGraded();
  let bad = 0;
  for (const b of built) {
    for (const [at, p] of b.problems) { bad++; console.log(`✗ ${at}: ${p}`); }
    console.log(`${b.problems.length ? "✗" : "✓"} ${b.entry.libraryItemId} — ${b.nodes.length} questions, ${b.entry.totalMarks} marks, ${b.images.length} images`);
  }
  if (bad) { console.log(`${bad} problem(s) — library unchanged`); process.exit(1); }
  const items = join(LIBRARY_DIR, "items");
  for (const f of readdirSync(items).filter(f => f.startsWith("BG791381-"))) rmSync(join(items, f));
  for (const { item, images } of built) {
    writeFileSync(join(items, item.libraryItemId + ".json"), JSON.stringify(item, null, 2));
    const dir = join(ASSETS_DIR, item.libraryItemId);
    const earlier = EARLIER_IMAGES[item.libraryItemId] ?? [];
    for (const f of existsSync(dir) ? readdirSync(dir) : []) if (!earlier.includes(f)) rmSync(join(dir, f));
    if (images.length) mkdirSync(dir, { recursive: true });
    for (const im of images) copyFileSync(im.file, join(dir, im.name));
  }
  const catalogPath = join(LIBRARY_DIR, "catalog.json");
  const catalog = existsSync(catalogPath) ? JSON.parse(readFileSync(catalogPath, "utf8")) : [];
  writeFileSync(catalogPath, JSON.stringify(mergeCatalog(catalog, built.map(b => b.entry)), null, 2));
  console.log(`${built.length} library items, ${built.reduce((s, b) => s + b.nodes.length, 0)} questions`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
