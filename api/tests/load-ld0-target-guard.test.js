// LD0 — PRODUCTION GUARD of the local load harness (api/tests/load-ld0/targets.js, docs/enterprise-ld0-local-load-harness.md §5).
// The default target is local (in-memory storage). A non-local target is refused unless the harness environment declares the owner's
// isolated environment explicitly, and a production-looking target — or any target in a process that holds the application's own
// storage connection string — is ALWAYS refused, before anything connects. Every connection string below is synthetic: fake account
// names and a fake key, never a real account.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { resolveTarget, resolveTargetInProcess, ISOLATED_ENV, ISOLATED_VALUE, ACCOUNT_ENV, CONNECTION_ENV, APP_CONNECTION_ENV } = require("./load-ld0/targets.js");
const { runSuite } = require("./load-ld0/suite.js");
const { runOnce } = require("./load-ld0/harness.js");

const FAKE_KEY = Buffer.from("not-a-real-key-".repeat(4)).toString("base64");
const cs = (account, extra = "") => "DefaultEndpointsProtocol=https;AccountName=" + account + ";AccountKey=" + FAKE_KEY + ";EndpointSuffix=core.windows.net" + extra;
const isolated = (account, over = {}) => ({ [ISOLATED_ENV]: ISOLATED_VALUE, [ACCOUNT_ENV]: account, [CONNECTION_ENV]: cs(account), ...over });

describe("LD0 target guard — local by default", () => {
  it("no option → the in-memory target, local, nothing to configure", () => {
    expect(resolveTarget({ env: {} })).toEqual({ ok: true, kind: "memory", local: true, describe: { kind: "memory" } });
    expect(resolveTarget()).toMatchObject({ ok: true, kind: "memory" });
  });
  it("an unknown kind of target is refused", () => {
    expect(resolveTarget({ storage: "production", env: {} })).toMatchObject({ ok: false, code: "UNKNOWN_TARGET" });
    expect(resolveTarget({ storage: "http", env: {} })).toMatchObject({ ok: false, code: "UNKNOWN_TARGET" });
  });
});

describe("LD0 target guard — a non-local target needs the owner's explicit declaration", () => {
  it("azure-blob without the declaration is refused, even with a connection string", () => {
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: { [CONNECTION_ENV]: cs("ld0isolatedacct") } })).toMatchObject({ ok: false, code: "TARGET_NOT_DECLARED_ISOLATED" });
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: { ...isolated("ld0isolatedacct"), [ISOLATED_ENV]: "yes" } })).toMatchObject({ ok: false, code: "TARGET_NOT_DECLARED_ISOLATED" });
  });
  it("the account must be repeated, a key must be present, the endpoint must be https Blob Storage, the container ld0-…", () => {
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated("ld0isolatedacct", { [ACCOUNT_ENV]: "otheracct" }) })).toMatchObject({ code: "TARGET_ACCOUNT_MISMATCH" });
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated("ld0isolatedacct", { [CONNECTION_ENV]: "AccountName=ld0isolatedacct" }) })).toMatchObject({ code: "TARGET_NOT_CONFIGURED" });
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated("ld0isolatedacct", { [CONNECTION_ENV]: cs("ld0isolatedacct").replace("https", "http") }) })).toMatchObject({ code: "TARGET_REQUIRES_HTTPS" });
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated("ld0isolatedacct", { [CONNECTION_ENV]: cs("ld0isolatedacct", ";BlobEndpoint=https://example.invalid/") }) })).toMatchObject({ code: "TARGET_NOT_BLOB_STORAGE" });
    expect(resolveTarget({ storage: "azure-blob", container: "results", env: isolated("ld0isolatedacct") })).toMatchObject({ code: "TARGET_CONTAINER_INVALID" });
  });
  it("fully declared → accepted, and the key never appears in what the report prints", () => {
    const t = resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated("ld0isolatedacct") });
    expect(t).toMatchObject({ ok: true, kind: "azure-blob", local: false, describe: { kind: "azure-blob", account: "ld0isolatedacct", container: "ld0-run" } });
    expect(JSON.stringify(t)).not.toContain(FAKE_KEY);
    expect(JSON.stringify(t)).not.toContain("AccountKey");
  });
});

