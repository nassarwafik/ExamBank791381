// H2-7 — moved unchanged from functions/classify-bank-batch.js: a question's classification: pending or final, normalized, and copied to the source and the index.


// ==========================================================
// STATUS HELPERS
// ==========================================================

function isFinalReviewStatus(value) {

  return (
    value === "classified" ||
    value === "needs-review"
  );
}


function isPendingIndexQuestion(
  question
) {

  return !isFinalReviewStatus(
    question?.reviewStatus
  );
}


function isFinalSourceQuestion(
  question
) {

  return (
    isFinalReviewStatus(
      question?.reviewStatus
    )
    ||
    isFinalReviewStatus(
      question
        ?.classification
        ?.status
    )
  );
}


function normalizeKnownSection(
  section
) {

  if (
    section === "BASIC" ||
    section === "INFRASTRUCTURE"
  ) {

    return section;
  }


  return null;
}


// ==========================================================
// NORMALIZE FAMILY KEY
// ==========================================================

function normalizeFamilyKey(value) {

  return String(
    value || ""
  )
    .trim()
    .toLowerCase()
    .replace(
      /[^a-z0-9]+/g,
      "-"
    )
    .replace(
      /^-+|-+$/g,
      ""
    )
    .slice(
      0,
      120
    )
    ||
    "other-networking";
}


// ==========================================================
// NORMALIZE CLASSIFICATION
// ==========================================================

function normalizeClassification(
  raw,
  question,
  difficultyConfig
) {

  const primaryTopic =
    raw.primaryTopic;


  const difficulty =
    Number(
      raw.difficulty
    );


  const level =
    difficultyConfig
      .levels[
        String(
          difficulty
        )
      ];


  const needsReview =
    raw.needsReview === true;


  const secondaryTopics =
    [
      ...new Set(

        (
          Array.isArray(
            raw.secondaryTopics
          )
            ? raw.secondaryTopics
            : []
        )
          .filter(
            value =>
              value
              &&
              value !== primaryTopic
          )
      )
    ]
      .slice(
        0,
        3
      );


  return {

    questionId:
      question.id,


    section:
      normalizeKnownSection(
        question.section
      )
      ||
      raw.section,


    primaryTopic,


    secondaryTopics,


    difficulty,


    difficultyLabel:
      level?.label
      ||
      "",


    difficultyReason:
      String(
        raw.difficultyReason
        ||
        ""
      )
        .trim(),


    difficultyConfidence:
      Math.max(
        0,
        Math.min(
          1,
          Number(
            raw.difficultyConfidence
          )
          ||
          0
        )
      ),


    familyKey:
      normalizeFamilyKey(
        raw.familyKey
      ),


    hasCLI:
      raw.hasCLI === true,


    requiresCalculation:
      raw.requiresCalculation
      === true,


    needsReview,


    reviewReason:
      needsReview
        ? String(
            raw.reviewReason
            ||
            ""
          )
            .trim()
        : ""
  };
}


// ==========================================================
// EXISTING SOURCE CLASSIFICATION
// ==========================================================

function classificationFromSource(
  question
) {

  const classification =
    question?.classification;


  if (
    !classification
    ||
    !isFinalReviewStatus(
      classification.status
      ||
      question.reviewStatus
    )
  ) {

    return null;
  }


  return {

    section:
      normalizeKnownSection(
        question.section
      )
      ||
      question.section
      ||
      "LEGACY",


    primaryTopic:
      classification.topic
      ??
      question.topic
      ??
      null,


    secondaryTopics:
      classification.secondaryTopics
      ??
      question.secondaryTopics
      ??
      [],


    difficulty:
      classification.difficulty
      ??
      question.difficulty
      ??
      null,


    difficultyLabel:
      classification.difficultyLabel
      ??
      question.difficultyLabel
      ??
      null,


    difficultyConfidence:
      classification.difficultyConfidence
      ??
      question.difficultyConfidence
      ??
      null,


    familyKey:
      classification.familyKey
      ??
      question.familyKey
      ??
      null,


    hasCLI:
      question
        .flags
        ?.hasCLI
      === true,


    requiresCalculation:
      question
        .flags
        ?.requiresCalculation
      === true,


    needsReview:
      classification.needsReview
      === true
      ||
      question.reviewStatus
      === "needs-review",


    reviewStatus:
      question.reviewStatus
      ||
      classification.status
  };
}


