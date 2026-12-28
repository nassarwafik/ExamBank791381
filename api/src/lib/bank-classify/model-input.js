// H2-7 — moved unchanged from functions/classify-bank-batch.js: what the model is given: the text of each question and its pictures.

const { downloadBlobBuffer } = require("./bank-store");


// ==========================================================
// QUESTION TEXT
// ==========================================================

function buildQuestionText(
  question
) {

  const lines = [];


  lines.push(
    `Question ID: ${question.id}`
  );


  lines.push(
    `Source ID: ${question.sourceId || ""}`
  );


  lines.push(
    `Question number: ${question.questionNumber || ""}`
  );


  lines.push(
    `Current section: ${question.section || "UNKNOWN"}`
  );


  lines.push(
    `Question type: ${question.type || ""}`
  );


  lines.push(
    `Original type: ${question.originalType || ""}`
  );


  lines.push("");
  lines.push("QUESTION:");

  lines.push(
    question.text || ""
  );


  // --------------------------------------------------------
  // Parent context
  // --------------------------------------------------------

  if (question.parentGroup) {

    lines.push("");

    lines.push(
      "PARENT / GROUP CONTEXT:"
    );


    lines.push(
      JSON.stringify(
        question.parentGroup,
        null,
        2
      )
    );
  }


  // --------------------------------------------------------
  // Options
  // --------------------------------------------------------

  if (
    Array.isArray(
      question.options
    )
    &&
    question.options.length > 0
  ) {

    lines.push("");
    lines.push("OPTIONS:");


    for (
      const option
      of question.options
    ) {

      lines.push(
        `${option.label}: ${option.text}`
      );
    }
  }


  // --------------------------------------------------------
  // Fields
  // --------------------------------------------------------

  if (
    Array.isArray(
      question.fields
    )
    &&
    question.fields.length > 0
  ) {

    lines.push("");
    lines.push("FIELDS:");


    for (
      const field
      of question.fields
    ) {

      lines.push(
        `${field.order}. ${field.label}`
      );
    }
  }


  // --------------------------------------------------------
  // Parts
  // --------------------------------------------------------

  if (
    Array.isArray(
      question.parts
    )
    &&
    question.parts.length > 0
  ) {

    lines.push("");
    lines.push("PARTS:");


    for (
      const part
      of question.parts
    ) {

      lines.push(
        `${part.order}. ${part.label}`
      );


      if (
        Array.isArray(
          part.options
        )
      ) {

        for (
          const option
          of part.options
        ) {

          lines.push(
            `   ${option.label}: ${option.text}`
          );
        }
      }
    }
  }


  // --------------------------------------------------------
  // Answer
  // --------------------------------------------------------

  lines.push("");
  lines.push("ANSWER MODEL:");


  lines.push(
    JSON.stringify(
      question.answer || {},
      null,
      2
    )
  );


  // --------------------------------------------------------
  // Flags
  // --------------------------------------------------------

  lines.push("");
  lines.push("QUESTION FLAGS:");


  lines.push(
    JSON.stringify(
      question.flags || {},
      null,
      2
    )
  );


  return lines.join("\n");
}


// ==========================================================
// IMAGE VALIDATION
// ==========================================================

function detectImageContentType(
  buffer
) {

  if (
    !Buffer.isBuffer(buffer)
    ||
    buffer.length < 4
  ) {

    return null;
  }


  // --------------------------------------------------------
  // PNG
  // --------------------------------------------------------

  if (
    buffer.length >= 8
    &&
    buffer[0] === 0x89
    &&
    buffer[1] === 0x50
    &&
    buffer[2] === 0x4e
    &&
    buffer[3] === 0x47
    &&
    buffer[4] === 0x0d
    &&
    buffer[5] === 0x0a
    &&
    buffer[6] === 0x1a
    &&
    buffer[7] === 0x0a
  ) {

    return "image/png";
  }


  // --------------------------------------------------------
  // JPEG
  // --------------------------------------------------------

  if (
    buffer.length >= 3
    &&
    buffer[0] === 0xff
    &&
    buffer[1] === 0xd8
    &&
    buffer[2] === 0xff
  ) {

    return "image/jpeg";
  }


  // --------------------------------------------------------
  // GIF
  // --------------------------------------------------------

  if (
    buffer.length >= 6
  ) {

    const header =
      buffer
        .subarray(
          0,
          6
        )
        .toString(
          "ascii"
        );


    if (
      header === "GIF87a"
      ||
      header === "GIF89a"
    ) {

      return "image/gif";
    }
  }


  // --------------------------------------------------------
  // WEBP
  // --------------------------------------------------------

  if (
    buffer.length >= 12
    &&
    buffer
      .subarray(
        0,
        4
      )
      .toString(
        "ascii"
      )
      === "RIFF"
    &&
    buffer
      .subarray(
        8,
        12
      )
      .toString(
        "ascii"
      )
      === "WEBP"
  ) {

    return "image/webp";
  }


  return null;
}