describe("LD0 target guard — a production-looking target is ALWAYS refused (no acknowledgement unlocks it)", () => {
  it("an account or endpoint that looks like production, even fully declared", () => {
    for (const account of ["examprodstore", "tadrisprod", "livestorage01"]) {
      expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated(account) }), account).toMatchObject({ ok: false, code: "PRODUCTION_TARGET_REFUSED" });
    }
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: isolated("ld0isolatedacct", { [CONNECTION_ENV]: cs("ld0isolatedacct", ";BlobEndpoint=https://white-grass-0ce642c10.7.azurestaticapps.net/") }) })).toMatchObject({ code: "PRODUCTION_TARGET_REFUSED" });
  });
  it("the application's own container is refused, as is a production-looking container name", () => {
    expect(resolveTarget({ storage: "azure-blob", container: "bank", env: isolated("ld0isolatedacct") })).toMatchObject({ code: "PRODUCTION_TARGET_REFUSED" });
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-prod", env: isolated("ld0isolatedacct") })).toMatchObject({ code: "PRODUCTION_TARGET_REFUSED" });
  });
  it("a harness environment holding the application's own connection string is refused for EVERY target, memory included", () => {
    const app = { [APP_CONNECTION_ENV]: cs("ld0appacct") };
    expect(resolveTarget({ env: app })).toMatchObject({ ok: false, code: "PRODUCTION_CONTEXT_REFUSED" });
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: { ...isolated("ld0isolatedacct"), ...app } })).toMatchObject({ ok: false, code: "PRODUCTION_CONTEXT_REFUSED" });
  });
  it("this test process holds no application connection string, so the in-process check accepts the local target", () => {
    expect(process.env[APP_CONNECTION_ENV]).toBeFalsy();
    expect(resolveTargetInProcess({}, {})).toMatchObject({ ok: true, kind: "memory" });
  });
  it("a refused target stops the suite and a run BEFORE anything is seeded or run", async () => {
    let runs = 0;
    await expect(runSuite({ sizes: [2], repeats: 1, storage: "azure-blob", container: "bank", env: isolated("ld0isolatedacct"), onRun: () => { runs++; } })).rejects.toMatchObject({ code: "PRODUCTION_TARGET_REFUSED" });
    await expect(runSuite({ sizes: [2], repeats: 1, env: { [APP_CONNECTION_ENV]: cs("ld0appacct") }, onRun: () => { runs++; } })).rejects.toMatchObject({ code: "PRODUCTION_CONTEXT_REFUSED" });
    await expect(runOnce({ users: 2 }, { storage: "azure-blob", container: "ld0-run" }, { env: isolated("examprodstore") })).rejects.toMatchObject({ code: "PRODUCTION_TARGET_REFUSED" });
    expect(runs).toBe(0);
  });
});

