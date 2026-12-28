// H2-7 — moved unchanged from functions/import-html-exam.js: the answer keys an exam page keeps in its own scripts.


// ==========================================================
// Extract JavaScript const object/array
// ==========================================================

function extractBalancedConst(
  source,
  constName
) {
  const pattern =
    new RegExp(
      `\\bconst\\s+${constName}\\s*=\\s*`
    );

  const match =
    pattern.exec(
      source
    );

  if (!match) {
    return null;
  }


  let start =
    match.index +
    match[0].length;


  while (
    /\s/.test(
      source[start] || ""
    )
  ) {
    start++;
  }


  const opening =
    source[start];

  const closing =
    opening === "{"
      ? "}"
      : opening === "["
        ? "]"
        : null;


  if (!closing) {
    return null;
  }


  let depth = 0;
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;


  for (
    let i = start;
    i < source.length;
    i++
  ) {
    const char =
      source[i];

    const next =
      source[i + 1];


    // ------------------------------------------------------
    // JS line comment
    // ------------------------------------------------------

    if (lineComment) {
      if (
        char === "\n"
      ) {
        lineComment = false;
      }

      continue;
    }


    // ------------------------------------------------------
    // JS block comment
    // ------------------------------------------------------

    if (blockComment) {
      if (
        char === "*" &&
        next === "/"
      ) {
        blockComment = false;
        i++;
      }

      continue;
    }


    // ------------------------------------------------------
    // Inside string
    // ------------------------------------------------------

    if (quote) {
      if (escaped) {
        escaped = false;
      }
      else if (
        char === "\\"
      ) {
        escaped = true;
      }
      else if (
        char === quote
      ) {
        quote = null;
      }

      continue;
    }


    // ------------------------------------------------------
    // Start comments
    // ------------------------------------------------------

    if (
      char === "/" &&
      next === "/"
    ) {
      lineComment = true;
      i++;
      continue;
    }


    if (
      char === "/" &&
      next === "*"
    ) {
      blockComment = true;
      i++;
      continue;
    }


    // ------------------------------------------------------
    // Start string
    // ------------------------------------------------------

    if (
      char === "\"" ||
      char === "'" ||
      char === "`"
    ) {
      quote = char;
      continue;
    }


    // ------------------------------------------------------
    // Brackets
    // ------------------------------------------------------

    if (
      char === opening
    ) {
      depth++;
    }
    else if (
      char === closing
    ) {
      depth--;

      if (
        depth === 0
      ) {
        return source.slice(
          start,
          i + 1
        );
      }
    }
  }


  return null;
}


// ==========================================================
// Parse answer information
// ==========================================================

function parseNumericAnswers(
  source
) {
  const result = {};

  const literal =
    extractBalancedConst(
      source,
      "ANSWERS"
    );


  if (!literal) {
    return result;
  }


  const regex =
    /["']([^"']+)["']\s*:\s*(\d+)/g;

  let match;

  while (
    (match =
      regex.exec(literal))
  ) {
    result[
      match[1]
    ] = {
      kind:
        "index",
      value:
        Number(
          match[2]
        )
    };
  }

  return result;
}


// ==========================================================
// ANSWER_KEYS
// ==========================================================

function parseAnswerKeys(
  source
) {
  const result = {};

  const literal =
    extractBalancedConst(
      source,
      "ANSWER_KEYS"
    );


  if (!literal) {
    return result;
  }


  try {
    const object =
      JSON.parse(
        literal
      );


    for (
      const [
        key,
        value
      ]
      of Object.entries(
        object
      )
    ) {
      if (
        value?.correct !==
          undefined &&
        value?.correct !==
          null
      ) {
        result[key] = {
          kind:
            "value",
          value:
            String(
              value.correct
            )
        };
      }
      else if (
        Array.isArray(
          value?.accepted
        )
      ) {
        result[key] = {
          kind:
            "accepted",
          values:
            value.accepted
              .map(
                String
              )
        };
      }
    }
  }
  catch {
    // Not all historical HTML files use strict JSON.
    // Continue importing and flag unresolved answers later.
  }


  return result;
}


