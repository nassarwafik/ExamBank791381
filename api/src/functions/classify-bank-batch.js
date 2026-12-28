const { app } = require("@azure/functions");
const { withCachePolicy } = require("../lib/http-cache");   // Tadris+ P10-I: JSON responses default to private, no-store
const { withAiRateLimit } = require("../lib/ai-rate-limit");   // D3: per-teacher AI rate limit at registration
const { BlobServiceClient } = require("@azure/storage-blob");
// Tadris+ P1-B — operator tool: owner-only once an owner exists (requireOperator; owner decision D9).
const { requireOperator } = require("../lib/identity/operator-gate");
// H2-7 — the bank's storage, the classification and the model's input, contract and call are modules of lib/bank-classify
// (docs/enterprise-h2-7-import-classify-modules.md).
const { isPendingIndexQuestion, isFinalSourceQuestion, normalizeClassification, requireReviewWithoutPictures, countPending, countPendingForSource } = require("../lib/bank-classify/classification");
const { loadConfig } = require("../lib/bank-classify/config");
const { downloadBlobJson, repairIndexFromSource, saveClassifications } = require("../lib/bank-classify/bank-store");
const { buildBatchInput } = require("../lib/bank-classify/model-input");
const { selectBatch, readClassifications } = require("../lib/bank-classify/model-contract");
const { askModel } = require("../lib/bank-classify/model-call");

const BANK_CONTAINER = "bank";
const ASSETS_CONTAINER = "assets";
const INDEX_BLOB = "index/questions-index.json";

const MAX_BATCH_SIZE = 12;
const DEFAULT_BATCH_SIZE = 10;


// ==========================================================
// OPENAI
// ==========================================================

async function createOpenAIClient() {

  const module =
    await import("openai");


  const OpenAI =
    module.default;


  const apiKey =
    process.env.OPENAI_API_KEY;


  if (!apiKey) {

    throw new Error(
      "OPENAI_API_KEY is not configured"
    );
  }


  return new OpenAI({
    apiKey
  });
}


// ==========================================================
// AZURE FUNCTION
// ==========================================================