// Review Fix 1 (F1) — the connection string is read the strict way: the Azure SDK takes the FIRST value of a repeated key, so a guard
// that read another value would check one account and connect to another. Each row below was ACCEPTED by the guard before the fix
// while the SDK would have connected to the other (production-like) account; all synthetic, nothing connects.
describe("LD0 target guard — a connection string the SDK would read differently is refused (F1)", () => {
  const SAS = "sv=2024-01-01&sig=not-a-real-signature";
  const probe = (cs, declared = "ld0iso") => resolveTarget({ storage: "azure-blob", container: "ld0-run", env: { [ISOLATED_ENV]: ISOLATED_VALUE, [ACCOUNT_ENV]: declared, [CONNECTION_ENV]: cs } });
  // [connection string, the refusal expected] — the exact code, so that each layer of the guard is proven on its own (the Azure SDK
  // cross-check behind them would refuse most of these too).
  const rows = {
    "a repeated AccountName whose FIRST value is production": ["TARGET_CONNECTION_STRING_INVALID", "DefaultEndpointsProtocol=https;AccountName=tadrisprodstore;AccountKey=" + FAKE_KEY + ";EndpointSuffix=core.windows.net;AccountName=ld0iso"],
    "a repeated BlobEndpoint whose FIRST value is production": ["TARGET_CONNECTION_STRING_INVALID", "DefaultEndpointsProtocol=https;AccountName=ld0iso;AccountKey=" + FAKE_KEY + ";BlobEndpoint=https://tadrisprodstore.blob.core.windows.net;BlobEndpoint=https://ld0iso.blob.core.windows.net"],
    "AccountName of the declared account, BlobEndpoint of another account (key)": ["TARGET_ACCOUNT_MISMATCH", "DefaultEndpointsProtocol=https;AccountName=ld0iso;AccountKey=" + FAKE_KEY + ";BlobEndpoint=https://examappstorage.blob.core.windows.net/"],
    "a SAS string whose BlobEndpoint is another account, AccountName the declared one": ["TARGET_ACCOUNT_MISMATCH", "BlobEndpoint=https://examappstorage.blob.core.windows.net/;SharedAccessSignature=" + SAS + ";AccountName=ld0iso"],
    "a BlobEndpoint with user information (the request host is the part after @)": ["TARGET_ENDPOINT_INVALID", "DefaultEndpointsProtocol=https;AccountName=ld0iso;AccountKey=" + FAKE_KEY + ";BlobEndpoint=https://ld0iso.blob.core.windows.net@examappstorage.blob.core.windows.net/"]
  };
  for (const [name, [code, cs]] of Object.entries(rows)) {
    it("refused: " + name, () => {
      const t = probe(cs);
      expect(t.ok, JSON.stringify(t)).toBe(false);
      expect(t.code).toBe(code);
    });
  }
  it("keys in another case, unknown keys, empty values, userinfo, ports, paths, an IP, a trailing-dot or nested host are refused too", () => {
    const base = "DefaultEndpointsProtocol=https;AccountName=ld0iso;AccountKey=" + FAKE_KEY;
    const cases = [
      ["TARGET_CONNECTION_STRING_INVALID", base + ";accountname=ld0iso"], ["TARGET_CONNECTION_STRING_INVALID", base + ";AccountName=ld0iso"],
      ["TARGET_CONNECTION_STRING_INVALID", base + ";BlobEndPoint=https://ld0iso.blob.core.windows.net"], ["TARGET_CONNECTION_STRING_INVALID", base + ";EndpointSuffix="],
      ["TARGET_CONNECTION_STRING_INVALID", base + ";Junk"], ["TARGET_CONNECTION_STRING_INVALID", "https://ld0iso.blob.core.windows.net/?" + SAS],
      ["TARGET_ENDPOINT_INVALID", base + ";BlobEndpoint=https://u@ld0iso.blob.core.windows.net/"],
      ["TARGET_ENDPOINT_INVALID", base + ";BlobEndpoint=https://ld0iso.blob.core.windows.net:444/"], ["TARGET_ENDPOINT_INVALID", base + ";BlobEndpoint=https://ld0iso.blob.core.windows.net/other"],
      ["TARGET_ENDPOINT_INVALID", base + ";BlobEndpoint=https://20.60.1.1/ld0iso"],
      ["TARGET_NOT_BLOB_STORAGE", base + ";BlobEndpoint=https://ld0iso.blob.core.windows.net./"], ["TARGET_NOT_BLOB_STORAGE", base + ";EndpointSuffix=core.chinacloudapi.cn"],
      ["TARGET_NOT_BLOB_STORAGE", "BlobEndpoint=https://x.ld0iso.blob.core.windows.net/;SharedAccessSignature=" + SAS]
    ];
    for (const [code, cs] of cases) expect(probe(cs).code, cs.replace(FAKE_KEY, "<key>")).toBe(code);
    // https on both: the declared protocol and the endpoint itself
    expect(probe("DefaultEndpointsProtocol=https;AccountName=ld0iso;AccountKey=" + FAKE_KEY + ";BlobEndpoint=http://ld0iso.blob.core.windows.net/").code).toBe("TARGET_REQUIRES_HTTPS");
    expect(probe("DefaultEndpointsProtocol=http;AccountName=ld0iso;AccountKey=" + FAKE_KEY + ";BlobEndpoint=https://ld0iso.blob.core.windows.net/").code).toBe("TARGET_REQUIRES_HTTPS");
    // a host that merely ends like an account (no ".blob.core.windows.net") is not Blob Storage
    expect(probe("BlobEndpoint=https://ld0iso-blob-core-windows-net/;SharedAccessSignature=" + SAS).code).toBe("TARGET_NOT_BLOB_STORAGE");
    // an empty key is no key: a SAS string with an empty AccountKey is malformed, not "a key without AccountName"
    expect(probe("BlobEndpoint=https://ld0iso.blob.core.windows.net/;SharedAccessSignature=" + SAS + ";AccountKey=").code).toBe("TARGET_CONNECTION_STRING_INVALID");
    // a declared account that looks like production is refused as such, whatever the string names
    expect(probe(cs("ld0iso"), "tadrisprod").code).toBe("PRODUCTION_TARGET_REFUSED");
    // a nested host is refused even when the declaration repeats it
    expect(probe("BlobEndpoint=https://x.ld0iso.blob.core.windows.net/;SharedAccessSignature=" + SAS, "x.ld0iso")).toMatchObject({ ok: false, code: "TARGET_NOT_BLOB_STORAGE" });
  });
  it("AccountName, the endpoint host and the declared account must all name one account", () => {
    expect(probe(cs("ld0iso"), "ld0other")).toMatchObject({ ok: false, code: "TARGET_ACCOUNT_MISMATCH" });
    expect(probe("DefaultEndpointsProtocol=https;AccountName=ld0iso;AccountKey=" + FAKE_KEY + ";BlobEndpoint=https://ld0other.blob.core.windows.net/", "ld0other")).toMatchObject({ ok: false, code: "TARGET_ACCOUNT_MISMATCH" });
    expect(probe(cs("ld0iso", ";BlobEndpoint=https://ld0iso.blob.core.windows.net/"))).toMatchObject({ ok: true, describe: { account: "ld0iso" } });
  });
  it("a portal SAS string needs no hand-added AccountName: the account is derived from the endpoint host and checked against the declaration", () => {
    const sas = "BlobEndpoint=https://ld0iso.blob.core.windows.net/;SharedAccessSignature=" + SAS;
    const t = probe(sas);
    expect(t).toMatchObject({ ok: true, kind: "azure-blob", describe: { kind: "azure-blob", account: "ld0iso", container: "ld0-run" } });
    expect(JSON.stringify(t)).not.toContain("sig=");
    expect(probe(sas, "ld0other")).toMatchObject({ ok: false, code: "TARGET_ACCOUNT_MISMATCH" });
    expect(probe("BlobEndpoint=https://ld0iso.blob.core.windows.net/")).toMatchObject({ ok: false, code: "TARGET_NOT_CONFIGURED" });
    expect(probe("BlobEndpoint=https://ld0iso.blob.core.windows.net/;AccountKey=" + FAKE_KEY)).toMatchObject({ ok: false, code: "TARGET_NOT_CONFIGURED" });
  });
  it("the production refusal by name is a heuristic: a production account named without a marker is accepted ONLY with the owner's double declaration", () => {
    // Documented limitation (docs §5): the name check cannot recognize every production account; the declaration is the control.
    expect(resolveTarget({ storage: "azure-blob", container: "ld0-run", env: { [CONNECTION_ENV]: cs("examappstorage") } })).toMatchObject({ ok: false, code: "TARGET_NOT_DECLARED_ISOLATED" });
    expect(probe(cs("examappstorage"), "ld0iso")).toMatchObject({ ok: false, code: "TARGET_ACCOUNT_MISMATCH" });
  });
});

