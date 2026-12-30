"use strict";
// LD0 — the TARGET GUARD of the local load harness (docs/enterprise-ld0-local-load-harness.md §5).
//
// The harness drives the real API handlers in-process. Where their storage lives is the "target":
//
//   memory      (DEFAULT) the repository's in-memory container, with injected latency and an Azure-like lease. No network, no
//               credential. This is the only target LD0 itself runs.
//   azure-blob  a Blob Storage account of an ISOLATED, temporary environment that the owner creates and deletes (decision ق4, used
//               by H1-5). Refused unless the harness process environment declares it on purpose, twice:
//                 LD0_TARGET_ISOLATED=OWNER_ISOLATED_ENVIRONMENT
//                 LD0_ISOLATED_ACCOUNT=<the account name, repeated>
//               and gives LD0_STORAGE_CONNECTION_STRING (read from the environment only, never a flag or a file, never printed).
//               The string is read strictly (Review Fix 1): canonical keys only, none repeated; one https blob endpoint with no
//               userinfo, port or path whose host is exactly <LD0_ISOLATED_ACCOUNT>.blob.core.windows.net; AccountName (when given)
//               naming the same account; and the Azure SDK's own reading of the string naming that same host and account.
//
// PRODUCTION IS ALWAYS REFUSED. There is no acknowledgement that unlocks it (unlike the Runner harness): a harness environment that
// holds the application's own AZURE_STORAGE_CONNECTION_STRING (any target), an account or endpoint whose name looks like production,
// the application's container ("bank"), plain http, and any endpoint outside Blob Storage are refused before anything connects. The
// harness never uses AZURE_STORAGE_CONNECTION_STRING: it only checks that it is absent. The production refusal by NAME is a heuristic
// (a production account named without "prod" / "live" passes it); the owner's double declaration bound to the endpoint is the control.
const TARGET_KINDS = Object.freeze(["memory", "azure-blob"]);
const ISOLATED_ENV = "LD0_TARGET_ISOLATED";
const ISOLATED_VALUE = "OWNER_ISOLATED_ENVIRONMENT";
const ACCOUNT_ENV = "LD0_ISOLATED_ACCOUNT";
const CONNECTION_ENV = "LD0_STORAGE_CONNECTION_STRING";
const APP_CONNECTION_ENV = "AZURE_STORAGE_CONNECTION_STRING";
const APP_CONTAINER = "bank";
// A name that looks like production is refused whatever else is declared.
const PRODUCTION_MARKERS = Object.freeze([/prod/i, /live/i, /white-grass-0ce642c10/i]);
const CONTAINER_RE = /^ld0-[a-z0-9](?:[a-z0-9-]{1,40}[a-z0-9])?$/;

// Review Fix 1 (F1) — the connection string is read STRICTLY, so that the guard and the Azure SDK can never see two different accounts:
// only the canonical keys below, exactly as spelled, each at most once (the SDK takes the FIRST element that starts with a key; a
// repeated key, a key in another case or an unknown key that starts like a known one is refused outright, never resolved), no empty
// or "="-less element.
const KNOWN_KEYS = Object.freeze(["DefaultEndpointsProtocol", "AccountName", "AccountKey", "EndpointSuffix", "BlobEndpoint", "SharedAccessSignature"]);
const BLOB_HOST_SUFFIX = ".blob.core.windows.net";
const ACCOUNT_RE = /^[a-z0-9]{3,24}$/;   // an Azure storage account name: 3-24 lower-case letters and digits

/**
 * → { ok: true, parts: { DefaultEndpointsProtocol?, AccountName?, EndpointSuffix?, BlobEndpoint?, hasAccountKey, hasSharedAccessSignature } }
 *   | { ok: false, detail }. The key and the signature themselves are never returned.
 */
function parseConnectionString(text) {
  const parts = { hasAccountKey: false, hasSharedAccessSignature: false }, seen = new Set();
  const elements = String(text || "").split(";");
  if (elements.length && elements[elements.length - 1].trim() === "") elements.pop();   // one trailing ";" is allowed
  if (!elements.length) return { ok: false, detail: "empty connection string" };
  for (const raw of elements) {
    const el = raw.trim(), i = el.indexOf("=");
    if (i <= 0) return { ok: false, detail: "an element without key=value" };
    const k = el.slice(0, i), v = el.slice(i + 1);
    if (!KNOWN_KEYS.includes(k)) return { ok: false, detail: "unknown key (only " + KNOWN_KEYS.join(", ") + ")" };
    if (seen.has(k)) return { ok: false, detail: "repeated key " + k };   // (a key in another case is already refused as unknown)
    seen.add(k);
    if (!v) return { ok: false, detail: "empty value for " + k };
    if (k === "AccountKey" || k === "SharedAccessSignature") parts["has" + k] = true; else parts[k] = v;
  }
  return { ok: true, parts };
}

