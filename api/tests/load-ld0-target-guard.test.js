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
