// H2-7 — moved unchanged from functions/import-html-exam.js: what a question card holds: section, controls, options, marked answers, points.

const { hasClass, findAll, findFirst, textContent, ancestors } = require("./html-dom");


// ==========================================================
// Section detection
// ==========================================================

function getSectionInfo(
  card
) {
  const section =
    ancestors(card)
      .find(
        node =>
          hasClass(
            node,
            "section"
          ) ||
          hasClass(
            node,
            "section-block"
          )
      );


  if (!section) {
    return {
      originalSection:
        "",
      section:
        "LEGACY"
    };
  }


  const header =
    findFirst(
      section,
      node =>
        hasClass(
          node,
          "section-header"
        )
    );


  const originalSection =
    textContent(
      header
    );


  let mapped =
    "LEGACY";


  // --------------------------------------------------------
  // BASIC
  // --------------------------------------------------------

  if (
    /أساس|الأساس|basic/i
      .test(
        originalSection
      )
  ) {
    mapped =
      "BASIC";
  }


  // --------------------------------------------------------
  // INFRASTRUCTURE
  // --------------------------------------------------------

  else if (
    /البنى|بنى تحتية|تخصص.*اتصال|شبكات\s*\/\s*اتصالات|infrastructure/i
      .test(
        originalSection
      )
  ) {
    mapped =
      "INFRASTRUCTURE";
  }


  return {
    originalSection,
    section:
      mapped
  };
}


// ==========================================================
// Controls
// ==========================================================

function getControls(
  card
) {
  return findAll(
    card,
    node => {

      if (
        ![
          "input",
          "textarea",
          "select"
        ].includes(
          node.tag
        )
      ) {
        return false;
      }


      const type =
        String(
          node.attrs.type || ""
        )
          .toLowerCase();


      if (
        [
          "button",
          "submit",
          "reset",
          "hidden"
        ].includes(
          type
        )
      ) {
        return false;
      }


      return true;
    }
  );
}


// ==========================================================
// Radio option wrappers
// ==========================================================

function getOptionNodes(
  card
) {
  let nodes =
    findAll(
      card,
      node =>
        hasClass(
          node,
          "opt-label"
        )
    );


  if (
    !nodes.length
  ) {
    nodes =
      findAll(
        card,
        node =>
          hasClass(
            node,
            "opt"
          )
      );
  }


  return nodes.filter(
    node =>
      findFirst(
        node,
        child =>
          child.tag ===
            "input" &&
          String(
            child.attrs.type ||
            "radio"
          )
            .toLowerCase()
          ===
          "radio"
      )
  );
}


// ==========================================================
// Ancestor option/label
// ==========================================================

function getControlLabel(
  control
) {
  return ancestors(
    control
  )
    .find(
      node =>
        node.tag ===
          "label" ||
        hasClass(
          node,
          "opt"
        ) ||
        hasClass(
          node,
          "opt-label"
        )
    ) || null;
}


// ==========================================================
// Direct correct marker
// ==========================================================

function isMarkedCorrect(
  node
) {
  if (!node) {
    return false;
  }


  return (
    Object.prototype
      .hasOwnProperty
      .call(
        node.attrs || {},
        "data-correct"
      )
  );
}


// ==========================================================
// Direct answer:
// single multiple-choice
// ==========================================================

function getDirectSingleChoiceAnswer(
  card
) {
  const options =
    getOptionNodes(
      card
    );


  for (
    let index = 0;
    index < options.length;
    index++
  ) {
    const option =
      options[index];


    const input =
      findFirst(
        option,
        node =>
          node.tag ===
          "input"
      );


    if (
      isMarkedCorrect(
        option
      ) ||
      isMarkedCorrect(
        input
      )
    ) {
      return {
        kind:
          "index",
        value:
          index + 1
      };
    }
  }


  return null;
}


// ==========================================================
// Direct answers for multi-field questions.
//
// Supports:
// - data-correct on radio
// - data-correct on surrounding label
// - option[data-correct] inside select
// - input/textarea[data-answer]
// ==========================================================

