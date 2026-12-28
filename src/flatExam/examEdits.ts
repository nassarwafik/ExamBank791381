// H2-3 — the flat exam editor's pure edits: an exam or a question in, a new one out (the input is never changed). No React, no request, no
// browser. Moved out of App.tsx's handlers as they were; useLegacyExamEditor applies them (docs/enterprise-h2-3-legacy-exam-editor.md).
import type { ExamDraft, ExamMetadata, ExamPlan, ExamQuestion } from "../App";
import { questionHasAnswer } from "../examDraftQualityChecks";
import { newExamId } from "../examIds";
import { cloneQuestion, defaultExamMetadata, getHistory, getRedoStack, getWordBank, rebuildSummary } from "./flatExamModel";

const VERSIONS_KEPT = 30;
/** Pictures above this length of their data URL do not go into the recovery draft (the browser's storage is small). */
const RECOVERY_PICTURE_LIMIT = 300000;

/** The exam with these questions: its time of change and its summary follow. */
export function withQuestions(exam: ExamDraft, questions: ExamQuestion[]): ExamDraft {
  return { ...exam, updatedAt: new Date().toISOString(), questions, summary: rebuildSummary(questions) };
}

export function withUpdatedQuestion(exam: ExamDraft, examQuestionId: string, updater: (question: ExamQuestion) => ExamQuestion): ExamDraft {
  return withQuestions(exam, exam.questions.map(question => question.examQuestionId === examQuestionId ? updater(question) : question));
}

/** Out of the list's bounds: the same exam. */
export function withMovedQuestion(exam: ExamDraft, index: number, direction: -1 | 1): ExamDraft {
  const target = index + direction;
  if (target < 0 || target >= exam.questions.length) return exam;
  const questions = [...exam.questions];
  [questions[index], questions[target]] = [questions[target], questions[index]];
  return withQuestions(exam, questions);
}

/** A copy after the question at `index`, unlocked and with an id of its own. */
export function withDuplicatedQuestion(exam: ExamDraft, question: ExamQuestion, index: number): ExamDraft {
  const copy = cloneQuestion(question);
  copy.examQuestionId = question.examQuestionId + "-copy-" + Date.now();
  copy.locked = false;
  copy.teacherNote = question.teacherNote ? question.teacherNote + " (نسخة)" : "نسخة من السؤال " + String(index + 1);
  const questions = [...exam.questions];
  questions.splice(index + 1, 0, copy);
  return withQuestions(exam, questions);
}

export function withoutQuestion(exam: ExamDraft, examQuestionId: string): ExamDraft {
  return withQuestions(exam, exam.questions.filter(item => item.examQuestionId !== examQuestionId));
}

export function withMetadata(exam: ExamDraft, field: keyof ExamMetadata, value: string): ExamDraft {
  return { ...exam, updatedAt: new Date().toISOString(), metadata: { ...defaultExamMetadata(), ...(exam.metadata || {}), [field]: value } };
}

/** The exam's total shared out in whole marks, equally ("1") or by difficulty ("2"); what is left goes to the largest fractions. */
export function distributedMarks(exam: ExamDraft, mode: "1" | "2"): number[] {
  const target = Math.max(1, Math.round(Number(exam.totalMarks || 100)));
  const weights = exam.questions.map(question => mode === "1" ? 1 : Math.max(1, Number(question.difficulty || 1)));
  const totalWeight = weights.reduce((sum, value) => sum + value, 0);
  const exact = weights.map(weight => (weight / totalWeight) * target);
  const marks = exact.map(value => Math.floor(value));
  let remainder = target - marks.reduce((sum, value) => sum + value, 0);
  exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction)
    .forEach(item => {
      if (remainder > 0) { marks[item.index] += 1; remainder -= 1; }
    });
  return marks;
}

export function withMarks(exam: ExamDraft, marks: number[]): ExamDraft {
  return withQuestions(exam, exam.questions.map((question, index) => ({ ...question, marks: marks[index] })));
}

/** The question's kept versions with itself as the last one. */
export function versionsWithCurrent(question: ExamQuestion): ExamQuestion[] {
  return [...getHistory(question), cloneQuestion(question)].slice(-VERSIONS_KEPT);
}
const redoWithCurrent = (question: ExamQuestion) => [...getRedoStack(question), cloneQuestion(question)].slice(-VERSIONS_KEPT);

/** The version before this one, or null when there is none. */
export function undoneQuestion(question: ExamQuestion): ExamQuestion | null {
  const history = getHistory(question);
  if (history.length === 0) return null;
  const previous = cloneQuestion(history[history.length - 1]);
  previous.history = history.slice(0, -1);
  previous.redoStack = redoWithCurrent(question);
  return previous;
}

