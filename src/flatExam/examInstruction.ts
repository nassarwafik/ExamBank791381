// H2-1 — «تعليمات عامة» for the whole exam: the AI's list of operations, then each of them in turn. On demand (./tools).
import type { ExamDraft, ExamQuestion } from "../App";
import { buildReplacementWithHistory } from "./flatExamModel";
import type { AiProvider, ApiRequest } from "./tools";

export type GlobalAiOperation = {
  examQuestionId: string;
  action: "modify" | "replace";
  targetTopic: string;
  targetDifficulty: number;
  targetType:
    | ""
    | ExamQuestion["presentationType"];
  instruction: string;
};

export async function analyzeExamInstruction(apiRequest: ApiRequest, exam: ExamDraft, globalInstruction: string, provider: AiProvider) {
  const analysis =
    await apiRequest<{
      ok: true;
      summary:
        string;
      operations:
        GlobalAiOperation[];
      provider:
        string;
      model:
        string;
    }>(
      "/api/analyze-global-exam-instruction",

      {
        method:
          "POST",

        body:
          JSON.stringify({
            instruction:
              globalInstruction
                .trim(),

            exam,

            provider
          })
      }
    );

  return analysis;
}

/** Runs the operations in order. A locked question and one that is no longer in the exam are passed over. */
export async function applyExamOperations(
  apiRequest: ApiRequest,
  exam: ExamDraft,
  operations: GlobalAiOperation[],
  globalInstruction: string,
  provider: AiProvider,
  onProgress: (notice: string) => void
): Promise<ExamQuestion[]> {
  const nextQuestions =
    exam.questions.map(
      question =>
        question
    );

  const usedIds =
    new Set(
      nextQuestions
        .map(
          question =>
            question
              .bankQuestionId
        )
        .filter(
          Boolean
        )
        .map(String)
    );

  const usedFamilies =
    new Set(
      nextQuestions
        .map(
          question =>
            question.familyKey
        )
        .filter(
          Boolean
        )
        .map(String)
    );

  for (
    let operationIndex = 0;
    operationIndex <
      operations.length;
    operationIndex += 1
  ) {
    const operation =
      operations[
        operationIndex
      ];

    const index =
      nextQuestions.findIndex(
        question =>
          question.examQuestionId ===
          operation
            .examQuestionId
      );

    if (index < 0) {
      continue;
    }

    const currentQuestion =
      nextQuestions[index];

    if (
      currentQuestion.locked
    ) {
      continue;
    }

    onProgress(
      "⏳ تنفيذ التغيير " +
      String(
        operationIndex +
        1
      ) +
      " من " +
      String(
        operations.length
      ) +
      "..."
    );

    if (
      operation.action ===
      "replace"
    ) {
      const result =
        await apiRequest<{
          ok: true;
          question:
            ExamQuestion;
        }>(
          "/api/question-bank-action",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                question:
                  currentQuestion,

                difficulty:
                  operation
                    .targetDifficulty ||
                  undefined,

                presentationType:
                  operation
                    .targetType ||
                  undefined,

                topic:
                  operation
                    .targetTopic ||
                  undefined,

                usedBankQuestionIds:
                  Array.from(
                    usedIds
                  ),

                usedFamilyKeys:
                  Array.from(
                    usedFamilies
                  )
              })
          }
        );

      const replacement =
        buildReplacementWithHistory(
          currentQuestion,
          result.question
        );

      nextQuestions[index] =
        replacement;

      if (
        replacement
          .bankQuestionId
      ) {
        usedIds.add(
          String(
            replacement
              .bankQuestionId
          )
        );
      }

      if (
        replacement
          .familyKey
      ) {
        usedFamilies.add(
          String(
            replacement
              .familyKey
          )
        );
      }
    }
    else {
      const result =
        await apiRequest<{
          ok: true;
          question:
            ExamQuestion;
        }>(
          "/api/question-ai-action",

          {
            method:
              "POST",

            body:
              JSON.stringify({
                action:
                  "modify",

                question:
                  currentQuestion,

                instruction:
                  operation
                    .instruction ||
                  globalInstruction
                    .trim(),

                provider
              })
          }
        );

      nextQuestions[index] =
        buildReplacementWithHistory(
          currentQuestion,
          result.question
        );
    }
  }

  return nextQuestions;
}
