// H2-7 — moved unchanged from functions/import-html-exam.js: the pictures embedded in an exam page.

const crypto = require("crypto");


// ==========================================================
// Decode embedded data:image/...;base64
// ==========================================================

function decodeDataImage(
  dataUri
) {
  const match =
    String(
      dataUri || ""
    )
      .match(
        /^data:([^;]+);base64,(.*)$/s
      );


  if (!match) {
    return null;
  }


  const contentType =
    match[1] ||
    "image/png";


  const buffer =
    Buffer.from(
      match[2],
      "base64"
    );


  let extension =
    ".bin";


  if (
    contentType.includes(
      "png"
    )
  ) {
    extension =
      ".png";
  }


  else if (
    contentType.includes(
      "jpeg"
    ) ||
    contentType.includes(
      "jpg"
    )
  ) {
    extension =
      ".jpg";
  }


  else if (
    contentType.includes(
      "gif"
    )
  ) {
    extension =
      ".gif";
  }


  else if (
    contentType.includes(
      "webp"
    )
  ) {
    extension =
      ".webp";
  }


  return {
    contentType,
    buffer,
    extension
  };
}


function collectEmbeddedImages(
  extracted
) {

  const uniqueImages =
    new Map();


  for (
    const question
    of extracted
  ) {
    for (
      const source
      of question
        .imageSources
    ) {
      const decoded =
        decodeDataImage(
          source
        );


      // External images are not uploaded here.
      // The HTML exams supplied so far use base64 images.
      if (!decoded) {
        continue;
      }


      const hash =
        crypto
          .createHash(
            "sha256"
          )
          .update(
            decoded.buffer
          )
          .digest(
            "hex"
          );


      if (
        !uniqueImages.has(
          hash
        )
      ) {
        uniqueImages.set(
          hash,
          decoded
        );
      }
    }
  }


  return uniqueImages;
}


module.exports = {
  decodeDataImage,
  collectEmbeddedImages
};