app.http(
  "classifyBankBatch",
  {

    methods: [
      "POST"
    ],


    authLevel:
      "anonymous",


    route:
      "classify-bank-batch",


    handler:
      withCachePolicy(withAiRateLimit("classify-bank-batch", "ai-bulk", async request => {

        try {

          // =================================================
          // AUTH (teacher/builder session required)
          // =================================================

          const auth =
            await requireOperator(request);

          if (!auth.ok) {
            return auth.response;
          }


          // =================================================
          // ENVIRONMENT
          // =================================================

          const connectionString =
            process.env
              .AZURE_STORAGE_CONNECTION_STRING;


          if (!connectionString) {

            throw new Error(
              "AZURE_STORAGE_CONNECTION_STRING is not configured"
            );
          }


          const model =
            process.env.OPENAI_MODEL
            ||
            "gpt-5.6-terra";


          // =================================================
          // BODY
          // =================================================

          let body = {};


          try {

            body =
              await request.json();
          }
          catch {

            body = {};
          }


          const saveToBank =
            body?.save === true;


          const requestedSourceId =
            body?.sourceId
              ? String(
                  body.sourceId
                )
                  .trim()
              : null;


          const requestedBatchSize =
            Number(
              body?.batchSize
              ||
              DEFAULT_BATCH_SIZE
            );


          const batchSize =
            Math.max(

              1,

              Math.min(

                MAX_BATCH_SIZE,

                Number.isFinite(
                  requestedBatchSize
                )
                  ? Math.floor(
                      requestedBatchSize
                    )
                  : DEFAULT_BATCH_SIZE
              )
            );


          // =================================================
          // CONFIG
          // =================================================

          const topicsConfig =
            loadConfig(
              "topics.json"
            );


          const difficultyConfig =
            loadConfig(
              "difficulty-rubric.json"
            );


          const topicCodes =
            topicsConfig
              .topics
              .map(
                item =>
                  item.code
              );


          // =================================================
          // STORAGE
          // =================================================

          const blobServiceClient =
            BlobServiceClient
              .fromConnectionString(
                connectionString
              );


          const bankContainer =
            blobServiceClient
              .getContainerClient(
                BANK_CONTAINER
              );


          const assetsContainer =
            blobServiceClient
              .getContainerClient(
                ASSETS_CONTAINER
              );


          // =================================================
          // INDEX
          // =================================================

          const indexDocument =
            await downloadBlobJson(
              bankContainer,
              INDEX_BLOB
            );


          const indexQuestions =
            Array.isArray(
              indexDocument.questions
            )
              ? indexDocument.questions
              : [];


          // =================================================
          // TOTAL PENDING
          // =================================================

          const initialPending =
            countPending(
              indexDocument
            );


          if (
            initialPending === 0
          ) {

            return {

              status:
                200,


              jsonBody: {

                ok:
                  true,


                complete:
                  true,


                previewOnly:
                  !saveToBank,


                savedToBank:
                  false,


                remainingPending:
                  0,


                message:
                  "No pending questions remain."
              }
            };
          }


          // =================================================
          // SOURCE
          // =================================================

          let sourceId =
            requestedSourceId;


          if (!sourceId) {

            const firstPending =
              indexQuestions
                .find(
                  isPendingIndexQuestion
                );


            sourceId =
              firstPending
                ?.sourceId
              ||
              null;
          }


          if (!sourceId) {

            throw new Error(
              "Could not resolve a pending sourceId"
            );
          }


          const sourceBlob =
            `sources/${sourceId}.json`;


          const bankDocument =
            await downloadBlobJson(
              bankContainer,
              sourceBlob
            );


          const sourceQuestions =
            Array.isArray(
              bankDocument.questions
            )
              ? bankDocument.questions
              : [];


          const sourceById =
            new Map(

              sourceQuestions.map(

                question => [

                  question.id,

                  question
                ]
              )
            );


          const repairedIndexEntries =
            await repairIndexFromSource({
              bankContainer,
              indexQuestions,
              sourceById,
              sourceId,
              saveToBank
            });


          // =================================================
          // PENDING IN SOURCE
          // =================================================

          const pendingIndexForSource =
            indexQuestions
              .filter(

                question =>

                  question.sourceId
                    === sourceId

                  &&

                  isPendingIndexQuestion(
                    question
                  )
              );


          const pendingSourceQuestions =
            pendingIndexForSource

              .map(

                indexQuestion =>

                  sourceById.get(
                    indexQuestion.id
                  )
              )

              .filter(

                question =>

                  question

                  &&

                  !isFinalSourceQuestion(
                    question
                  )
              );


          // =================================================
          // SOURCE COMPLETE
          // =================================================

          if (
            pendingSourceQuestions.length
            === 0
          ) {

            const remainingPending =
              countPending(
                indexDocument
              );


            return {

              status:
                200,


              jsonBody: {

                ok:
                  true,


                complete:
                  remainingPending
                    === 0,


                previewOnly:
                  !saveToBank,


                savedToBank:
                  saveToBank
                  &&
                  repairedIndexEntries
                    > 0,


                sourceId,


                repairedIndexEntries,


                processed:
                  0,


                remainingPending,


                remainingInSource:
                  countPendingForSource(
                    indexDocument,
                    sourceId
                  ),


                message:
                  repairedIndexEntries
                    > 0

                    ? "Index repaired from source classifications; no new model classification in this call."

                    : "No pending source questions found for this source."
              }
            };
          }


          // =================================================
          // SELECT QUESTIONS
          // =================================================

          const selected =
            selectBatch(
              pendingSourceQuestions,
              batchSize
            );


          const selectedIds =
            selected.map(
              question =>
                question.id
            );


          const batchInput =
            await buildBatchInput(
              selected,
              assetsContainer
            );


          const {
            userContent,
            imageCount,
            imageWarnings
          } =
            batchInput;


          // =================================================
          // OPENAI
          // =================================================

          const openai =
            await createOpenAIClient();


          const answered =
            await askModel({
              openai,
              model,
              topicsConfig,
              difficultyConfig,
              topicCodes,
              selected,
              selectedIds,
              userContent,
              imageCount,
              imageWarnings
            });


          const imageFallbackUsed =
            batchInput.imageFallbackUsed
            ||
            answered.imageFallbackUsed;


          const byQuestionId =
            readClassifications(
              answered.response,
              selected,
              selectedIds
            );


          // =================================================
          // NORMALIZE CLASSIFICATIONS
          // =================================================

          const classifications =
            selected.map(

              question =>

                normalizeClassification(

                  byQuestionId.get(
                    question.id
                  ),

                  question,

                  difficultyConfig
                )
            );


          // =================================================
          // FORCE REVIEW FOR INVALID IMAGE
          // =================================================

          if (
            imageFallbackUsed
          ) {

            requireReviewWithoutPictures(
              selected,
              classifications
            );
          }


          // =================================================
          // SAVE
          // =================================================

          let needsReviewInBatch =
            0;


          if (saveToBank) {

            needsReviewInBatch =
              await saveClassifications({
                bankContainer,
                sourceBlob,
                indexQuestions,
                selected,
                classifications,
                model
              });
          }
          else {

            needsReviewInBatch =
              classifications
                .filter(

                  classification =>
                    classification
                      .needsReview
                )
                .length;
          }


          // =================================================
          // PROGRESS
          // =================================================

          const remainingPending =
            saveToBank

              ? countPending(
                  indexDocument
                )

              : initialPending;


          const remainingInSource =
            saveToBank

              ? countPendingForSource(

                  indexDocument,

                  sourceId
                )

              : pendingIndexForSource
                  .length;


          // =================================================
          // RESULT
          // =================================================

          return {

            status:
              200,


            jsonBody: {

              ok:
                true,


              previewOnly:
                !saveToBank,


              savedToBank:
                saveToBank,


              complete:
                saveToBank
                &&
                remainingPending
                  === 0,


              model,


              sourceId,


              sourceBlob,


              batchSizeRequested:
                batchSize,


              processed:
                selected.length,


              imageQuestionsInBatch:
                selected
                  .filter(

                    question =>
                      Array.isArray(
                        question.assets
                      )

                      &&

                      question.assets.length
                        > 0
                  )
                  .length,


              imageCount,


              imageFallbackUsed,


              imageWarnings,


              repairedIndexEntries,


              needsReviewInBatch,


              remainingInSource,


              remainingPending,


              initialPending,


              classifications,


              message:
                saveToBank

                  ? "Batch classified and saved to bank."

                  : "Batch classification preview completed; nothing was saved."
            }
          };
        }
        catch {

          // =================================================
          // ERROR
          // =================================================

          return {

            status:
              500,


            jsonBody: {

              ok:
                false,


              error: "تعذر تنفيذ التصنيف الجماعي حاليًا."
            }
          };
        }
      }))
  }
);
