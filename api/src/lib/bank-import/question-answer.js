// H2-7 — moved unchanged from functions/import-html-exam.js: a question's answer, from the page's keys or marks to the bank's answer object.

const { getDirectSingleChoiceAnswer, getDirectSequenceAnswer, answerCandidates } = require("./question-controls");


function findRawAnswer(
  card,
  questionNumber,
  answerMap,
  type,
  fields
) {

  // --------------------------------------------------------
  // Find answer from JavaScript
  // --------------------------------------------------------

  const candidates =
    answerCandidates(
      card,
      questionNumber
    );


  const keyedAnswers =
    candidates
      .map(
        key => ({
          key,
          answer:
            answerMap[key]
        })
      )
      .filter(
        item =>
          item.answer
      );


  let rawAnswer =
    null;


  // --------------------------------------------------------
  // Multi field: match each field by id/name
  // --------------------------------------------------------

  if (
    type === "multiField" ||
    type === "shortAnswer"
  ) {
    const controlAnswers =
      [];


    for (
      const field
      of fields
    ) {
      const match =
        answerMap[
          field.id
        ];


      if (
        match?.kind ===
        "value"
      ) {
        controlAnswers.push(
          String(
            match.value
          )
        );
      }


      else if (
        match?.kind ===
        "accepted"
      ) {
        controlAnswers.push(
          ...match.values
            .map(
              String
            )
        );
      }


      else if (
        match?.kind ===
        "sequence"
      ) {
        controlAnswers.push(
          ...match.values
            .map(
              String
            )
        );
      }
    }


    if (
      controlAnswers.length
    ) {
      rawAnswer = {
        kind:
          "sequence",
        values:
          controlAnswers
      };
    }


    // ------------------------------------------------------
    // Try embedded data-correct / data-answer
    // ------------------------------------------------------

    if (
      !rawAnswer
    ) {
      rawAnswer =
        getDirectSequenceAnswer(
          card
        );
    }
  }


  // --------------------------------------------------------
  // Keyed JS answer
  // --------------------------------------------------------

  if (
    !rawAnswer &&
    keyedAnswers.length
  ) {
    rawAnswer =
      keyedAnswers[0]
        .answer;
  }


  // --------------------------------------------------------
  // Direct MCQ correct marker
  // --------------------------------------------------------

  if (
    !rawAnswer &&
    type ===
      "multipleChoice"
  ) {
    rawAnswer =
      getDirectSingleChoiceAnswer(
        card
      );
  }


  return rawAnswer;
}


function toStandardAnswer(
  rawAnswer,
  type,
  options
) {

  // --------------------------------------------------------
  // Convert raw answer to standard answer object
  // --------------------------------------------------------

  let answer = {
    mode:
      "manual",

    values: []
  };


  if (rawAnswer) {

    // ------------------------------------------------------
    // 1-based option index
    // ------------------------------------------------------

    if (
      type ===
        "multipleChoice" &&
      rawAnswer.kind ===
        "index"
    ) {
      const index =
        Number(
          rawAnswer.value
        ) - 1;


      if (
        options[index]
      ) {
        answer = {
          mode:
            "singleChoice",

          correctOptionValue:
            options[index]
              .value,

          correctOptionLabel:
            options[index]
              .label,

          correctText:
            options[index]
              .text,

          values: [
            options[index]
              .value
          ]
        };
      }
    }


    // ------------------------------------------------------
    // Zero-based option index
    // Used by const EXAM.
    // ------------------------------------------------------

    else if (
      type ===
        "multipleChoice" &&
      rawAnswer.kind ===
        "index0"
    ) {
      const index =
        Number(
          rawAnswer.value
        );


      if (
        options[index]
      ) {
        answer = {
          mode:
            "singleChoice",

          correctOptionValue:
            options[index]
              .value,

          correctOptionLabel:
            options[index]
              .label,

          correctText:
            options[index]
              .text,

          values: [
            options[index]
              .value
          ]
        };
      }
    }


    // ------------------------------------------------------
    // Explicit option value
    // ------------------------------------------------------

    else if (
      type ===
        "multipleChoice" &&
      rawAnswer.kind ===
        "value"
    ) {
      const rawValue =
        String(
          rawAnswer.value
        );


      let index =
        options.findIndex(
          option =>
            option.value
              .toLowerCase()
            ===
              rawValue
                .toLowerCase()
            ||
            option.text
              .toLowerCase()
            ===
              rawValue
                .toLowerCase()
        );


      // A/B/C/D
      if (
        index < 0 &&
        /^[a-d]$/i.test(
          rawValue
        )
      ) {
        index =
          rawValue
            .toLowerCase()
            .charCodeAt(0)
          -
          97;
      }


      if (
        index >= 0 &&
        options[index]
      ) {
        answer = {
          mode:
            "singleChoice",

          correctOptionValue:
            options[index]
              .value,

          correctOptionLabel:
            options[index]
              .label,

          correctText:
            options[index]
              .text,

          values: [
            options[index]
              .value
          ]
        };
      }
      else {
        answer = {
          mode:
            "anyAccepted",

          values: [
            rawValue
          ]
        };
      }
    }


    // ------------------------------------------------------
    // Accepted text answers
    // ------------------------------------------------------

    else if (
      rawAnswer.kind ===
      "accepted"
    ) {
      answer = {
        mode:
          "anyAccepted",

        values:
          rawAnswer.values
            .map(
              String
            )
      };
    }


    // ------------------------------------------------------
    // Sequence
    // ------------------------------------------------------

    else if (
      rawAnswer.kind ===
      "sequence"
    ) {
      answer = {
        mode:
          "exactSequence",

        values:
          rawAnswer.values
            .map(
              String
            )
      };
    }


    // ------------------------------------------------------
    // Single text
    // ------------------------------------------------------

    else if (
      rawAnswer.kind ===
      "value"
    ) {
      answer = {
        mode:
          "anyAccepted",

        values: [
          String(
            rawAnswer.value
          )
        ]
      };
    }
  }


  return answer;
}


module.exports = {
  findRawAnswer,
  toStandardAnswer
};
