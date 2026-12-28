// H2-7 — moved unchanged from functions/import-html-exam.js: answers derived outside the page (the maps), and how they are applied.

const fs = require("fs");
const path = require("path");
const { BUILTIN_DERIVED_ANSWER_MAPS } = require("./answer-map-2024");


// ==========================================================
// Optional AI-derived answer maps
//
// Files live under:
//   api/src/data/answer-maps/<sourceId>.json
//
// They never replace an answer extracted from the HTML unless
// the map entry is explicitly marked status="ready".
// needsReview entries are stored only as suggestedAnswer.
// ==========================================================

function loadDerivedAnswerMap(
  sourceId
) {
  if (
    Object.prototype
      .hasOwnProperty
      .call(
        BUILTIN_DERIVED_ANSWER_MAPS,
        sourceId
      )
  ) {
    return BUILTIN_DERIVED_ANSWER_MAPS[
      sourceId
    ];
  }


  const safeSourceId =
    String(sourceId || "")
      .replace(
        /[^0-9A-Za-z._-]/g,
        "_"
      );

  const filePath =
    path.join(
      __dirname,
      "..",
      "..",
      "data",
      "answer-maps",
      `${safeSourceId}.json`
    );

  if (!fs.existsSync(filePath)) {
    return null;
  }

  try {
    return JSON.parse(
      fs.readFileSync(
        filePath,
        "utf8"
      )
    );
  }
  catch (error) {
    throw new Error(
      `Invalid derived answer map for ${sourceId}: ${
        error instanceof Error
          ? error.message
          : "unknown JSON error"
      }`
    );
  }
}


function findDerivedAnswerEntry(
  answerDocument,
  question
) {
  const answers =
    answerDocument?.answers;

  if (
    !answers ||
    typeof answers !== "object"
  ) {
    return null;
  }

  // Prefer an explicit ordinal match. This is stable even when
  // historical exams reuse letters such as أ / ب / ج.
  for (
    const entry
    of Object.values(answers)
  ) {
    if (
      Number(entry?.ordinal) ===
      Number(question.ordinal)
    ) {
      return entry;
    }
  }

  // Questions 1..25 in older exams commonly use their ordinal
  // directly as the key.
  const ordinalKey =
    String(question.ordinal);

  if (answers[ordinalKey]) {
    return answers[ordinalKey];
  }

  // Fallback to the visible question number / source id.
  const candidates = [
    question.questionNumber,
    question.sourceQuestionId
  ]
    .map(
      value =>
        String(value || "")
          .trim()
    )
    .filter(Boolean);

  for (
    const key
    of candidates
  ) {
    if (answers[key]) {
      return answers[key];
    }
  }

  return null;
}


function applyDerivedAnswers(
  questions,
  answerDocument
) {
  const stats = {
    mapFound:
      Boolean(answerDocument),

    applied: 0,
    suggested: 0,
    missing: 0
  };

  if (!answerDocument) {
    return stats;
  }

  const provenance = {
    kind:
      answerDocument
        ?.provenance
        ?.kind ||
      "ai-derived",

    model:
      answerDocument
        ?.provenance
        ?.model ||
      null,

    official:
      Boolean(
        answerDocument
          ?.provenance
          ?.official
      )
  };

  for (
    const question
    of questions
  ) {
    const entry =
      findDerivedAnswerEntry(
        answerDocument,
        question
      );

    if (!entry) {
      stats.missing++;
      continue;
    }

    const review = {
      source:
        provenance.kind,

      model:
        provenance.model,

      official:
        provenance.official,

      confidence:
        numberOrNull(
          entry.confidence
        ),

      status:
        entry.status ||
        "needsReview",

      reason:
        entry.reason ||
        null
    };

    // Do not overwrite an answer already embedded in the HTML.
    const htmlAlreadyAnswered =
      question
        ?.answer
        ?.mode &&
      question
        .answer
        .mode !==
      "manual";

    if (
      !htmlAlreadyAnswered &&
      entry.status === "ready" &&
      entry.answer
    ) {
      question.answer =
        entry.answer;

      question.answerReview =
        review;

      stats.applied++;
      continue;
    }

    if (
      entry.suggestedAnswer ||
      (
        entry.status !== "ready" &&
        entry.answer
      )
    ) {
      question.suggestedAnswer =
        entry.suggestedAnswer ||
        entry.answer;

      question.answerReview =
        review;

      stats.suggested++;
      continue;
    }

    if (htmlAlreadyAnswered) {
      question.answerReview = {
        ...review,
        status:
          "html-answer-preserved"
      };
    }
  }

  return stats;
}


// ==========================================================
// Number helper
// ==========================================================

function numberOrNull(
  value
) {
  const number =
    Number(
      value
    );

  return Number
    .isFinite(
      number
    )
      ? number
      : null;
}


module.exports = {
  loadDerivedAnswerMap,
  applyDerivedAnswers,
  numberOrNull
};
