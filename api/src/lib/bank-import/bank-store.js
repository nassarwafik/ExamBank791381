// H2-7 — moved unchanged from functions/import-html-exam.js: the storage of an imported exam. Nothing here reads the page.

const { BlobServiceClient } = require("@azure/storage-blob");
const { replaceSourceInIndex } = require("../bank-index-writes");
const { buildBankDocument, buildSourceIndexEntries } = require("./bank-documents");
const { RAW_CONTAINER, BANK_CONTAINER, ASSETS_CONTAINER } = require("./containers");


// ==========================================================
// Upload helpers
// ==========================================================

async function uploadText(
  containerClient,
  blobName,
  text,
  contentType
) {
  const blockBlobClient =
    containerClient
      .getBlockBlobClient(
        blobName
      );

  await blockBlobClient.uploadData(
    Buffer.from(
      text,
      "utf8"
    ),
    {
      blobHTTPHeaders: {
        blobContentType:
          contentType
      }
    }
  );
}


async function uploadJson(
  containerClient,
  blobName,
  value
) {
  await uploadText(
    containerClient,
    blobName,
    JSON.stringify(
      value,
      null,
      2
    ),
    "application/json; charset=utf-8"
  );
}


function openContainers(
  save
) {

  // =================================================
  // Storage
  //
  // Preview mode must not require or touch Blob Storage.
  // =================================================

  let rawContainer =
    null;

  let bankContainer =
    null;

  let assetsContainer =
    null;


  if (save) {
    const connectionString =
      process.env
        .AZURE_STORAGE_CONNECTION_STRING;


    if (
      !connectionString
    ) {
      throw new Error(
        "AZURE_STORAGE_CONNECTION_STRING is not configured"
      );
    }


    const blobServiceClient =
      BlobServiceClient
        .fromConnectionString(
          connectionString
        );


    rawContainer =
      blobServiceClient
        .getContainerClient(
          RAW_CONTAINER
        );


    bankContainer =
      blobServiceClient
        .getContainerClient(
          BANK_CONTAINER
        );


    assetsContainer =
      blobServiceClient
        .getContainerClient(
          ASSETS_CONTAINER
        );
  }


  return {
    rawContainer,
    bankContainer,
    assetsContainer
  };
}


async function saveEmbeddedImages(
  {
    rawContainer,
    bankContainer,
    assetsContainer
  },
  uniqueImages,
  {
    sourceId,
    examCode,
    year,
    variant
  }
) {

  const assetLookup =
    new Map();


  await Promise.all([
    rawContainer
      .createIfNotExists(),

    bankContainer
      .createIfNotExists(),

    assetsContainer
      .createIfNotExists()
  ]);


  for (
    const [
      hash,
      decoded
    ]
    of uniqueImages.entries()
  ) {
    const blobName =
      `${examCode}/${year}/${variant || "main"}/${hash.slice(
        0,
        20
      )}${decoded.extension}`;


    const blockBlobClient =
      assetsContainer
        .getBlockBlobClient(
          blobName
        );


    await blockBlobClient
      .uploadData(
        decoded.buffer,
        {
          blobHTTPHeaders: {
            blobContentType:
              decoded
                .contentType
          }
        }
      );


    assetLookup.set(
      hash,
      {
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

        container:
          ASSETS_CONTAINER,

        blobName,

        contentType:
          decoded
            .contentType,

        sizeBytes:
          decoded
            .buffer
            .length
      }
    );
  }


  return assetLookup;
}


async function saveImportedExam(
  {
    rawContainer,
    bankContainer
  },
  {
    html,
    rawBlobName,
    sourceBlobName,
    ...exam
  }
) {

  // ------------------------------------------------
  // Original HTML
  // ------------------------------------------------

  await uploadText(
    rawContainer,
    rawBlobName,
    html,
    "text/html; charset=utf-8"
  );


  // ------------------------------------------------
  // Source document
  // ------------------------------------------------

  const bankDocument =
    buildBankDocument({
      ...exam,
      rawBlobName
    });


  await uploadJson(
    bankContainer,
    sourceBlobName,
    bankDocument
  );


  // =================================================
  // Update global question index
  // =================================================

  const sourceIndexEntries =
    buildSourceIndexEntries(
      exam.questions,
      exam
    );


  // Batch-4 data-integrity fix — replace only this source's entries, inside one CAS round on the CURRENT
  // index: entries another request wrote since this import started are kept (no read-then-overwrite).
  await replaceSourceInIndex(
    bankContainer,
    exam.sourceId,
    sourceIndexEntries,
    exam.now
  );
}


module.exports = {
  openContainers,
  saveEmbeddedImages,
  saveImportedExam
};
