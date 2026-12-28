// H2-3 — the content of «تنزيل لـ AI»: a pure document of an exam. Fetching the pictures and handing the file to the browser stay in
// ./exportForAi. On demand with it (./tools). The file is the one App.tsx always made, its two loose name patterns included.
import type { ExamDraft, ExamQuestion } from "../App";
import { legacyExportInstructionsForAI } from "../legacyExportInstructions";
import { defaultExamMetadata, difficultyNames, extractIpRanges, getWordBank } from "./flatExamModel";

export type PortableImage = { id: string; origin: string; contentType: string; dataUrl: string; prompt: string | null; };

export function safeDownloadName(
  value: string
) {
  return String(
    value ||
    "exam"
  )
    .trim()
    .replace(
      /[<>:"/\\|?*\\u0000-\\u001F]/g,
      "-"
    )
    .replace(
      /\\s+/g,
      "-"
    )
    .replace(
      /-+/g,
      "-"
    )
    .replace(
      /^-|-$/g,
      ""
    )
    .slice(
      0,
      80
    ) || "exam";
}

function buildExportTable(
  question:
    ExamQuestion
) {
  const ranges =
    extractIpRanges(
      question.text
    );

  if (
    ranges.length < 2
  ) {
    return null;
  }

  return {
    kind:
      "ip-range-table",

    headers: [
      "الخيار",
      "بداية النطاق",
      "نهاية النطاق",
      "إجابة الطالب"
    ],

    rows:
      ranges.map(
        (
          range,
          index
        ) => [
          [
            "أ",
            "ب",
            "ج",
            "د",
            "هـ",
            "و"
          ][index] ||
            String(
              index + 1
            ),

          range.start,

          range.end,

          ""
        ]
      )
  };
}

/** `pictures[i]` are the i-th question's pictures, already read. The student's part never holds an answer. */
export function aiExportDocument(exam: ExamDraft, pictures: PortableImage[][], exportedAt: Date) {
  const portableQuestions =
    [];

  for (
    let index = 0;
    index <
      exam.questions.length;
    index += 1
  ) {
    const question =
      exam.questions[
        index
      ];

    const cleanOptions =
      (
        question.options ||
        []
      ).map(
        (
          option,
          optionIndex
        ) => ({
          number:
            optionIndex +
            1,

          text:
            option.text ||
            option.label ||
            option.value ||
            ""
        })
      );

    const cleanFields =
      (
        question.fields ||
        []
      ).map(
        (
          field,
          fieldIndex
        ) => ({
          number:
            fieldIndex +
            1,

          label:
            field.label ||
            "حقل " +
            String(
              fieldIndex +
              1
            ),

          kind:
            field.kind ||
            "text"
        })
      );

    portableQuestions.push({
      number:
        index + 1,

      marks:
        Number(
          question.marks ||
          0
        ),

      section:
        question.section,

      topic:
        question.topic,

      secondaryTopics:
        question
          .secondaryTopics ||
        [],

      difficulty:
        question.difficulty,

      difficultyLabel:
        difficultyNames[
          question.difficulty
        ] ||
        "Level " +
        question.difficulty,

      type:
        question
          .presentationType,

      hasCLI:
        question.hasCLI,

      requiresCalculation:
        question
          .requiresCalculation,

      text:
        question.text,

      textHtml:
        question.textHtml ||
        "",

      options:
        cleanOptions,

      fields:
        cleanFields,

      wordBank:
        getWordBank(
          question
        ),

      table:
        buildExportTable(
          question
        ),

      images:
        pictures[index],

      answer:
        question.answer
    });
  }

  const answerKey =
    portableQuestions.map(
      question => ({
        questionNumber:
          question.number,

        marks:
          question.marks,

        answer:
          question.answer
      })
    );

  return {
      format:
        "TadrisPlus-AI-Export",

      version:
        1,

      exportedAt:
        exportedAt
          .toISOString(),

      source:
        "Tadris+",

      purpose:
        "Create a polished printable exam PDF with a separate teacher answer key.",

      document: {
        language:
          "ar",

        direction:
          "rtl",

        paperSize:
          "A4",

        title:
          exam.title,

        examId:
          exam.examId,

        totalMarks:
          exam.totalMarks,

        questionCount:
          exam.questions.length,

        metadata:
          exam.metadata ||
          defaultExamMetadata()
      },

      instructionsForAI: legacyExportInstructionsForAI(),

      originalRequest:
        exam.originalRequest,

      plan:
        exam.plan,

      studentExam: {
        title:
          exam.title,

        totalMarks:
          exam.totalMarks,

        metadata:
          exam.metadata ||
          defaultExamMetadata(),

        questions:
          portableQuestions.map(
            question => {
              const {
                answer,
                ...studentQuestion
              } =
                question;

              return studentQuestion;
            }
          )
      },

      answerKey,

      fullQuestions:
        portableQuestions
    };
}
