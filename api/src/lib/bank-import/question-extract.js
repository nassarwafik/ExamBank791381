// H2-7 — moved unchanged from functions/import-html-exam.js: one question of an exam page, and the uniqueness of its id.

const { hasClass, findAll, findFirst, textContent, innerHtml } = require("./html-dom");
const { getSectionInfo, getControls, getOptionNodes, getControlLabel, parsePoints } = require("./question-controls");
const { findRawAnswer, toStandardAnswer } = require("./question-answer");


// ==========================================================
// Question type, options and fields
// ==========================================================

function readQuestionShape(
  card
) {

  const optionNodes =
    getOptionNodes(
      card
    );


  const controls =
    getControls(
      card
    );


  const radioControls =
    controls.filter(
      control =>
        control.tag ===
          "input" &&
        String(
          control.attrs.type ||
          ""
        )
          .toLowerCase()
        ===
          "radio"
    );


  const nonRadioControls =
    controls.filter(
      control =>
        !(
          control.tag ===
            "input" &&
          String(
            control.attrs.type ||
            ""
          )
            .toLowerCase()
          ===
            "radio"
        )
    );


  // --------------------------------------------------------
  // Radio groups
  // --------------------------------------------------------

  const radioGroups = {};


  for (
    const radio
    of radioControls
  ) {
    const name =
      radio.attrs.name ||
      "__radio";


    if (
      !radioGroups[
        name
      ]
    ) {
      radioGroups[
        name
      ] = [];
    }


    radioGroups[
      name
    ].push(
      radio
    );
  }


  // --------------------------------------------------------
  // Detect question type
  // --------------------------------------------------------

  let type =
    "other";

  let options = [];

  const fields = [];


  // --------------------------------------------------------
  // Single MCQ
  // --------------------------------------------------------

  if (
    optionNodes.length &&
    Object.keys(
      radioGroups
    ).length === 1 &&
    nonRadioControls.length === 0
  ) {
    type =
      "multipleChoice";


    options =
      optionNodes.map(
        (
          optionNode,
          index
        ) => {

          const input =
            findFirst(
              optionNode,
              node =>
                node.tag ===
                "input"
            );


          return {
            value:
              String(
                input
                  ?.attrs
                  ?.value ??
                index + 1
              ),

            label:
              String(
                index + 1
              ),

            text:
              textContent(
                optionNode
              ),

            textHtml:
              innerHtml(
                optionNode
              ),

            order:
              index + 1
          };
        }
      );
  }


  // --------------------------------------------------------
  // Fields / short answers / T-F tables
  // --------------------------------------------------------

  else if (
    optionNodes.length ||
    Object.keys(
      radioGroups
    ).length ||
    nonRadioControls.length
  ) {
    const fieldCount =
      Object.keys(
        radioGroups
      ).length +
      nonRadioControls.length;


    type =
      fieldCount > 1
        ? "multiField"
        : "shortAnswer";


    let order = 1;


    // ------------------------------------------------------
    // Radio group fields
    // ------------------------------------------------------

    for (
      const [
        name,
        group
      ]
      of Object.entries(
        radioGroups
      )
    ) {
      fields.push({
        id:
          name,

        label:
          name,

        order:
          order++,

        kind:
          "choice",

        options:
          group.map(
            (
              input,
              index
            ) => {

              const label =
                getControlLabel(
                  input
                );


              return {
                value:
                  String(
                    input
                      .attrs
                      .value ??
                    index + 1
                  ),

                label:
                  String(
                    index + 1
                  ),

                text:
                  label
                    ? textContent(
                        label
                      )
                    : String(
                        input
                          .attrs
                          .value ??
                        index + 1
                      ),

                order:
                  index + 1
              };
            }
          )
      });
    }


    // ------------------------------------------------------
    // Text/select fields
    // ------------------------------------------------------

    for (
      const control
      of nonRadioControls
    ) {
      const field = {
        id:
          control.attrs.id ||
          control.attrs.name ||
          `field${order}`,

        label:
          control.attrs.placeholder ||
          control.attrs.name ||
          "",

        order:
          order++,

        kind:
          control.tag
      };


      // ----------------------------------------------------
      // Select options
      // ----------------------------------------------------

      if (
        control.tag ===
        "select"
      ) {
        const selectOptions =
          findAll(
            control,
            node =>
              node.tag ===
              "option"
          );


        field.options =
          selectOptions.map(
            (
              option,
              index
            ) => ({
              value:
                String(
                  option
                    .attrs
                    .value ??
                  textContent(
                    option
                  )
                ),

              label:
                String(
                  index + 1
                ),

              text:
                textContent(
                  option
                ),

              order:
                index + 1
            })
          );
      }


      fields.push(
        field
      );
    }
  }


  return {
    type,
    options,
    fields
  };
}


