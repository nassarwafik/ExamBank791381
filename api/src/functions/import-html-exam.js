const { app } = require("@azure/functions");
const { withCachePolicy } = require("../lib/http-cache");   // Tadris+ P10-I: JSON responses default to private, no-store
// Tadris+ P1-B — operator tool: owner-only once an owner exists (requireOperator; owner decision D9).
const { requireOperator } = require("../lib/identity/operator-gate");
const { isSafeSegment } = require("../lib/blob-names");
// H2-7 — reading the page, the bank's own shape and the storage are modules of lib/bank-import (docs/enterprise-h2-7-import-classify-modules.md).
const { readExamPage } = require("../lib/bank-import/exam-page");
const { numberOrNull } = require("../lib/bank-import/derived-answers");
const { collectEmbeddedImages } = require("../lib/bank-import/embedded-images");
const { toBankQuestions } = require("../lib/bank-import/bank-documents");
const { openContainers, saveEmbeddedImages, saveImportedExam } = require("../lib/bank-import/bank-store");


const INDEX_BLOB =
  "index/questions-index.json";


// ==========================================================
// Build source ID
// ==========================================================

function buildSourceId(
  examCode,
  year,
  variant
) {
  return [
    examCode,
    year,
    variant
  ]
    .filter(
      value =>
        String(
          value || ""
        )
          .trim()
    )
    .map(
      value =>
        String(
          value
        )
          .trim()
    )
    .join("-");
}


// ==========================================================
// Boolean query helper
// ==========================================================

function booleanQuery(
  value,
  defaultValue = false
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return defaultValue;
  }


  return [
    "1",
    "true",
    "yes",
    "on"
  ]
    .includes(
      String(
        value
      )
        .toLowerCase()
    );
}


// ==========================================================
// Main Azure Function
// ==========================================================

app.http(
  "importHtmlExam",
  {
    methods: [
      "POST"
    ],

    authLevel:
      "anonymous",

    route:
      "import-html-exam",


    handler:
      withCachePolicy(async request => {
        try {

          // =================================================
          // Authentication (teacher/builder session required)
          // =================================================

          const auth =
            await requireOperator(request);

          if (!auth.ok) {
            return auth.response;
          }


          // =================================================
          // Query parameters
          // =================================================

          const url =
            new URL(
              request.url
            );


          const examCode =
            String(
              url.searchParams.get(
                "examCode"
              ) || ""
            )
              .trim();


          const year =
            Number(
              url.searchParams.get(
                "year"
              )
            );


          const variant =
            String(
              url.searchParams.get(
                "variant"
              ) || ""
            )
              .trim();


          const suppliedSourceId =
            String(
              url.searchParams.get(
                "sourceId"
              ) || ""
            )
              .trim();


          const sourceId =
            suppliedSourceId ||
            buildSourceId(
              examCode,
              year,
              variant
            );


          // Batch-1 security fix — these values become blob names (sources/<sourceId>.json, html/<sourceId>.html and the
          // embedded images <examCode>/<year>/<variant>/…): each must be ONE safe segment, or a "../" value would write any
          // document in the account.
          if (
            [examCode, variant, suppliedSourceId].some(value => value && !isSafeSegment(value)) ||
            !isSafeSegment(sourceId, 200)
          ) {
            return {
              status: 400,

              jsonBody: {
                ok:
                  false,

                error: "معرّف المصدر غير صالح."
              }
            };
          }


          const save =
            booleanQuery(
              url.searchParams.get(
                "save"
              ),
              false
            );


          const priority =
            numberOrNull(
              url.searchParams.get(
                "priority"
              )
            ) ?? 80;


          const sourceType =
            String(
              url.searchParams.get(
                "sourceType"
              ) ||
              "exam-html"
            )
              .trim();


          const season =
            String(
              url.searchParams.get(
                "season"
              ) ||
              "صيف"
            )
              .trim();


          const title =
            String(
              url.searchParams.get(
                "title"
              ) ||
              sourceId
            )
              .trim();


          // =================================================
          // Validate metadata
          // =================================================

          if (!examCode) {
            throw new Error(
              "examCode is required"
            );
          }


          if (
            !Number.isInteger(
              year
            ) ||
            year < 2000 ||
            year > 2100
          ) {
            throw new Error(
              "A valid year is required"
            );
          }


          if (!sourceId) {
            throw new Error(
              "sourceId could not be determined"
            );
          }


          // =================================================
          // Read HTML body
          // =================================================

          const html =
            await request.text();


          if (
            !html ||
            html.length < 100
          ) {
            throw new Error(
              "HTML body is empty or too small"
            );
          }


          // =================================================
          // Read the page
          // =================================================

          const {
            extracted,
            derivedAnswerStats,
            sourceHash,
            summary
          } =
            readExamPage(
              html,
              sourceId
            );


          const now =
            new Date()
              .toISOString();


          const containers =
            openContainers(
              save
            );


          const uniqueImages =
            collectEmbeddedImages(
              extracted
            );


          const assetLookup =
            save
              ? await saveEmbeddedImages(
                  containers,
                  uniqueImages,
                  {
                    sourceId,
                    examCode,
                    year,
                    variant
                  }
                )
              : new Map();


          const questions =
            toBankQuestions(
              extracted,
              {
                sourceId,
                save,
                assetLookup
              }
            );


          // =================================================
          // Destination blob names
          // =================================================

          const rawBlobName =
            `html/${sourceId}.html`;


          const sourceBlobName =
            `sources/${sourceId}.json`;


          // =================================================
          // Save to bank
          // =================================================

          if (save) {

            await saveImportedExam(
              containers,
              {
                html,
                rawBlobName,
                sourceBlobName,
                sourceId,
                examCode,
                year,
                variant,
                season,
                title,
                sourceType,
                priority,
                sourceHash,
                now,
                derivedAnswerStats,
                uniqueImages,
                questions
              }
            );
          }


          // =================================================
          // Result
          // =================================================

          return {
            status: 200,

            jsonBody: {
              ok:
                true,

              previewOnly:
                !save,

              savedToBank:
                save,


              source: {
                sourceId,

                examCode,

                year,

                variant:
                  variant ||
                  null,

                title,

                sha256:
                  sourceHash
              },


              questions: {
                total:
                  questions.length,

                ...summary,

                manualAnswerQuestionIds:
                  questions
                    .filter(
                      question =>
                        question
                          .answer
                          .mode ===
                        "manual"
                    )
                    .map(
                      question =>
                        question.id
                    )
              },


              answerEnrichment:
                derivedAnswerStats,


              assets: {
                uniqueEmbeddedImages:
                  uniqueImages.size,

                uploaded:
                  save
                    ? uniqueImages
                        .size
                    : 0
              },


              bank:
                save
                  ? {
                      sourceBlob:
                        sourceBlobName,

                      indexBlob:
                        INDEX_BLOB,

                      rawBlob:
                        rawBlobName
                    }
                  : null,


              message:
                save
                  ? "HTML exam imported into the bank."
                  : "HTML exam preview completed; nothing was saved."
            }
          };
        }


        catch {
          return {
            status: 500,

            jsonBody: {
              ok:
                false,

              error: "تعذر استيراد ملف HTML حاليًا."
            }
          };
        }
      })
  }
);
