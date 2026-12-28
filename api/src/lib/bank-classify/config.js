// H2-7 — moved unchanged from functions/classify-bank-batch.js: the topics and the difficulty rubric, from the config folder.

const fs = require("fs");
const path = require("path");


// ==========================================================
// CONFIG
// ==========================================================

function loadConfig(fileName) {

  const candidates = [

    path.join(
      process.cwd(),
      "config",
      fileName
    ),

    path.join(
      __dirname,
      "..",
      "..",
      "..",
      "config",
      fileName
    )
  ];


  for (const filePath of candidates) {

    if (fs.existsSync(filePath)) {

      return JSON.parse(
        fs.readFileSync(
          filePath,
          "utf8"
        )
      );
    }
  }


  throw new Error(
    `Config file not found: ${fileName}`
  );
}


module.exports = {
  loadConfig
};
