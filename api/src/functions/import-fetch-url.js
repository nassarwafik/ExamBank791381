const { app } = require("@azure/functions");
const { withObservability } = require("../lib/observability");
const crypto = require("crypto");
const { BlobServiceClient } = require("@azure/storage-blob");
const { requireTeacherSession } = require("../lib/teacher-session");
const { requireCapability } = require("../lib/access/require-capability");   // Tadris+ P3-B
const { tenantOf, ownerStamp } = require("../lib/teacher-tenancy");
const { looksLikeText } = require("../lib/file-sniff");
const { safeFetch, UnsafeUrlError } = require("../lib/url-fetch");

const RAW_CONTAINER = "raw";
const MAX_FETCH_BYTES = 10 * 1024 * 1024;

// A "gform" import is only ever allowed to point at Google's own form domains - unlike the "html"
// kind (any public page), this is a second, independent layer of restriction specific to this
// kind, on top of url-fetch.js's general private-IP/DNS-rebinding protections.
const GOOGLE_FORM_HOSTS = ["docs.google.com", "forms.gle"];

function getRawContainer() {
  const connectionString = process.env.AZURE_STORAGE_CONNECTION_STRING;
  if (!connectionString) {
    throw new Error("AZURE_STORAGE_CONNECTION_STRING is not configured.");
  }
  return BlobServiceClient.fromConnectionString(connectionString).getContainerClient(RAW_CONTAINER);
}

async function uploadBuffer(container, blobName, buffer, contentType) {
  await container.getBlockBlobClient(blobName).upload(buffer, buffer.length, {
    overwrite: true,
    blobHTTPHeaders: { blobContentType: contentType }
  });
}

async function uploadJson(container, blobName, value) {
  const body = JSON.stringify(value, null, 2);
  await container.getBlockBlobClient(blobName).upload(body, Buffer.byteLength(body), {
    overwrite: true,
    blobHTTPHeaders: { blobContentType: "application/json; charset=utf-8" }
  });
}

// Pure and exported for testing. Derives a human-readable "file name" for the import-file list
// from the fetched HTML's <title>, falling back to the URL itself when no title is present.
function deriveFileName(html, url) {
  // One pass each: a single pattern for the whole element takes quadratic time on a page of unclosed titles.
  const start = html.search(/<title/i), open = start < 0 ? -1 : html.indexOf(">", start);
  const rest = open < 0 ? "" : html.slice(open + 1), end = rest.search(/<\/title>/i);
  const title = end < 0 ? "" : rest.slice(0, end).replace(/\s+/g, " ").trim();
  return title || url;
}

app.http("importFetchUrl", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "import-fetch-url",
  handler: withObservability("import-fetch-url", async (request, _ctx, obs) => {
    try {
      const auth = await requireTeacherSession(request);
      if (!auth.ok) {
        return auth.response;
      }
      const capabilityDenial = await requireCapability(auth, "import-fetch-url.js", "*", {}, obs);   // Tadris+ P3-B
      if (capabilityDenial) return capabilityDenial;
      obs?.logInfo("import.started", { operation: "fetch-url" });

      let body = {};
      try {
        body = await request.json();
      }
      catch {
        body = {};
      }

      const url = String(body?.url || "").trim();
      const kind = body?.kind === "gform" ? "gform" : "html";

      if (!url) {
        return { status: 400, jsonBody: { ok: false, error: "url is required." } };
      }

      let fetched;
      try {
        fetched = await safeFetch(url, {
          maxBytes: MAX_FETCH_BYTES,
          allowedHosts: kind === "gform" ? GOOGLE_FORM_HOSTS : null
        });
      }
      catch (error) {
        // NEVER log the URL or fetched content — only a safe reason category.
        obs?.logWarn("import.failed", { operation: "fetch-url", reason: error instanceof UnsafeUrlError ? "unsafe_url" : "fetch_error" });
        const message = error instanceof UnsafeUrlError ? error.message : "تعذر جلب هذا الرابط.";
        return { status: 400, jsonBody: { ok: false, error: message } };
      }

      const buffer = fetched.buffer;

      if (buffer.length === 0) {
        return { status: 400, jsonBody: { ok: false, error: "الرابط لا يحتوي على أي محتوى." } };
      }

      // gform pages are JS-hydrated (see google-form-extract.js) so their body is legitimately not
      // "text-like" prose in the html-extract.js sense - only apply the text heuristic to the
      // plain "html" kind, matching what import-upload.js already does for uploaded .html files.
      if (kind === "html" && !looksLikeText(buffer)) {
        return { status: 400, jsonBody: { ok: false, error: "محتوى هذا الرابط لا يبدو نصًا صالحًا." } };
      }

      const fileName = deriveFileName(buffer.toString("utf8"), url);
      const importJobId = "imp-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex");
      const detectedKind = kind; // "html" | "gform" - both stored as original.html, see import-analyze.js's extractorForKind

      const container = getRawContainer();
      const blobPrefix = `imports/${importJobId}/`;

      await uploadBuffer(container, blobPrefix + "original.html", buffer, "text/html");

      const manifest = {
        importJobId,
        fileName,
        sourceUrl: url,
        declaredContentType: fetched.contentType || "",
        detectedKind,
        sizeBytes: buffer.length,
        sha256: crypto.createHash("sha256").update(buffer).digest("hex"),
        uploadedAt: new Date().toISOString(),
        status: "uploaded",
        ...ownerStamp(tenantOf(auth.user))                                  // 21G.0 — the import job is this teacher's
      };

      await uploadJson(container, blobPrefix + "manifest.json", manifest);

      obs?.logInfo("import.completed", { operation: "fetch-url", kind: detectedKind, sizeBytes: buffer.length });
      return {
        status: 200,
        jsonBody: { ok: true, importJobId, fileName, sizeBytes: buffer.length, detectedKind }
      };
    }
    catch (e) {
      obs?.logError("import.failed", e, { operation: "fetch-url" });
      return { status: 500, jsonBody: { ok: false, error: "تعذر استيراد هذا الرابط حاليًا." } };
    }
  })
});

module.exports = { deriveFileName, GOOGLE_FORM_HOSTS };