function getDirectSequenceAnswer(
  card
) {
  const controls =
    getControls(
      card
    );


  const values = [];

  const handledRadioGroups =
    new Set();


  for (
    const control
    of controls
  ) {
    const type =
      String(
        control.attrs.type || ""
      )
        .toLowerCase();


    // ------------------------------------------------------
    // Radio group
    // ------------------------------------------------------

    if (
      control.tag === "input" &&
      type === "radio"
    ) {
      const name =
        control.attrs.name ||
        `radio-${values.length}`;


      if (
        handledRadioGroups.has(
          name
        )
      ) {
        continue;
      }


      handledRadioGroups.add(
        name
      );


      const group =
        controls.filter(
          candidate =>
            candidate.tag ===
              "input" &&
            String(
              candidate.attrs.type ||
              ""
            )
              .toLowerCase()
            ===
              "radio" &&
            (
              candidate.attrs.name ||
              ""
            )
            ===
              (
                control.attrs.name ||
                ""
              )
        );


      const correct =
        group.find(
          candidate => {

            if (
              isMarkedCorrect(
                candidate
              )
            ) {
              return true;
            }


            const label =
              getControlLabel(
                candidate
              );


            return isMarkedCorrect(
              label
            );
          }
        );


      if (correct) {
        const label =
          getControlLabel(
            correct
          );


        values.push(
          String(
            correct.attrs.value ||
            textContent(
              label
            ) ||
            ""
          )
        );
      }


      continue;
    }


    // ------------------------------------------------------
    // Text answer
    // ------------------------------------------------------

    if (
      control.attrs[
        "data-answer"
      ]
    ) {
      values.push(
        String(
          control.attrs[
            "data-answer"
          ]
        )
      );

      continue;
    }


    // ------------------------------------------------------
    // Select
    // ------------------------------------------------------

    if (
      control.tag ===
      "select"
    ) {
      const correctOption =
        findFirst(
          control,
          node =>
            node.tag ===
              "option" &&
            isMarkedCorrect(
              node
            )
        );


      if (
        correctOption
      ) {
        values.push(
          String(
            correctOption
              .attrs
              .value ||
            textContent(
              correctOption
            )
          )
        );
      }
    }
  }


  if (
    !values.length
  ) {
    return null;
  }


  return {
    kind:
      "sequence",
    values
  };
}


// ==========================================================
// Answer lookup candidates
// ==========================================================

function answerCandidates(
  card,
  questionNumber
) {
  const result =
    new Set();


  const cardId =
    card.attrs.id || "";


  const dataQid =
    card.attrs[
      "data-qid"
    ] || "";


  if (cardId) {
    result.add(
      cardId.replace(
        /^card_/,
        ""
      )
    );
  }


  if (dataQid) {
    result.add(
      dataQid
    );
  }


  if (questionNumber) {
    result.add(
      questionNumber
    );
  }


  const numericOnly =
    String(
      questionNumber ||
      ""
    )
      .replace(
        /[^0-9A-Za-z_]+/g,
        ""
      );


  if (numericOnly) {
    result.add(
      `q${numericOnly}`
    );
  }


  for (
    const control
    of getControls(card)
  ) {
    if (
      control.attrs.id
    ) {
      result.add(
        control.attrs.id
      );
    }


    if (
      control.attrs.name
    ) {
      result.add(
        control.attrs.name
      );
    }
  }


  return [
    ...result
  ]
    .filter(
      Boolean
    );
}


// ==========================================================
// Points
// ==========================================================

function parsePoints(
  card
) {
  const node =
    findFirst(
      card,
      item =>
        hasClass(
          item,
          "q-marks"
        ) ||
        hasClass(
          item,
          "q-mark"
        ) ||
        hasClass(
          item,
          "mark"
        )
    );


  const match =
    textContent(
      node
    )
      .match(
        /(\d+(?:\.\d+)?)/
      );


  return match
    ? Number(
        match[1]
      )
    : null;
}


module.exports = {
  getSectionInfo,
  getControls,
  getOptionNodes,
  getControlLabel,
  getDirectSingleChoiceAnswer,
  getDirectSequenceAnswer,
  answerCandidates,
  parsePoints
};
