// H2-1 — the requests that bring one question a replacement: from the bank, from the AI, or as another type. On demand (./tools); App keeps
// what the teacher sees (the busy state, the message, the undo versions).
import type { ExamDraft, ExamQuestion } from "../App";
import { legacyTypeConversionInstruction } from "../legacyTypeConversionInstruction";
import { typeNames } from "./flatExamModel";
import type { AiProvider, ApiRequest } from "./tools";

/** Another question of the bank; the questions and families the exam already uses are sent, so none comes twice. */
export async function requestBankQuestion(
  apiRequest: ApiRequest,
  exam: ExamDraft | null,
  question: ExamQuestion,
  options: { difficulty?: number; presentationType?: ExamQuestion["presentationType"]; topic?: string }
): Promise<{ question: ExamQuestion }> {
  const usedBankQuestionIds =
    exam?.questions
      .map(
        item =>
          item.bankQuestionId
      )
      .filter(Boolean) ||
    [];

  const usedFamilyKeys =
    exam?.questions
      .map(
        item =>
          item.familyKey
      )
      .filter(Boolean) ||
    [];

  const result =
    await apiRequest<{
      ok: true;
      question: ExamQuestion;
    }>(
      "/api/question-bank-action",
      {
        method: "POST",

        body:
          JSON.stringify({
            question,
            ...options,
            usedBankQuestionIds,
            usedFamilyKeys
          })
      }
    );

  return result;
}

/** The AI's edit by the teacher's own instruction, or a new question from outside the bank. */
export async function requestAiQuestion(
  apiRequest: ApiRequest,
  question: ExamQuestion,
  action: "modify" | "external",
  instruction: string,
  provider: AiProvider
): Promise<{ question: ExamQuestion }> {
  const result =
    await apiRequest<{
      ok: true;
      question: ExamQuestion;
      provider: string;
      model: string;
    }>(
      "/api/question-ai-action",
      {
        method: "POST",

        body:
          JSON.stringify({
            action,
            question,
            instruction,
            provider
          })
      }
    );

  return result;
}

/** The same question as another type. An answer of any other type is refused. */
export async function requestTypeConversion(
  apiRequest: ApiRequest,
  question: ExamQuestion,
  targetType: ExamQuestion["presentationType"],
  provider: AiProvider
): Promise<ExamQuestion> {
  /*
    Do not send image bytes or local history to the AI endpoint.
    The image is restored exactly after conversion.
  */
  const questionForAi: ExamQuestion = {
    ...question,
    presentationType:
      targetType,
    aiInstruction:
      "",
    image: {
      ...question.image,
      assets: []
    },
    history: [],
    redoStack: []
  };

  const instruction = legacyTypeConversionInstruction(targetType, typeNames[targetType]);
  const result =
    await apiRequest<{
      ok: true;
      question: ExamQuestion;
      provider: string;
      model: string;
    }>(
      "/api/question-ai-action",
      {
        method: "POST",

        body:
          JSON.stringify({
            action:
              "modify",
            question:
              questionForAi,
            instruction,
            provider
          })
      }
    );

  if (
    result.question
      .presentationType !==
    targetType
  ) {
    throw new Error(
      "لم يُرجع الذكاء الاصطناعي نوع السؤال المطلوب. حاول مرة أخرى."
    );
  }

  return {
    ...result.question,

    /*
      Type conversion must not replace the original
      image or change the question metadata.
    */
    section:
      question.section,
    topic:
      question.topic,
    secondaryTopics:
      question.secondaryTopics,
    difficulty:
      question.difficulty,
    difficultyLabel:
      question.difficultyLabel,
    marks:
      question.marks,
    image:
      question.image
  };
}
