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
//
// PRODUCTION IS ALWAYS REFUSED. There is no acknowledgement that unlocks it (unlike the Runner harness): a harness environment that
// holds the application's own AZURE_STORAGE_CONNECTION_STRING (any target), an account or endpoint whose name looks like production,
// the application's container ("bank"), plain http, and any endpoint outside Blob Storage are refused before anything connects. The
// harness never uses AZURE_STORAGE_CONNECTION_STRING: it only checks that it is absent.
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

/** Parses an Azure Storage connection string → { AccountName, BlobEndpoint, ... } (keys as given). Never returns the key itself. */
function parseConnectionString(text) {
  const out = {};
  for (const part of String(text || "").split(";")) {
    const i = part.indexOf("=");
    if (i <= 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === "AccountKey" || k === "SharedAccessSignature") { out["has" + k] = v.length > 0; continue; }
    out[k] = v;
  }
  return out;
}

function endpointOf(parsed) {
  if (parsed.BlobEndpoint) return parsed.BlobEndpoint;
  if (parsed.AccountName) return (parsed.DefaultEndpointsProtocol || "https") + "://" + parsed.AccountName + ".blob." + (parsed.EndpointSuffix || "core.windows.net");
  return "";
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
  const parsed = parseConnectionString(cs);
  const endpoint = endpointOf(parsed);
  // Production checks come FIRST and cannot be declared away.
  if (PRODUCTION_MARKERS.some(re => re.test(parsed.AccountName || "") || re.test(endpoint))) return refuse("PRODUCTION_TARGET_REFUSED", "the account or endpoint looks like production");
  if (String(container || "") === APP_CONTAINER) return refuse("PRODUCTION_TARGET_REFUSED", "the container is the application's own (" + APP_CONTAINER + ")");
  if (container !== undefined && PRODUCTION_MARKERS.some(re => re.test(String(container)))) return refuse("PRODUCTION_TARGET_REFUSED", "the container looks like production");
  // Then the explicit declaration of an isolated environment.
  if (env[ISOLATED_ENV] !== ISOLATED_VALUE) return refuse("TARGET_NOT_DECLARED_ISOLATED", "set " + ISOLATED_ENV + "=" + ISOLATED_VALUE + " in the harness environment for the owner's isolated environment");
  if (!cs || !parsed.AccountName || !(parsed.hasAccountKey || parsed.hasSharedAccessSignature)) return refuse("TARGET_NOT_CONFIGURED", CONNECTION_ENV + " must hold a connection string with an account name and a key or signature");
  if (String(env[ACCOUNT_ENV] || "") !== parsed.AccountName) return refuse("TARGET_ACCOUNT_MISMATCH", ACCOUNT_ENV + " must repeat the account name of " + CONNECTION_ENV);
  let u;
  try { u = new URL(endpoint); } catch { return refuse("TARGET_NOT_CONFIGURED", "the blob endpoint is not a URL"); }
  if (u.protocol !== "https:") return refuse("TARGET_REQUIRES_HTTPS", "the blob endpoint must be https");
  if (!u.hostname.endsWith(".blob.core.windows.net")) return refuse("TARGET_NOT_BLOB_STORAGE", "the endpoint must be an Azure Blob Storage endpoint");
  if (!CONTAINER_RE.test(String(container || ""))) return refuse("TARGET_CONTAINER_INVALID", "the container must be named ld0-… (lower case, a new container for the run)");
  const t = { ok: true, kind: "azure-blob", local: false, describe: { kind: "azure-blob", account: parsed.AccountName, container: String(container) } };
  Object.defineProperty(t, "connectionString", { value: cs, enumerable: false });
  return t;
}

/** resolveTarget, with the application's connection string of THIS process taken into account whatever `env` says (the handlers read
 *  process.env, so a production context of the process is refused even when a test passes another env). */
function resolveTargetInProcess(spec = {}, env = process.env) {
  const app = process.env[APP_CONNECTION_ENV];
  return resolveTarget({ ...spec, env: app ? { ...env, [APP_CONNECTION_ENV]: app } : env });
}

module.exports = { resolveTargetInProcess, TARGET_KINDS, ISOLATED_ENV, ISOLATED_VALUE, ACCOUNT_ENV, CONNECTION_ENV, APP_CONNECTION_ENV, APP_CONTAINER, PRODUCTION_MARKERS, parseConnectionString, resolveTarget };