// ==========================================================
// Extract one question
// ==========================================================

function extractQuestion(
  card,
  ordinal,
  answerMap
) {
  const numberNode =
    findFirst(
      card,
      node =>
        hasClass(
          node,
          "q-num"
        )
    );


  const questionNumber =
    textContent(
      numberNode
    ) ||
    String(
      ordinal
    );


  const questionTextNode =
    findFirst(
      card,
      node =>
        hasClass(
          node,
          "q-text"
        )
    );


  // --------------------------------------------------------
  // Extra prompt text after image/code etc.
  // --------------------------------------------------------

  const extraText =
    findAll(
      card,
      node =>
        [
          "after",
          "q-after",
          "subhead",
          "prompt"
        ]
          .some(
            className =>
              hasClass(
                node,
                className
              )
          )
    )
      .map(
        textContent
      )
      .filter(
        Boolean
      );


  const questionText =
    [
      textContent(
        questionTextNode
      ),
      ...extraText
    ]
      .filter(
        Boolean
      )
      .join("\n");


  const {
    type,
    options,
    fields
  } =
    readQuestionShape(
      card
    );


  const rawAnswer =
    findRawAnswer(
      card,
      questionNumber,
      answerMap,
      type,
      fields
    );


  const answer =
    toStandardAnswer(
      rawAnswer,
      type,
      options
    );


  // --------------------------------------------------------
  // Section
  // --------------------------------------------------------

  const sectionInfo =
    getSectionInfo(
      card
    );


  // --------------------------------------------------------
  // Images
  // --------------------------------------------------------

  const imageSources =
    findAll(
      card,
      node =>
        node.tag ===
        "img"
    )
      .map(
        node =>
          node.attrs.src
      )
      .filter(
        Boolean
      );


  // --------------------------------------------------------
  // Source question id
  // --------------------------------------------------------

  const sourceQuestionId =
    card.attrs[
      "data-qid"
    ] ||
    String(
      card.attrs.id || ""
    )
      .replace(
        /^card_/,
        ""
      ) ||
    questionNumber;


  return {
    ordinal,

    questionNumber,

    sourceQuestionId,

    section:
      sectionInfo.section,

    originalSection:
      sectionInfo.originalSection,

    points:
      parsePoints(
        card
      ),

    type,

    originalType:
      type,

    text:
      questionText,

    textHtml:
      questionTextNode
        ? innerHtml(
            questionTextNode
          )
        : "",

    options,

    fields,

    parts: [],

    answer,

    hint: "",

    imageSources,

    rawCardHtml:
      innerHtml(
        card
      )
  };
}


// ==========================================================
// Ensure sourceQuestionId is unique
//
// Historical exams sometimes reuse "أ", "ب", etc.
// ==========================================================

function ensureUniqueSourceQuestionIds(
  questions
) {
  const used =
    new Map();


  for (
    const question
    of questions
  ) {
    const base =
      String(
        question
          .sourceQuestionId ||
        question
          .questionNumber ||
        `q${question.ordinal}`
      )
        .trim();


    const count =
      (
        used.get(
          base
        ) || 0
      ) + 1;


    used.set(
      base,
      count
    );


    if (
      count === 1
    ) {
      question
        .sourceQuestionId =
        base;
    }
    else {
      question
        .sourceQuestionId =
        `${base}-${count}`;
    }
  }


  return questions;
}


module.exports = {
  extractQuestion,
  ensureUniqueSourceQuestionIds
};
