// H2-7 — moved unchanged from functions/import-html-exam.js: an exam page read as questions, with nothing stored.

const crypto = require("crypto");
const { parseHtml, findAll, hasClass } = require("./html-dom");
const { buildAnswerMap } = require("./answer-keys");
const { extractQuestion, ensureUniqueSourceQuestionIds } = require("./question-extract");
const { loadDerivedAnswerMap, applyDerivedAnswers } = require("./derived-answers");


// ==========================================================
// Preview summary
// ==========================================================

function summarizeQuestions(
  questions
) {
  const bySection = {};
  const byType = {};

  let answered = 0;
  let manualAnswers = 0;
  let withImages = 0;


  for (
    const question
    of questions
  ) {
    bySection[
      question.section
    ] =
      (
        bySection[
          question.section
        ] || 0
      ) + 1;


    byType[
      question.type
    ] =
      (
        byType[
          question.type
        ] || 0
      ) + 1;


    if (
      question
        .answer
        .mode ===
      "manual"
    ) {
      manualAnswers++;
    }
    else {
      answered++;
    }


    if (
      question
        .imageSources
        .length
    ) {
      withImages++;
    }
  }


  return {
    bySection,
    byType,
    answered,
    manualAnswers,
    withImages
  };
}


function readExamPage(
  html,
  sourceId
) {

  // =================================================
  // Parse HTML
  // =================================================

  const root =
    parseHtml(
      html
    );


  const cards =
    findAll(
      root,
      node =>
        hasClass(
          node,
          "q-card"
        )
    );


  if (
    !cards.length
  ) {
    throw new Error(
      "No .q-card questions were found in the HTML"
    );
  }


  // =================================================
  // Extract answer definitions
  // =================================================

  const answerMap =
    buildAnswerMap(
      html
    );


  // =================================================
  // Extract questions
  // =================================================

  let extracted =
    cards.map(
      (
        card,
        index
      ) =>
        extractQuestion(
          card,
          index + 1,
          answerMap
        )
    );


  extracted =
    ensureUniqueSourceQuestionIds(
      extracted
    );


  // =================================================
  // Optional answer enrichment
  // =================================================

  const derivedAnswerDocument =
    loadDerivedAnswerMap(
      sourceId
    );


  const derivedAnswerStats =
    applyDerivedAnswers(
      extracted,
      derivedAnswerDocument
    );


  // =================================================
  // Source hash
  // =================================================

  const sourceHash =
    crypto
      .createHash(
        "sha256"
      )
      .update(
        html,
        "utf8"
      )
      .digest(
        "hex"
      );


  // =================================================
  // Summary
  // =================================================

  const summary =
    summarizeQuestions(
      extracted
    );


  return {
    extracted,
    derivedAnswerStats,
    sourceHash,
    summary
  };
}


module.exports = {
  readExamPage
};
