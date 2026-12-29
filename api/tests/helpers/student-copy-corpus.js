// SAN1 — the regression corpus of the student copy: every exam the repository ships (library items, learning exam items, the
// structured template, the acceptance / certification fixtures, the grading-parity fixture, the editor fixtures) plus a few
// synthetic exams for shapes no shipped file carries (a legacy flat bank-style exam, a package-reference type, a type-owned
// plugin config, a structured exam with display metadata). Synthetic data only; nothing here calls a service.
//
// `corpusEntries()` returns [{ id, exam }] in a stable order; `byteHash(value)` is the SHA-256 of the JSON exactly as it would be sent
// (key order included), so a golden digest proves the student copy is byte-for-byte unchanged.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const repo = path.resolve(__dirname, "../../..");

const CORPUS_FILES = [
  "public/templates/structured-exam-template.json",
  "api/tests/fixtures/grading-parity-16a.json",
  "scripts/ux-r16b-editor-fixtures.json"
];
const CORPUS_DIRS = ["api/src/data/exam-library/items", "api/src/data/learning-exam-items"];
const CORPUS_TREE = "docs/fixtures";

function listJson(dir, deep) {
  const abs = path.join(repo, dir);
  if (!fs.existsSync(abs)) return [];
  const out = [];
  for (const e of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = dir + "/" + e.name;
    if (e.isDirectory() && deep) out.push(...listJson(rel, deep));
    else if (e.isFile() && e.name.endsWith(".json")) out.push(rel);
  }
  return out;
}

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
function looksLikeExam(v) {
  if (!isObj(v)) return false;
  if (Array.isArray(v.sections) && v.sections.some(s => isObj(s) && Array.isArray(s.questions))) return true;
  return Array.isArray(v.questions) && v.questions.some(q => isObj(q) && ("presentationType" in q || "examQuestionId" in q));
}
function collectExams(value, at, out, depth) {
  if (depth > 8 || !value || typeof value !== "object") return;
  if (looksLikeExam(value)) { out.push({ at, exam: value }); return; }
  if (Array.isArray(value)) value.forEach((v, i) => collectExams(v, at + "[" + i + "]", out, depth + 1));
  else for (const k of Object.keys(value).sort()) collectExams(value[k], at + "." + k, out, depth + 1);
}

function syntheticExams() {
  const legacyBankQuestion = {
    examQuestionId: "syn-legacy-1", origin: "bank", bankQuestionId: "b-1", sourceId: "src", sourceQuestionId: "7", questionNumber: "7", section: "BASIC",
    topic: "OTHER_NETWORKING", secondaryTopics: ["IP"], difficulty: 2, difficultyLabel: "متوسط", familyKey: "fam", hasCLI: false, requiresCalculation: false,
    presentationType: "multipleChoice", bankType: "mcq", marks: 2, locked: false, text: "ما البروتوكول؟", textHtml: "<p>ما البروتوكول؟</p>",
    options: [{ text: "TCP", textHtml: "<b>TCP</b>", order: 0 }, { text: "UDP", order: 1, value: "1", label: "ب" }],
    fields: [{ id: "f1", label: "حقل", order: 0, kind: "select", options: [{ text: "x", value: "x", label: "x", order: 0 }] }],
    parts: [], answer: { correctOptionIndex: 0 }, hint: "تلميح المعلم", teacherNote: "ملاحظة", aiInstruction: "", wasModified: false,
    image: { exists: false, visible: false, origin: null, assets: [], prompt: null }, history: [], redoStack: []
  };
  const legacyTable = { examQuestionId: "syn-legacy-2", presentationType: "tableFill", marks: 3, text: "أكمل", tableHeaders: ["أ", "ب"], tableRows: [["1", ""], ["2", ""]],
    fields: [{ id: "c1", row: 0, column: 1, kind: "text", correct: "x" }, { id: "c2", row: 1, column: 1, kind: "boolean", correct: true }], answer: {} };
  const legacyCompound = { examQuestionId: "syn-legacy-3", presentationType: "compound", marks: 4, text: "مركّب", parts: [
    { id: "p1", label: "أ", type: "multipleChoice", text: "اختر", marks: 2, options: [{ text: "1" }, { text: "2" }], answer: { correctOptionIndex: 1 } },
    { id: "p2", label: "ب", type: "cliFill", text: "أكمل", marks: 2, cli: "interface [[f1]]", fields: [{ id: "f1", correct: "g0/0" }], answer: {} }] };
  const packageRef = { packageId: "pkg.counter", packageVersion: 1, packageHash: "sha256-" + "0".repeat(64), runtimeVersion: 1, title: "عدّاد", scenario: { level: 2, steps: ["a", "b"] }, publicConfig: { theme: "dark" } };
  const pluginNode = { examQuestionId: "syn-plugin-1", presentationType: "universalSim", questionTypeVersion: 1, text: "حرّك", marks: 4,
    scenario: { bodies: [{ id: "b1", mass: 2, label: "كرة" }], gravity: 9.8 }, publicConfig: { theme: "light" }, answer: { expectedState: { b1: "rest" } } };
  return [
    { id: "synthetic:legacy-flat", exam: { examId: "SYN-1", title: "مسطّح", schemaVersion: 1, status: "final", metadata: { school: "مدرسة", className: "ع1", generalInstructions: "أجب" }, questions: [legacyBankQuestion, legacyTable, legacyCompound] } },
    { id: "synthetic:structured-package-and-plugin", exam: { examId: "SYN-2", title: "منظّم", schemaVersion: 2, status: "final", metadata: { school: "مدرسة", subject: "حاسوب", grade: "العاشر", className: "ع2", generalInstructions: "تعليمات" },
      sections: [{ id: "s1", title: "ق1", gradingPolicy: "all", answerUnit: "question", stimuli: { g1: { title: "نص", text: "مشترك" } },
        questions: [{ examQuestionId: "syn-sim-1", presentationType: "simulation", questionTypeVersion: 1, text: "شغّل", marks: 5, simulation: packageRef, answer: { assertions: [] } }, pluginNode, { ...legacyTable, examQuestionId: "syn-legacy-4", groupId: "g1" }] }] } }
  ];
}

/** Every corpus exam, in a stable order. */
function corpusEntries() {
  const files = [...CORPUS_FILES, ...CORPUS_DIRS.flatMap(d => listJson(d, false)), ...listJson(CORPUS_TREE, true)];
  const out = [];
  for (const rel of files) {
    const abs = path.join(repo, rel);
    if (!fs.existsSync(abs)) continue;
    const found = [];
    collectExams(JSON.parse(fs.readFileSync(abs, "utf8")), "$", found, 0);
    for (const f of found) out.push({ id: rel + "#" + f.at, exam: f.exam });
  }
  return [...out, ...syntheticExams()];
}

const byteHash = value => crypto.createHash("sha256").update(JSON.stringify(value) ?? "undefined").digest("hex");

/** The delivery variants each corpus exam is sanitized under (exam context, training context, a parametric attempt identity). */
const DELIVERIES = Object.freeze({
  exam: undefined,
  training: Object.freeze({ activityContext: "training" }),
  attempt: Object.freeze({ parametric: Object.freeze({ assignmentId: "san1-assignment", studentId: "san1-student", attemptNumber: 1 }) })
});

module.exports = { corpusEntries, byteHash, DELIVERIES, repo };
