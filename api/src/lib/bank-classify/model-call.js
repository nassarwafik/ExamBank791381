// H2-7 — moved unchanged from functions/classify-bank-batch.js: the call to the model, and the one retry without pictures.

const { buildQuestionText } = require("./model-input");
const { buildBatchSchema, buildInstructions } = require("./model-contract");


async function askModel({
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
}) {

  let imageFallbackUsed =
    false;


  const createClassificationResponse =
    async content =>

      await openai
        .responses
        .create({

          model,


          store:
            false,


          instructions:
            buildInstructions(

              topicsConfig,

              difficultyConfig
            ),


          input: [

            {

              role:
                "user",


              content
            }
          ],


          text: {

            format: {

              type:
                "json_schema",


              name:
                "bank_batch_classification",


              strict:
                true,


              schema:
                buildBatchSchema(

                  topicCodes,

                  selectedIds
                )
            }
          },


          max_output_tokens:
            Math.min(

              10000,

              1800

              +

              selected.length
              *
              650
            )
        });


  // =================================================
  // CALL MODEL
  // =================================================

  let response;


  try {

    response =
      await createClassificationResponse(
        userContent
      );
  }
  catch (error) {

    const errorMessage =
      error instanceof Error

        ? error.message

        : String(
            error || ""
          );


    // ------------------------------------------------
    // Was this an invalid image?
    // ------------------------------------------------

    const invalidImage =
      imageCount > 0

      &&

      /does not represent a valid image|invalid image|image data.*valid image/i
        .test(
          errorMessage
        );


    if (!invalidImage) {

      throw error;
    }


    // ------------------------------------------------
    // Retry without images
    // ------------------------------------------------

    imageFallbackUsed =
      true;


    imageWarnings.push({

      questionId:
        selected[0]
          ?.id
        ||
        null,


      blobName:
        null,


      reason:
        `OpenAI rejected image data: ${errorMessage}`
    });


    const textOnlyUserContent =
      selected.map(

        (
          question,
          i
        ) => ({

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

            "\n\nIMAGE WARNING: This question has stored image data, "

            +

            "but the image could not be decoded by the model. "

            +

            "Classify from textual content only. "

            +

            "Do not invent visual details. "

            +

            "If the image is material, set needsReview=true."
        })
      );


    response =
      await createClassificationResponse(
        textOnlyUserContent
      );
  }


  return {
    response,
    imageFallbackUsed
  };
}


module.exports = {
  askModel
};
