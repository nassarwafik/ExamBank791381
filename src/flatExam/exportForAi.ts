// H2-1 — «تنزيل لـ AI»: the portable exam file and its download. On demand (./tools), after the teacher's remarks were confirmed in App.
import type { ExamDraft, ExamQuestion } from "../App";
import { legacyExportInstructionsForAI } from "../legacyExportInstructions";
import { defaultExamMetadata, difficultyNames, extractIpRanges, getWordBank } from "./flatExamModel";

function safeDownloadName(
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

async function blobToDataUrl(
  blob: Blob
): Promise<string> {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      const reader =
        new FileReader();

      reader.onload =
        () => {
          resolve(
            String(
              reader.result ||
              ""
            )
          );
        };

      reader.onerror =
        () => {
          reject(
            new Error(
              "تعذر تحويل الصورة."
            )
          );
        };

      reader.readAsDataURL(
        blob
      );
    }
  );
}

async function imageToPortableData(
  url: string
): Promise<string> {
  if (
    !url
  ) {
    return "";
  }

  if (
    url.startsWith(
      "data:"
    )
  ) {
    return url;
  }

  const response =
    await fetch(
      url
    );

  if (
    !response.ok
  ) {
    throw new Error(
      "HTTP " +
      response.status
    );
  }

  return blobToDataUrl(
    await response.blob()
  );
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

/** Builds the file (pictures embedded; one that cannot be read keeps its address) and hands it to the browser. */
export async function downloadAiExport(exam: ExamDraft): Promise<void> {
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

    const portableImages:
      Array<{
        id: string;
        origin: string;
        contentType: string;
        dataUrl: string;
        prompt: string | null;
      }> = [];

    for (
      let imageIndex = 0;
      imageIndex <
        (
          question.image
            ?.assets ||
          []
        ).length;
      imageIndex += 1
    ) {
      const asset =
        question
          .image
          .assets[
            imageIndex
          ];

      try {
        const dataUrl =
          await imageToPortableData(
            asset.dataUrl
          );

        portableImages.push({
          id:
            asset.id ||
            "q" +
            String(
              index + 1
            ) +
            "-img-" +
            String(
              imageIndex +
              1
            ),

          origin:
            asset.origin,

          contentType:
            asset.contentType ||
            "image/png",

          dataUrl,

          prompt:
            question.image
              ?.prompt ||
            null
        });
      }
      catch {
        /*
          If embedding fails,
          keep the original
          reference as fallback.
        */

        portableImages.push({
          id:
            asset.id ||
            "q" +
            String(
              index + 1
            ) +
            "-img-" +
            String(
              imageIndex +
              1
            ),

          origin:
            asset.origin,

          contentType:
            asset.contentType ||
            "image/png",

          dataUrl:
            asset.dataUrl,

          prompt:
            question.image
              ?.prompt ||
            null
        });
      }
    }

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
        portableImages,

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

  const exportDocument =
    {
      format:
        "TadrisPlus-AI-Export",

      version:
        1,

      exportedAt:
        new Date()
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

  const json =
    JSON.stringify(
      exportDocument,
      null,
      2
    );

  const blob =
    new Blob(
      [
        json
      ],
      {
        type:
          "application/json;charset=utf-8"
      }
    );

  const url =
    URL.createObjectURL(
      blob
    );

  const anchor =
    document.createElement(
      "a"
    );

  const date =
    new Date()
      .toISOString()
      .slice(
        0,
        10
      );

  anchor.href =
    url;

  anchor.download =
    safeDownloadName(
      exam.title
    ) +
    "-" +
    date +
    ".ai-exam.json";

  document.body.appendChild(
    anchor
  );

  anchor.click();

  anchor.remove();

  URL.revokeObjectURL(
    url
  );
}
