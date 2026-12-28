// H2-7 — moved unchanged from functions/import-html-exam.js: the bank's own shape of an imported exam: its questions, its source document, its index entries.

const crypto = require("crypto");
const { decodeDataImage } = require("./embedded-images");
const { RAW_CONTAINER } = require("./containers");


function toBankQuestions(
  extracted,
  {
    sourceId,
    save,
    assetLookup
  }
) {

  // =================================================
  // Convert extracted questions to bank schema
  // =================================================

  const questions =
    extracted.map(
      question => {

        const assets = [];

        const seen =
          new Set();


        for (
          const source
          of question
            .imageSources
        ) {
          const decoded =
            decodeDataImage(
              source
            );


          if (!decoded) {
            continue;
          }


          const hash =
            crypto
              .createHash(
                "sha256"
              )
              .update(
                decoded.buffer
              )
              .digest(
                "hex"
              );


          if (
            seen.has(
              hash
            )
          ) {
            continue;
          }


          seen.add(
            hash
          );


          if (
            save &&
            assetLookup.has(
              hash
            )
          ) {
            assets.push(
              assetLookup.get(
                hash
              )
            );
          }
          else {
            assets.push({
              id:
                `${sourceId}-img-${hash.slice(
                  0,
                  16
                )}`,

              key:
                hash.slice(
                  0,
                  16
                ),

              previewOnly:
                true,

              contentType:
                decoded
                  .contentType,

              sizeBytes:
                decoded
                  .buffer
                  .length
            });
          }
        }


        return {

          // ------------------------------------------
          // Identity
          // ------------------------------------------

          id:
            `${sourceId}-${question.sourceQuestionId}`,

          sourceId,

          sourceQuestionId:
            question
              .sourceQuestionId,

          questionNumber:
            question
              .questionNumber,


          // ------------------------------------------
          // Structure
          // ------------------------------------------

          section:
            question.section,

          originalSection:
            question
              .originalSection,

          parentGroup:
            null,

          points:
            question.points,


          // ------------------------------------------
          // Content
          // ------------------------------------------

          type:
            question.type,

          originalType:
            question
              .originalType,

          text:
            question.text,

          textHtml:
            question
              .textHtml,

          options:
            question.options,

          fields:
            question.fields,

          parts:
            question.parts,

          answer:
            question.answer,

          suggestedAnswer:
            question
              .suggestedAnswer ||
            null,

          answerReview:
            question
              .answerReview ||
            null,

          hint:
            question.hint,

          assets,


          // ------------------------------------------
          // Flags
          // ------------------------------------------

          flags: {
            hasImage:
              assets.length >
              0,

            hasOptions:
              question
                .options
                .length >
              0,

            isChild:
              false,

            requiresManualReview:
              question
                .answer
                .mode ===
              "manual" ||
              question
                ?.answerReview
                ?.status ===
              "needsReview"
          },


          // ------------------------------------------
          // Classification
          // ------------------------------------------

          classification: {
            topic:
              null,

            secondaryTopics:
              [],

            difficulty:
              null,

            difficultyLabel:
              null,

            difficultyReason:
              null,

            difficultyConfidence:
              null,

            familyKey:
              null,

            status:
              "pending"
          },


          reviewStatus:
            question
              ?.answerReview
              ?.status ===
            "needsReview"
              ? "pending-answer-review"
              : "pending-classification"
        };
      }
    );


  return questions;
}


function buildBankDocument({
  sourceId,
  examCode,
  year,
  variant,
  season,
  title,
  sourceType,
  priority,
  rawBlobName,
  sourceHash,
  now,
  derivedAnswerStats,
  uniqueImages,
  questions
}) {

  const bankDocument = {
    schemaVersion:
      1,

    source: {
      id:
        sourceId,

      examCode,

      year,

      variant:
        variant ||
        null,

      season,

      title,

      sourceType,

      provenance:
        "uploaded-html",

      priority,

      original: {
        container:
          RAW_CONTAINER,

        blobName:
          rawBlobName,

        sha256:
          sourceHash
      },

      processedAt:
        now,

      answerEnrichment:
        derivedAnswerStats
    },


    groups: [],


    questionCount:
      questions.length,


    imageCount:
      uniqueImages.size,


    questions
  };


  return bankDocument;
}


function buildSourceIndexEntries(
  questions,
  {
    sourceId,
    examCode,
    year,
    variant,
    priority
  }
) {

  const sourceIndexEntries =
    questions.map(
      question => ({
        id:
          question.id,

        sourceId,

        year,

        examCode,

        variant:
          variant ||
          null,

        sourcePriority:
          priority,

        questionNumber:
          question
            .questionNumber,

        section:
          question
            .section,

        originalSection:
          question
            .originalSection,

        type:
          question
            .type,

        originalType:
          question
            .originalType,


        // ------------------------------------------
        // Classification starts empty.
        // ------------------------------------------

        topic:
          null,

        secondaryTopics:
          [],

        difficulty:
          null,

        difficultyLabel:
          null,

        familyKey:
          null,


        // ------------------------------------------
        // Other searchable fields
        // ------------------------------------------

        hasImage:
          question
            .flags
            .hasImage,

        assetCount:
          question
            .assets
            .length,

        hasCLI:
          false,

        requiresCalculation:
          false,

        needsReview:
          question
            .flags
            .requiresManualReview,

        reviewStatus:
          question
            .reviewStatus,

        classificationConfidence:
          null,

        answerSource:
          question
            ?.answerReview
            ?.source ||
          null,

        answerConfidence:
          question
            ?.answerReview
            ?.confidence ??
          null,

        answerReviewStatus:
          question
            ?.answerReview
            ?.status ||
          null
      })
    );


  return sourceIndexEntries;
}


module.exports = {
  toBankQuestions,
  buildBankDocument,
  buildSourceIndexEntries
};