// ==========================================================
// IMAGES
// ==========================================================

async function buildImageInputs(
  question,
  assetsContainer
) {

  const inputs = [];
  const warnings = [];


  if (
    !Array.isArray(
      question.assets
    )
  ) {

    return {
      inputs,
      warnings
    };
  }


  for (
    const asset
    of question.assets
  ) {

    if (!asset?.blobName) {

      continue;
    }


    try {

      const buffer =
        await downloadBlobBuffer(
          assetsContainer,
          asset.blobName
        );


      const contentType =
        detectImageContentType(
          buffer
        );


      // ----------------------------------------------------
      // Invalid image
      // ----------------------------------------------------

      if (!contentType) {

        warnings.push({

          blobName:
            asset.blobName,

          reason:
            "Stored blob bytes are not a supported PNG/JPEG/GIF/WEBP image."
        });


        continue;
      }


      // ----------------------------------------------------
      // Valid image
      // ----------------------------------------------------

      const dataUrl =
        `data:${contentType};base64,`
        +
        buffer.toString(
          "base64"
        );


      inputs.push({

        type:
          "input_image",

        image_url:
          dataUrl,

        detail:
          "high"
      });
    }
    catch (error) {

      warnings.push({

        blobName:
          asset.blobName,

        reason:
          error instanceof Error
            ? error.message
            : String(error)
      });
    }
  }


  return {
    inputs,
    warnings
  };
}


async function buildBatchInput(
  selected,
  assetsContainer
) {

  const userContent = [];


  let imageCount =
    0;


  let imageWarnings =
    [];


  let imageFallbackUsed =
    false;


  for (
    let i = 0;
    i < selected.length;
    i++
  ) {

    const question =
      selected[i];


    // ------------------------------------------------
    // Question text
    // ------------------------------------------------

    userContent.push({

      type:
        "input_text",


      text:

        `===== QUESTION ${i + 1} OF ${selected.length} =====\n`

        +

        `Return classification for questionId exactly: ${question.id}\n\n`

        +

        buildQuestionText(
          question
        )

        +

        "\n\nAny valid images immediately following this text belong only to this question."
    });


    // ------------------------------------------------
    // Images
    // ------------------------------------------------

    const imageResult =
      await buildImageInputs(

        question,

        assetsContainer
      );


    imageCount +=
      imageResult
        .inputs
        .length;


    // ------------------------------------------------
    // Invalid image found
    // ------------------------------------------------

    if (
      imageResult
        .warnings
        .length > 0
    ) {

      imageFallbackUsed =
        true;


      imageWarnings.push(

        ...imageResult
          .warnings
          .map(

            warning => ({

              questionId:
                question.id,

              ...warning
            })
          )
      );


      userContent.push({

        type:
          "input_text",


        text:

          "IMAGE WARNING: One or more stored images for this question could not be decoded. "

          +

          "Use only textual information that is actually available. "

          +

          "Do not invent missing visual details. "

          +

          "If the missing image is material to classification, set needsReview=true."
      });
    }


    userContent.push(
      ...imageResult.inputs
    );
  }


  return {
    userContent,
    imageCount,
    imageWarnings,
    imageFallbackUsed
  };
}


module.exports = {
  buildQuestionText,
  buildBatchInput
};