// ==========================================================
// AK object
// ==========================================================

function parseAk(
  source
) {
  const result = {};

  const literal =
    extractBalancedConst(
      source,
      "AK"
    );


  if (!literal) {
    return result;
  }


  const regex =
    /\b([A-Za-z_$][\w$]*)\s*:\s*(?:'((?:\\.|[^'])*)'|"((?:\\.|[^"])*)"|(-?\d+(?:\.\d+)?))/g;


  let match;


  while (
    (match =
      regex.exec(literal))
  ) {
    const value =
      String(
        match[2] ??
        match[3] ??
        match[4] ??
        ""
      )
        .replace(
          /\\'/g,
          "'"
        )
        .replace(
          /\\"/g,
          "\""
        );


    result[
      match[1]
    ] = {
      kind:
        "value",
      value
    };
  }


  return result;
}


// ==========================================================
// EXAM object
//
// Several 2025 HTML files contain:
//
// const EXAM = {
//   "s1": [
//      {
//        "id": "s1q1",
//        "answer": "0"
//      }
//   ]
// }
//
// Answers here are zero-based option indices.
// ==========================================================

function parseExamObject(
  source
) {
  const result = {};

  const literal =
    extractBalancedConst(
      source,
      "EXAM"
    );


  if (!literal) {
    return result;
  }


  try {
    const object =
      JSON.parse(
        literal
      );


    for (
      const collection
      of Object.values(
        object
      )
    ) {
      if (
        !Array.isArray(
          collection
        )
      ) {
        continue;
      }


      for (
        const question
        of collection
      ) {
        if (
          !question?.id
        ) {
          continue;
        }


        if (
          question.answer !==
            undefined &&
          question.answer !==
            null
        ) {
          result[
            question.id
          ] = {
            kind:
              "index0",
            value:
              Number(
                question.answer
              )
          };
        }


        if (
          Array.isArray(
            question.answers
          )
        ) {
          result[
            question.id
          ] = {
            kind:
              "sequence",
            values:
              question.answers
                .map(
                  String
                )
          };
        }
      }
    }
  }
  catch {
    // Continue.
    // The HTML might use JS syntax rather than pure JSON.
  }


  return result;
}


// ==========================================================
// Some exam pages grade answers directly in JS.
//
// Example:
// g("q1", "c")
// ==========================================================

function parseGraderConditions(
  source
) {
  const result = {};

  let match;


  const genericRadio =
    /\bg\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]*)['"]/g;


  while (
    (match =
      genericRadio.exec(
        source
      ))
  ) {
    result[
      match[1]
    ] = {
      kind:
        "value",
      value:
        match[2]
    };
  }


  const textEquality =
    /nrm\(getT\(['"]([^'"]+)['"]\)\)\s*===\s*['"]([^'"]*)['"]/g;


  while (
    (match =
      textEquality.exec(
        source
      ))
  ) {
    result[
      match[1]
    ] = {
      kind:
        "value",
      value:
        match[2]
    };
  }


  const selectEquality =
    /getS\(['"]([^'"]+)['"]\)\s*===\s*['"]([^'"]*)['"]/g;


  while (
    (match =
      selectEquality.exec(
        source
      ))
  ) {
    result[
      match[1]
    ] = {
      kind:
        "value",
      value:
        match[2]
    };
  }


  return result;
}


// ==========================================================
// Complete answer map
// ==========================================================

function buildAnswerMap(
  source
) {
  return Object.assign(
    {},
    parseNumericAnswers(
      source
    ),
    parseAnswerKeys(
      source
    ),
    parseAk(
      source
    ),
    parseExamObject(
      source
    ),
    parseGraderConditions(
      source
    )
  );
}


module.exports = {
  buildAnswerMap
};
