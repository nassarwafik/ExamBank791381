// H2-1 — «تنزيل لـ AI»: the portable exam file and its download. On demand (./tools), after the teacher's remarks were confirmed in App.
import type { ExamDraft } from "../App";
import { aiExportDocument, safeDownloadName, type PortableImage } from "./aiExportDocument";

async function blobToDataUrl(
  blob: Blob
): Promise<string> {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      const reader =
        new FileReader();

      reader.onload =
        () => {
          resolve(
            String(
              reader.result ||
              ""
            )
          );
        };

      reader.onerror =
        () => {
          reject(
            new Error(
              "تعذر تحويل الصورة."
            )
          );
        };

      reader.readAsDataURL(
        blob
      );
    }
  );
}

async function imageToPortableData(
  url: string
): Promise<string> {
  if (
    !url
  ) {
    return "";
  }

  if (
    url.startsWith(
      "data:"
    )
  ) {
    return url;
  }

  const response =
    await fetch(
      url
    );

  if (
    !response.ok
  ) {
    throw new Error(
      "HTTP " +
      response.status
    );
  }

  return blobToDataUrl(
    await response.blob()
  );
}

/** Builds the file (pictures embedded; one that cannot be read keeps its address) and hands it to the browser. */
export async function downloadAiExport(exam: ExamDraft): Promise<void> {
  const pictures: PortableImage[][] = [];

  for (
    let index = 0;
    index <
      exam.questions.length;
    index += 1
  ) {
    const question =
      exam.questions[
        index
      ];

    const portableImages: PortableImage[] = [];

    for (
      let imageIndex = 0;
      imageIndex <
        (
          question.image
            ?.assets ||
          []
        ).length;
      imageIndex += 1
    ) {
      const asset =
        question
          .image
          .assets[
            imageIndex
          ];

      try {
        const dataUrl =
          await imageToPortableData(
            asset.dataUrl
          );

        portableImages.push({
          id:
            asset.id ||
            "q" +
            String(
              index + 1
            ) +
            "-img-" +
            String(
              imageIndex +
              1
            ),

          origin:
            asset.origin,

          contentType:
            asset.contentType ||
            "image/png",

          dataUrl,

          prompt:
            question.image
              ?.prompt ||
            null
        });
      }
      catch {
        /*
          If embedding fails,
          keep the original
          reference as fallback.
        */

        portableImages.push({
          id:
            asset.id ||
            "q" +
            String(
              index + 1
            ) +
            "-img-" +
            String(
              imageIndex +
              1
            ),

          origin:
            asset.origin,

          contentType:
            asset.contentType ||
            "image/png",

          dataUrl:
            asset.dataUrl,

          prompt:
            question.image
              ?.prompt ||
            null
        });
      }
    }

    pictures.push(portableImages);
  }

  const exportDocument = aiExportDocument(exam, pictures, new Date());

  const json =
    JSON.stringify(
      exportDocument,
      null,
      2
    );

  const blob =
    new Blob(
      [
        json
      ],
      {
        type:
          "application/json;charset=utf-8"
      }
    );

  const url =
    URL.createObjectURL(
      blob
    );

  const anchor =
    document.createElement(
      "a"
    );

  const date =
    new Date()
      .toISOString()
      .slice(
        0,
        10
      );

  anchor.href =
    url;

  anchor.download =
    safeDownloadName(
      exam.title
    ) +
    "-" +
    date +
    ".ai-exam.json";

  document.body.appendChild(
    anchor
  );

  anchor.click();

  anchor.remove();

  URL.revokeObjectURL(
    url
  );
}