/** The single blob endpoint the SDK would use, checked: https, no userinfo, port, path, query or fragment. → { ok, host } | { ok: false, code, detail } */
function blobEndpointOf(parts) {
  let text;
  if (parts.BlobEndpoint) text = parts.BlobEndpoint;
  else if (parts.AccountName) {
    if (parts.EndpointSuffix && parts.EndpointSuffix !== "core.windows.net") return { ok: false, code: "TARGET_NOT_BLOB_STORAGE", detail: "EndpointSuffix must be core.windows.net" };
    text = (parts.DefaultEndpointsProtocol || "https") + "://" + parts.AccountName + BLOB_HOST_SUFFIX;
  } else return { ok: false, code: "TARGET_NOT_CONFIGURED", detail: "the connection string names neither an account nor a blob endpoint" };
  if (parts.DefaultEndpointsProtocol && parts.DefaultEndpointsProtocol !== "https") return { ok: false, code: "TARGET_REQUIRES_HTTPS", detail: "DefaultEndpointsProtocol must be https" };
  let u;
  try { u = new URL(text); } catch { return { ok: false, code: "TARGET_ENDPOINT_INVALID", detail: "the blob endpoint is not a URL" }; }
  if (u.protocol !== "https:") return { ok: false, code: "TARGET_REQUIRES_HTTPS", detail: "the blob endpoint must be https" };
  if (u.username || u.password || /@/.test(text)) return { ok: false, code: "TARGET_ENDPOINT_INVALID", detail: "the blob endpoint must not carry user information" };
  if (u.port || u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) return { ok: false, code: "TARGET_ENDPOINT_INVALID", detail: "the blob endpoint must be a bare https origin (no port, path, query or fragment)" };
  return { ok: true, host: u.hostname.toLowerCase() };
}

/** What the Azure SDK itself makes of the string (offline: no request is sent). → { host, account } | null when it refuses it. */
function sdkView(cs) {
  try {
    const { createRequire } = require("node:module");
    const apiRequire = createRequire(require("node:path").join(__dirname, "..", "..", "package.json"));
    const { BlobServiceClient } = apiRequire("@azure/storage-blob");
    const client = BlobServiceClient.fromConnectionString(cs);
    return { host: new URL(client.url).hostname.toLowerCase(), account: String(client.accountName || "").toLowerCase() };
  } catch { return null; }
}

const refuse = (code, detail) => ({ ok: false, code, detail });

/**
 * → { ok: true, kind, local, describe } (+ a non-enumerable `connectionString` for azure-blob) | { ok: false, code, detail }.
 * `describe` is what a report may print: the kind, and for azure-blob the account and the container (never the key).
 */