// Review Fix 1 (F6) — the handlers read process.env, so THIS process holding the application's connection string is a production
// context even when the caller passes an empty environment: refused by the in-process check, the suite and a run.
describe("LD0 target guard — the process's own AZURE_STORAGE_CONNECTION_STRING is refused whatever env the caller passes (F6)", () => {
  it("resolveTargetInProcess, runSuite and runOnce refuse with PRODUCTION_CONTEXT_REFUSED", async () => {
    const before = Object.prototype.hasOwnProperty.call(process.env, APP_CONNECTION_ENV) ? process.env[APP_CONNECTION_ENV] : undefined;
    process.env[APP_CONNECTION_ENV] = cs("ld0appacct");
    let runs = 0;
    try {
      expect(resolveTargetInProcess({}, {})).toMatchObject({ ok: false, code: "PRODUCTION_CONTEXT_REFUSED" });
      expect(resolveTargetInProcess({ storage: "azure-blob", container: "ld0-run" }, isolated("ld0isolatedacct"))).toMatchObject({ ok: false, code: "PRODUCTION_CONTEXT_REFUSED" });
      await expect(runSuite({ sizes: [2], repeats: 1, env: {}, onRun: () => { runs++; } })).rejects.toMatchObject({ code: "PRODUCTION_CONTEXT_REFUSED" });
      await expect(runOnce({ users: 2 }, { storage: "memory" }, { env: {} })).rejects.toMatchObject({ code: "PRODUCTION_CONTEXT_REFUSED" });
    } finally {
      if (before === undefined) delete process.env[APP_CONNECTION_ENV]; else process.env[APP_CONNECTION_ENV] = before;
    }
    expect(runs).toBe(0);
    expect(process.env[APP_CONNECTION_ENV]).toBe(before);
  });
});