// ==========================================================
// SYNC INDEX
// ==========================================================

function syncIndexQuestion(
  indexQuestion,
  sourceQuestion,
  classification
) {

  indexQuestion.section =
    classification.section;


  indexQuestion.topic =
    classification.primaryTopic;


  indexQuestion.secondaryTopics =
    classification.secondaryTopics;


  indexQuestion.difficulty =
    classification.difficulty;


  indexQuestion.difficultyLabel =
    classification.difficultyLabel;


  indexQuestion.familyKey =
    classification.familyKey;


  indexQuestion.hasCLI =
    classification.hasCLI;


  indexQuestion.requiresCalculation =
    classification.requiresCalculation;


  indexQuestion.needsReview =
    classification.needsReview;


  indexQuestion.reviewStatus =
    sourceQuestion.reviewStatus;


  indexQuestion.classificationConfidence =
    classification.difficultyConfidence;
}


// ==========================================================
// SAVE CLASSIFICATION TO SOURCE
// ==========================================================

function applyClassificationToSource(
  question,
  classification,
  model,
  now
) {

  question.section =
    classification.section;


  question.topic =
    classification.primaryTopic;


  question.secondaryTopics =
    classification.secondaryTopics;


  question.difficulty =
    classification.difficulty;


  question.difficultyLabel =
    classification.difficultyLabel;


  question.difficultyReason =
    classification.difficultyReason;


  question.difficultyConfidence =
    classification.difficultyConfidence;


  question.familyKey =
    classification.familyKey;


  if (!question.flags) {

    question.flags = {};
  }


  question.flags.hasCLI =
    classification.hasCLI;


  question.flags.requiresCalculation =
    classification.requiresCalculation;


  question.reviewStatus =
    classification.needsReview
      ? "needs-review"
      : "classified";


  question.classification = {

    topic:
      classification.primaryTopic,


    secondaryTopics:
      classification.secondaryTopics,


    difficulty:
      classification.difficulty,


    difficultyLabel:
      classification.difficultyLabel,


    difficultyReason:
      classification.difficultyReason,


    difficultyConfidence:
      classification.difficultyConfidence,


    familyKey:
      classification.familyKey,


    needsReview:
      classification.needsReview,


    reviewReason:
      classification.reviewReason,


    status:
      question.reviewStatus,


    model,


    classifiedAt:
      now
  };
}


// ==========================================================
// PENDING COUNTERS
// ==========================================================

function countPending(
  indexDocument
) {

  const questions =
    Array.isArray(
      indexDocument.questions
    )
      ? indexDocument.questions
      : [];


  return questions
    .filter(
      isPendingIndexQuestion
    )
    .length;
}


function countPendingForSource(
  indexDocument,
  sourceId
) {

  const questions =
    Array.isArray(
      indexDocument.questions
    )
      ? indexDocument.questions
      : [];


  return questions
    .filter(
      question =>
        question.sourceId
          === sourceId
        &&
        isPendingIndexQuestion(
          question
        )
    )
    .length;
}


function requireReviewWithoutPictures(
  selected,
  classifications
) {

  for (
    let i = 0;
    i < selected.length;
    i++
  ) {

    const question =
      selected[i];


    if (
      !Array.isArray(
        question.assets
      )
      ||
      question.assets.length
        === 0
    ) {

      continue;
    }


    const classification =
      classifications[i];


    classification.needsReview =
      true;


    classification.difficultyConfidence =
      Math.min(

        classification
          .difficultyConfidence,

        0.65
      );


    classification.reviewReason =

      "تم التصنيف اعتمادًا على النص لأن صورة مخزنة للسؤال لم تكن صالحة للقراءة؛ يُنصح بمراجعة السؤال والصورة يدويًا.";
  }
}


module.exports = {
  isPendingIndexQuestion,
  isFinalSourceQuestion,
  normalizeClassification,
  requireReviewWithoutPictures,
  classificationFromSource,
  syncIndexQuestion,
  applyClassificationToSource,
  countPending,
  countPendingForSource
};
