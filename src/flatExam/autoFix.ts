// H2-1 — «إصلاح تلقائي» of the quality check: what can be repaired without the AI, then one AI request per question. On demand (./tools).
import type { ExamDraft, ExamQuestion } from "../App";
import { buildQualityIssues, type QualityIssue, type QualityIssueCode } from "../examDraftQualityChecks";
import { parseTable } from "../questionContent";
import { buildReplacementWithHistory, rebuildSummary } from "./flatExamModel";
import type { ApiRequest } from "./tools";

// Codes that genuinely need the AI to reason about the question (infer plausible table/word-bank
// options, or solve a question with no answer at all) rather than a deterministic local fix.
const AI_FIXABLE_CODES: QualityIssueCode[] = ["MISSING_ANSWER", "QUESTION_TYPE_PROBLEM", "MISSING_FIELDS", "MISSING_OPTIONS", "TABLE_MISSING_OPTIONS"];

export async function repairExam(
  apiRequest: ApiRequest,
  exam: ExamDraft,
  onProgress: (progress: { current: number; total: number }) => void
): Promise<{ finalExam: ExamDraft; finalIssues: QualityIssue[]; fixedCount: number }> {
  const issuesBefore = buildQualityIssues(exam);

  // Work off a local copy of the questions array, keyed by id, so this whole operation is
  // immune to React state being stale/batched across the awaits below - only one setExam call
  // happens, at the very end, once every fix (deterministic and AI) has been decided.
  const questionById = new Map(exam.questions.map(q => [q.examQuestionId, { ...q }]));

  // 1) Deterministic fixes - no AI call needed.
  const validMarks = exam.questions.map(q => Number(q.marks)).filter(m => Number.isFinite(m) && m > 0);
  const fallbackMarks = validMarks.length ? Math.max(1, Math.round(validMarks.reduce((a, b) => a + b, 0) / validMarks.length)) : 5;

  issuesBefore.forEach(issue => {
    if (!issue.questionId) {
      return;
    }
    const question = questionById.get(issue.questionId);
    if (!question) {
      return;
    }

    if (issue.code === "MARKS_PROBLEM") {
      question.marks = fallbackMarks;
    }
    else if (issue.code === "INVALID_FIELDS") {
      const table = parseTable(question.text || "");
      if (table) {
        const fields = [...(question.fields || [])];
        while (fields.length < table.rows.length) {
          fields.push({ id: "auto-fix-field-" + fields.length, order: fields.length, kind: "select", options: [] });
        }
        fields.length = table.rows.length;
        question.fields = fields;
      }
    }
  });

  // 2) Re-derive which issues remain against the deterministically-fixed copy, to know exactly
  // which questions still need an AI call and for which issue codes.
  const workingExam: ExamDraft = { ...exam, questions: [...questionById.values()] };
  const issuesNeedingAi = buildQualityIssues(workingExam).filter(issue => issue.autoFixable && issue.questionId && AI_FIXABLE_CODES.includes(issue.code));

  const codesByQuestion = new Map<string, QualityIssueCode[]>();
  issuesNeedingAi.forEach(issue => {
    const list = codesByQuestion.get(issue.questionId as string) || [];
    list.push(issue.code);
    codesByQuestion.set(issue.questionId as string, list);
  });

  const questionIdsNeedingAi = [...codesByQuestion.keys()];
  const failedQuestionIds = new Set<string>();
  const total = questionIdsNeedingAi.length;

  // 3) One AI call per question, sequentially - gives real per-question progress and means a
  // single failure only affects that one question, never the rest of the batch.
  for (let i = 0; i < questionIdsNeedingAi.length; i++) {
    const questionId = questionIdsNeedingAi[i];
    onProgress({ current: i + 1, total });

    const question = questionById.get(questionId);
    if (!question) {
      continue;
    }

    try {
      const response = await apiRequest<{ ok: true; patch: Partial<ExamQuestion> }>("/api/exam-quality-fix", {
        method: "POST",
        body: JSON.stringify({
          question: {
            text: question.text,
            presentationType: question.presentationType,
            options: question.options,
            fields: question.fields,
            answer: question.answer,
            wordBank: question.wordBank,
            topic: question.topic,
            difficulty: question.difficulty
          },
          issueCodes: codesByQuestion.get(questionId)
        })
      });

      questionById.set(questionId, buildReplacementWithHistory(question, { ...question, ...response.patch }));
    }
    catch {
      // Leave this question completely unchanged - the failure is surfaced below, in the
      // re-run quality report, as a non-autoFixable issue with a manual-review message.
      failedQuestionIds.add(questionId);
    }
  }

  const finalQuestions = exam.questions.map(q => questionById.get(q.examQuestionId) || q);
  const finalExam: ExamDraft = { ...exam, updatedAt: new Date().toISOString(), questions: finalQuestions, summary: rebuildSummary(finalQuestions) };

  const finalIssues = buildQualityIssues(finalExam).map(issue => {
    if (issue.questionId && failedQuestionIds.has(issue.questionId) && AI_FIXABLE_CODES.includes(issue.code)) {
      return { ...issue, autoFixable: false, message: "تعذر إصلاح نموذج إجابة السؤال " + (issue.questionNumber ?? "") + " تلقائيًا — يحتاج مراجعة المعلم." };
    }
    return issue;
  });

  return { finalExam, finalIssues, fixedCount: Math.max(0, issuesBefore.length - finalIssues.length) };
}
