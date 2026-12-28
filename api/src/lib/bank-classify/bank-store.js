// H2-7 — moved unchanged from functions/classify-bank-batch.js: what the batch classification reads and writes in the bank.

const { updateSourceQuestions, updateIndexEntries } = require("../bank-index-writes");
const { isPendingIndexQuestion, classificationFromSource, syncIndexQuestion, applyClassificationToSource } = require("./classification");


// ==========================================================
// BLOB HELPERS
// ==========================================================

async function streamToBuffer(stream) {

  const chunks = [];


  for await (const chunk of stream) {

    chunks.push(
      Buffer.from(chunk)
    );
  }


  return Buffer.concat(chunks);
}


async function downloadBlobBuffer(
  containerClient,
  blobName
) {

  const response =
    await containerClient
      .getBlobClient(blobName)
      .download();


  if (!response.readableStreamBody) {

    throw new Error(
      `Could not download ${blobName}`
    );
  }


  return await streamToBuffer(
    response.readableStreamBody
  );
}


async function downloadBlobJson(
  containerClient,
  blobName
) {

  const buffer =
    await downloadBlobBuffer(
      containerClient,
      blobName
    );


  return JSON.parse(
    buffer.toString("utf8")
  );
}


async function repairIndexFromSource({
  bankContainer,
  indexQuestions,
  sourceById,
  sourceId,
  saveToBank
}) {

  // =================================================
  // REPAIR INDEX
  // =================================================

  let repairedIndexEntries =
    0;

  const repairedIds =
    [];


  for (
    const indexQuestion
    of indexQuestions
  ) {

    if (
      indexQuestion.sourceId
        !== sourceId
      ||
      !isPendingIndexQuestion(
        indexQuestion
      )
    ) {

      continue;
    }


    const sourceQuestion =
      sourceById.get(
        indexQuestion.id
      );


    const existing =
      classificationFromSource(
        sourceQuestion
      );


    if (
      !sourceQuestion
      ||
      !existing
    ) {

      continue;
    }


    syncIndexQuestion(

      indexQuestion,

      sourceQuestion,

      existing
    );


    repairedIndexEntries++;

    repairedIds.push(
      indexQuestion.id
    );
  }


  if (
    saveToBank
    &&
    repairedIndexEntries > 0
  ) {

    // Batch-4 data-integrity fix — the repair is re-applied to the CURRENT index entries in one CAS round
    // (no whole-index overwrite of what another request wrote meanwhile).
    await updateIndexEntries(
      bankContainer,
      repairedIds,
      entry => {
        const sourceQuestion =
          sourceById.get(
            entry.id
          );

        const existing =
          classificationFromSource(
            sourceQuestion
          );

        if (
          sourceQuestion
          &&
          existing
        ) {
          syncIndexQuestion(
            entry,
            sourceQuestion,
            existing
          );
        }
      },
      new Date()
        .toISOString()
    );
  }


  return repairedIndexEntries;
}


// The classifications are applied to the documents at hand (the counts of the answer) and then to the stored ones.
async function saveClassifications({
  bankContainer,
  sourceBlob,
  indexQuestions,
  selected,
  classifications,
  model
}) {

  let needsReviewInBatch =
    0;


  const now =
    new Date()
      .toISOString();


  for (
    let i = 0;
    i < selected.length;
    i++
  ) {

    const question =
      selected[i];


    const classification =
      classifications[i];


    applyClassificationToSource(

      question,

      classification,

      model,

      now
    );


    const indexQuestion =
      indexQuestions
        .find(

          item =>
            item.id
            === question.id
        );


    if (indexQuestion) {

      syncIndexQuestion(

        indexQuestion,

        question,

        classification
      );
    }


    if (
      classification.needsReview
    ) {

      needsReviewInBatch++;
    }
  }


  // ------------------------------------------------
  // Save source and index
  // ------------------------------------------------
  // Batch-4 data-integrity fix — the AI call above can take seconds; the classifications are applied to the
  // CURRENT source document and the CURRENT index entries in one CAS round each, so a teacher's edit or an
  // import saved meanwhile is kept (no read-then-overwrite of the whole documents).

  const classificationById =
    new Map(
      selected.map(
        (question, i) => [
          question.id,
          classifications[i]
        ]
      )
    );

  const selectedById =
    new Map(
      selected.map(
        question => [
          question.id,
          question
        ]
      )
    );

  await updateSourceQuestions(
    bankContainer,
    sourceBlob,
    [...classificationById.keys()],
    question =>
      applyClassificationToSource(
        question,
        classificationById.get(
          question.id
        ),
        model,
        now
      ),
    now
  );


  await updateIndexEntries(
    bankContainer,
    [...classificationById.keys()],
    entry =>
      syncIndexQuestion(
        entry,
        selectedById.get(
          entry.id
        ),
        classificationById.get(
          entry.id
        )
      ),
    now
  );


  return needsReviewInBatch;
}


module.exports = {
  downloadBlobBuffer,
  downloadBlobJson,
  repairIndexFromSource,
  saveClassifications
};