export function redoneQuestion(question: ExamQuestion): ExamQuestion | null {
  const redo = getRedoStack(question);
  if (redo.length === 0) return null;
  const next = cloneQuestion(redo[redo.length - 1]);
  next.history = versionsWithCurrent(question);
  next.redoStack = redo.slice(0, -1);
  return next;
}

export function originalQuestion(question: ExamQuestion): ExamQuestion | null {
  const history = getHistory(question);
  if (history.length === 0) return null;
  const original = cloneQuestion(history[0]);
  original.history = [];
  original.redoStack = redoWithCurrent(question);
  return original;
}

export const noImage = (): ExamQuestion["image"] => ({ exists: false, visible: false, origin: null, assets: [], prompt: null });

/** An updater that gives the question another picture; `before` (the question the teacher acted on) becomes the version undo returns to. */
export function replacingImage(before: ExamQuestion, image: ExamQuestion["image"]): (current: ExamQuestion) => ExamQuestion {
  const history = versionsWithCurrent(before);
  return current => ({ ...current, history, redoStack: [], image });
}

/** What the browser keeps of an unsaved exam: no undo versions and no large picture. */
export function recoveryExam(source: ExamDraft): ExamDraft {
  const copy = JSON.parse(JSON.stringify(source)) as ExamDraft;
  for (const question of copy.questions) {
    question.history = [];
    question.redoStack = [];
    if (question.image?.assets) {
      question.image.assets = question.image.assets.filter(asset => {
        const value = String(asset.dataUrl || "");
        return !(value.startsWith("data:") && value.length > RECOVERY_PICTURE_LIMIT);
      });
      if (question.image.assets.length === 0) {
        question.image.exists = false;
        question.image.visible = false;
      }
    }
  }
  return copy;
}

/** The remarks shown before the export; `imageBusy` names the questions whose picture is still being made. */
export function exportRemarks(exam: ExamDraft, imageBusy: Record<string, boolean>): string[] {
  const issues: string[] = [];
  const marks = exam.questions.reduce((sum, question) => sum + Number(question.marks || 0), 0);
  if (marks !== Number(exam.totalMarks)) issues.push("مجموع العلامات الحالي " + marks + " وليس " + exam.totalMarks + ".");
  exam.questions.forEach((question, index) => {
    const number = index + 1;
    if (!question.text?.trim()) issues.push("السؤال " + number + " بلا نص.");
    if (!questionHasAnswer(question)) issues.push("السؤال " + number + " بلا نموذج إجابة.");
    if (question.presentationType === "wordBank" && getWordBank(question).length === 0) issues.push("السؤال " + number + " مخزن كلمات بلا كلمات.");
    if (imageBusy[question.examQuestionId]) issues.push("صورة السؤال " + number + " ما زالت قيد الإنشاء.");
  });
  return issues;
}

/** A whole exam from questions that did not come from a generated plan (imported files, a library exam). */
export function buildDraftFromImportedQuestions(questions: ExamQuestion[], title: string): ExamDraft {
  const now = new Date().toISOString();
  const totalMarks = questions.reduce((sum, question) => sum + Number(question.marks || 0), 0);

  const placeholderPlan: ExamPlan = {
    title,
    originalRequest: "",
    totalQuestions: questions.length,
    requestedQuestionCount: questions.length,
    totalMarks,
    sectionTargets: { BASIC: questions.length, INFRASTRUCTURE: 0 },
    difficultyTargets: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    topicTargets: [],
    excludedTopics: [],
    typeTargets: { multipleChoice: 0, fillBlank: 0, wordBank: 0, open: 0 },
    minimums: { images: 0, cli: 0, calculations: 0 },
    rules: {
      excludeNeedsReview: false,
      avoidSameFamily: false,
      preferOfficialSources: false,
      avoidPreviouslyUsed: false,
      recentExamCount: 0
    },
    explanation: "امتحان مبني من أسئلة مستوردة من ملفات خارجية، بلا توليد بالذكاء الاصطناعي."
  };

  return {
    schemaVersion: 1,
    examId: `DRAFT-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    title,
    originalRequest: "",
    plan: placeholderPlan,
    totalMarks,
    status: "draft",
    createdAt: now,
    updatedAt: now,
    metadata: defaultExamMetadata(),
    questions,
    summary: rebuildSummary(questions),
    warnings: [],
    revisionHistory: []
  };
}

export function buildExamCopy(exam: ExamDraft): ExamDraft {
  const now = new Date().toISOString();
  return {
    ...(JSON.parse(JSON.stringify(exam)) as ExamDraft),
    examId: newExamId(),
    title: exam.title + " - نسخة",
    createdAt: now,
    updatedAt: now
  };
}