function resolveTarget({ storage = "memory", container, env = {} } = {}) {
  // A harness process that holds the application's own storage connection string runs in a production context (a Functions host, an
  // operator shell with production settings): refused for EVERY target, memory included, because a code path that ignored the
  // injected container would then reach that storage. The same rule as the restore verifier (DR1, PRODUCTION_CONTEXT_REFUSED).
  if (typeof env[APP_CONNECTION_ENV] === "string" && env[APP_CONNECTION_ENV].trim()) return refuse("PRODUCTION_CONTEXT_REFUSED", APP_CONNECTION_ENV + " is set in the harness environment");
  if (!TARGET_KINDS.includes(storage)) return refuse("UNKNOWN_TARGET", "storage must be one of " + TARGET_KINDS.join(" | "));
  if (storage === "memory") return { ok: true, kind: "memory", local: true, describe: { kind: "memory" } };

  const cs = typeof env[CONNECTION_ENV] === "string" ? env[CONNECTION_ENV].trim() : "";
  const declared = String(env[ACCOUNT_ENV] || "");
  // The application's container and any production-looking container or declared name: refused whatever else is declared.
  if (String(container || "").trim().toLowerCase() === APP_CONTAINER) return refuse("PRODUCTION_TARGET_REFUSED", "the container is the application's own (" + APP_CONTAINER + ")");
  if (container !== undefined && PRODUCTION_MARKERS.some(re => re.test(String(container)))) return refuse("PRODUCTION_TARGET_REFUSED", "the container looks like production");
  if (PRODUCTION_MARKERS.some(re => re.test(declared))) return refuse("PRODUCTION_TARGET_REFUSED", "the declared account looks like production");
  // The connection string, read strictly (duplicates, unknown keys and malformed elements refused before anything else).
  if (!cs) return refuse("TARGET_NOT_CONFIGURED", CONNECTION_ENV + " must hold the isolated account's connection string");
  const parsed = parseConnectionString(cs);
  if (!parsed.ok) return refuse("TARGET_CONNECTION_STRING_INVALID", parsed.detail);
  const parts = parsed.parts;
  const ep = blobEndpointOf(parts);
  if (!ep.ok) return refuse(ep.code, ep.detail);
  // Production checks on every name the string carries. A NAME HEURISTIC, not a proof: a production account whose name contains no
  // marker is not recognized by it; the owner's double declaration below is the real control (docs §5).
  if (PRODUCTION_MARKERS.some(re => re.test(parts.AccountName || "") || re.test(ep.host) || re.test(parts.BlobEndpoint || ""))) return refuse("PRODUCTION_TARGET_REFUSED", "the account or endpoint looks like production");
  if (!ep.host.endsWith(BLOB_HOST_SUFFIX)) return refuse("TARGET_NOT_BLOB_STORAGE", "the endpoint must be an Azure Blob Storage endpoint (<account>" + BLOB_HOST_SUFFIX + ")");
  // The account: derived from the endpoint host (a portal SAS string has no AccountName), and every name must agree.
  const hostAccount = ep.host.slice(0, -BLOB_HOST_SUFFIX.length);
  if (!ACCOUNT_RE.test(hostAccount)) return refuse("TARGET_NOT_BLOB_STORAGE", "the endpoint host must be exactly <account>" + BLOB_HOST_SUFFIX);
  if (parts.AccountName && parts.AccountName.toLowerCase() !== hostAccount) return refuse("TARGET_ACCOUNT_MISMATCH", "AccountName and the blob endpoint name different accounts");
  // Then the explicit declaration of an isolated environment, bound to that account.
  if (env[ISOLATED_ENV] !== ISOLATED_VALUE) return refuse("TARGET_NOT_DECLARED_ISOLATED", "set " + ISOLATED_ENV + "=" + ISOLATED_VALUE + " in the harness environment for the owner's isolated environment");
  if (declared !== hostAccount) return refuse("TARGET_ACCOUNT_MISMATCH", ACCOUNT_ENV + " must repeat the account of the blob endpoint (" + BLOB_HOST_SUFFIX + ")");
  if (parts.hasAccountKey ? !parts.AccountName : !parts.hasSharedAccessSignature) return refuse("TARGET_NOT_CONFIGURED", "a key needs AccountName; otherwise a SharedAccessSignature is required");
  if (parts.hasAccountKey && parts.hasSharedAccessSignature) return refuse("TARGET_CONNECTION_STRING_INVALID", "give a key or a signature, not both");
  // Last, the SDK's own reading must name the same host and account (no request is sent).
  const sdk = sdkView(cs);
  if (!sdk) return refuse("TARGET_CONNECTION_STRING_INVALID", "the storage SDK does not accept this connection string");
  if (sdk.host !== ep.host || (sdk.account && sdk.account !== hostAccount)) return refuse("TARGET_ACCOUNT_MISMATCH", "the storage SDK would connect to another account");
  if (!CONTAINER_RE.test(String(container || ""))) return refuse("TARGET_CONTAINER_INVALID", "the container must be named ld0-… (lower case, a new container for the run)");
  const t = { ok: true, kind: "azure-blob", local: false, describe: { kind: "azure-blob", account: hostAccount, container: String(container) } };
  Object.defineProperty(t, "connectionString", { value: cs, enumerable: false });
  return t;
}

/** resolveTarget, with the application's connection string of THIS process taken into account whatever `env` says (the handlers read
 *  process.env, so a production context of the process is refused even when a test passes another env). */
function resolveTargetInProcess(spec = {}, env = process.env) {
  const app = process.env[APP_CONNECTION_ENV];
  return resolveTarget({ ...spec, env: app ? { ...env, [APP_CONNECTION_ENV]: app } : env });
}

module.exports = { resolveTargetInProcess, blobEndpointOf, TARGET_KINDS, ISOLATED_ENV, ISOLATED_VALUE, ACCOUNT_ENV, CONNECTION_ENV, APP_CONNECTION_ENV, APP_CONTAINER, PRODUCTION_MARKERS, parseConnectionString, resolveTarget };
