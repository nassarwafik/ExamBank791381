import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, existsSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generateSnapshot, writeSnapshot, cloneFiles, seededRandom } from "./lib/restore-verify/fixture.mjs";
import { verifyRestore, arabicSummary, exitCodeFor, EXIT, MANIFEST_NAME, PRODUCTION_ACK_ENV, PRODUCTION_ACK_VALUE, FINDING_TYPES, INFO_TYPES, canonical, diffPaths, checkInputStrings, exactCanonical, printableName } from "./lib/restore-verify/verify.mjs";
import { classify } from "./lib/restore-verify/inventory.mjs";
import { main as cliMain } from "./restore-verify.mjs";
import { main as fixtureMain } from "./restore-verify-fixture.mjs";

// DR1 (docs/enterprise-dr1-restore-verifier.md §3–§5) — the restore verifier catches every planted defect (a deleted document, a changed
// mark, an answer brought back at an older revision, a missing audit record, a truncated document, a document restored under the wrong
// name, an unknown extra document), treats an ETag-only or formatting-only difference as no loss, never writes to its inputs, and
// refuses anything that looks like production. Synthetic data only (scripts/lib/restore-verify/fixture.mjs); no network.

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERIFY_SRC = path.join(REPO, "scripts/lib/restore-verify/verify.mjs");
let work, original, snap, n = 0;
const ENV = {};   // the verifier's environment in these tests: nothing set, never process.env

const keysWhere = (files, test) => [...files.keys()].filter(test);
const parse = buf => JSON.parse(buf.toString("utf8"));
const put = (files, key, value) => files.set(key, Buffer.from(JSON.stringify(value, null, 2), "utf8"));
async function restoredWith(change, manifestChange = m => m) {
  const files = cloneFiles(snap.files);
  change(files);
  const dir = path.join(work, "restored-" + ++n);
  await writeSnapshot(dir, { files, manifest: manifestChange({ ...snap.manifest, label: "restored copy " + n }) });
  return dir;
}
const verify = (restored, opts = {}) => verifyRestore({ original, restored, env: ENV, ...opts });
const expectLoss = (r, type, keyPart) => {
  expect(r.ok).toBe(false);
  expect(exitCodeFor(r)).toBe(EXIT.LOSS);
  const f = r.findings.find(x => x.types.includes(type) && (!keyPart || x.key.includes(keyPart)));
  expect(f, type + " in " + JSON.stringify(r.findings.map(x => x.types.join("+") + " " + x.key))).toBeTruthy();
  return f;
};
const hashTree = dir => {
  const out = {};
  const walk = (d, rel) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name), r = rel + "/" + e.name; if (e.isDirectory()) { out[r + "/"] = "dir"; walk(p, r); } else { const st = statSync(p); out[r] = createHash("sha256").update(readFileSync(p)).digest("hex") + ":" + st.mtimeMs + ":" + st.size; } } };
  walk(dir, "");
  return out;
};
// the submissions of the fixture, by phase (0 a draft only, 1 graded, 2 coding grading retryable)
const submissionKeys = () => keysWhere(snap.files, k => k.startsWith("bank/platform/submissions/"));
const gradedKey = () => submissionKeys().find(k => { const d = parse(snap.files.get(k)); return d.attempts.length && d.attempts[0].finalized; });
const draftKey = () => submissionKeys().find(k => !parse(snap.files.get(k)).attempts.length);
const retryableKey = () => submissionKeys().find(k => { const d = parse(snap.files.get(k)); return d.attempts.length && !d.attempts[0].finalized; });

beforeAll(async () => {
  work = mkdtempSync(path.join(tmpdir(), "dr1-restore-verify-"));
  snap = generateSnapshot({ seed: 7, teachers: 2, classesPerTeacher: 1, studentsPerClass: 6 });
  original = path.join(work, "original");
  await writeSnapshot(original, snap);
});
afterAll(() => { if (work) rmSync(work, { recursive: true, force: true }); });

describe("DR1 — the synthetic snapshot", () => {
  it("is deterministic by seed and differs between seeds", () => {
    const a = generateSnapshot({ seed: 7 }), b = generateSnapshot({ seed: 7 }), c = generateSnapshot({ seed: 8 });
    expect([...a.files.keys()]).toEqual([...b.files.keys()]);
    for (const [k, v] of a.files) expect(v.equals(b.files.get(k)), k).toBe(true);
    expect(JSON.stringify(a.manifest)).toBe(JSON.stringify(b.manifest));
    expect(JSON.stringify([...c.files.keys()])).not.toBe(JSON.stringify([...a.files.keys()]));
    const r1 = seededRandom(3), r2 = seededRandom(3);
    expect([r1(), r1(), r1()]).toEqual([r2(), r2(), r2()]);
  });

  it("is synthetic: fake names, SYN- codes, no identity-number-like value, declared synthetic", () => {
    expect(snap.manifest.environment).toBe("synthetic");
    const users = keysWhere(snap.files, k => k.startsWith("bank/platform/users/")).map(k => parse(snap.files.get(k)));
    expect(users.length).toBe(12);
    for (const u of users) { expect(u.code).toMatch(/^SYN-\d{4}$/); expect(u.displayName).toMatch(/^طالب اصطناعي \d\d$/); }
    for (const [k, v] of snap.files) if (k.endsWith(".json")) expect(v.toString("utf8"), k).not.toMatch(/(^|[^0-9a-f])\d{9}([^0-9a-f]|$)/);
  });

  it("covers the platform: every document is classified, and drafts, graded and retryable attempts, coding jobs, gradebooks, audit, binaries exist", () => {
    for (const k of snap.files.keys()) { const c = k.split("/")[0]; expect(classify(c, k.slice(c.length + 1)), k).not.toBe(null); }
    expect(draftKey()).toBeTruthy();
    expect(gradedKey()).toBeTruthy();
    expect(retryableKey()).toBeTruthy();
    expect(parse(snap.files.get(retryableKey())).attempts[0].score).toBe(null);   // never a zero for a technical state
    for (const p of ["bank/platform/coding-grading-jobs/", "bank/platform/gradebooks/", "bank/platform/audit/", "bank/platform/audit-index/", "bank/platform/owner-audit/", "bank/platform/assignments/", "assets/", "raw/imports/", "bank/platform/locks/", "bank/index/"]) {
      expect(keysWhere(snap.files, k => k.startsWith(p)).length, p).toBeGreaterThan(0);
    }
  });
});

describe("DR1 — an identical restore is NO LOSS", () => {
  it("every document compared, nothing found, exit 0, Arabic summary says no loss", async () => {
    const r = await verify(await restoredWith(() => {}));
    expect(r.ok).toBe(true);
    expect(r.verdict).toBe("NO_LOSS");
    expect(r.findings).toEqual([]);
    expect(r.counts.compared).toBe(snap.files.size);
    expect(r.counts.identical).toBe(snap.files.size);
    expect(r.ignored).toEqual([]);
    expect(exitCodeFor(r)).toBe(EXIT.NO_LOSS);
    expect(arabicSummary(r)).toContain("لا فقد");
    expect(arabicSummary(r)).toContain("لم يُترك أي مسار");
  });
});

describe("DR1 — every planted defect is caught (exit non-zero)", () => {

  it("a deleted submission → missing", async () => {
    const key = gradedKey();
    const r = await verify(await restoredWith(f => f.delete(key)));
    const f = expectLoss(r, "missing", key);
    expect(f.criticality).toBe("critical");
    expect(r.findings.length).toBe(1);
    expect(arabicSummary(r)).toContain("مستند مفقود");
  });

  it("a changed mark → markChanged (score and percentage paths, never their values)", async () => {
    const key = gradedKey();
    const r = await verify(await restoredWith(f => { const d = parse(f.get(key)); d.attempts[0].score += 1; put(f, key, d); }));
    const f = expectLoss(r, "markChanged", key);
    expect(f.detail.paths).toContain("$.attempts[0].score");
    expect(JSON.stringify(f)).not.toContain(String(parse(snap.files.get(key)).attempts[0].score + 1) + ",");
  });

  it("a changed applied coding result → markChanged", async () => {
    const key = gradedKey();
    const r = await verify(await restoredWith(f => { const d = parse(f.get(key)); d.attempts[0].codingGrading.targets.q3.result.score = 7; put(f, key, d); }));
    expectLoss(r, "markChanged", key);
  });

  it("an answer brought back at an older draft revision → olderVersion (draftRevision)", async () => {
    const key = draftKey();
    const r = await verify(await restoredWith(f => { const d = parse(f.get(key)); d.draftRevision -= 1; d.draftAnswers.q2 = "إجابة أقدم"; d.draftSavedAt = "2026-08-01T00:00:00.000Z"; put(f, key, d); }));
    const fnd = expectLoss(r, "olderVersion", key);
    expect(fnd.detail.olderFields).toEqual(expect.arrayContaining(["draftRevision", "draftSavedAt"]));
  });

  it("a submission brought back from before the student submitted → olderVersion (attempts.length)", async () => {
    const key = gradedKey();
    const r = await verify(await restoredWith(f => { const d = parse(f.get(key)); d.attempts = []; put(f, key, d); }));
    const fnd = expectLoss(r, "olderVersion", key);
    expect(fnd.detail.olderFields).toContain("attempts.length");
  });

  it("an official coding target brought back at an older revision → olderVersion; a newer one is a difference, not older", async () => {
    const key = gradedKey();
    const newer = await restoredWith(f => { const d = parse(f.get(key)); d.attempts[0].codingGrading.targets.q3.revision = 2; put(f, key, d); });
    const back = await verifyRestore({ original: newer, restored: original, env: ENV });   // the original had revision 2, the copy has 1
    const f = back.findings.find(x => x.key === key);
    expect(f.types).toContain("olderVersion");
    expect(f.detail.olderFields).toEqual(["attempts[0].codingGrading.targets.q3.revision"]);
    const ahead = await verify(newer);                                                      // the copy is AHEAD (2 > 1)
    expect(ahead.ok).toBe(false);
    expect(ahead.findings.find(x => x.key === key).types).not.toContain("olderVersion");
  });

  it("a missing audit record → auditGap; an altered one → auditAltered", async () => {
    const key = keysWhere(snap.files, k => k.startsWith("bank/platform/audit/"))[2];
    expectLoss(await verify(await restoredWith(f => f.delete(key))), "auditGap", key);
    const ownerKey = keysWhere(snap.files, k => k.startsWith("bank/platform/owner-audit/"))[0];
    expectLoss(await verify(await restoredWith(f => f.delete(ownerKey))), "auditGap", ownerKey);
    const r = await verify(await restoredWith(f => { const d = parse(f.get(key)); d.action = "something.else"; put(f, key, d); }));
    expectLoss(r, "auditAltered", key);
  });

  it("a truncated JSON document → corrupt", async () => {
    const key = gradedKey();
    const r = await verify(await restoredWith(f => { const b = f.get(key); f.set(key, b.subarray(0, Math.floor(b.length / 2))); }));
    expectLoss(r, "corrupt", key);
  });

  it("a document restored under the wrong prefix → misplaced (from → to), not a silent extra", async () => {
    const key = gradedKey(), wrong = "bank/platform/assignments/" + path.basename(key);
    const r = await verify(await restoredWith(f => { f.set(wrong, f.get(key)); f.delete(key); }));
    const fnd = expectLoss(r, "misplaced", key);
    expect(fnd.detail.restoredAs).toBe(wrong);
    expect(r.findings.some(x => x.key === wrong)).toBe(false);
    const unknown = "bank/platform/submissions-old/" + path.basename(key);
    const r2 = await verify(await restoredWith(f => { f.set(unknown, f.get(key)); f.delete(key); }));
    expect(expectLoss(r2, "misplaced", key).detail.restoredAs).toBe(unknown);
  });

  it("an extra unknown document → unclassified; an extra classified one → extra; a stray container folder → unclassified", async () => {
    const r = await verify(await restoredWith(f => put(f, "bank/platform/mystery-store/x.json", { a: 1 })));
    expectLoss(r, "unclassified", "mystery-store");
    const r2 = await verify(await restoredWith(f => put(f, "bank/platform/users/00000000-0000-4000-a000-000000000000.json", { userId: "x" })));
    expectLoss(r2, "extra", "00000000-0000-4000-a000-000000000000");
    const r3 = await verify(await restoredWith(f => put(f, "backup/platform/users/x.json", { a: 1 })));
    expectLoss(r3, "unclassified", "backup");
  });

  it("a gradebook difference → gradebookDiff; a changed image → binaryDiff; a changed class → contentDiff", async () => {
    const gb = keysWhere(snap.files, k => k.endsWith("/entries.json"))[0];
    const r = await verify(await restoredWith(f => { const d = parse(f.get(gb)); d.cells = {}; put(f, gb, d); }));
    expectLoss(r, "gradebookDiff", gb);
    const img = keysWhere(snap.files, k => k.startsWith("assets/"))[0];
    expectLoss(await verify(await restoredWith(f => f.set(img, Buffer.concat([f.get(img), Buffer.from([0])])))), "binaryDiff", img);
    const cls = keysWhere(snap.files, k => k.startsWith("bank/platform/classes/"))[0];
    const r3 = await verify(await restoredWith(f => { const d = parse(f.get(cls)); d.name = "اسم آخر"; put(f, cls, d); }));
    expect(expectLoss(r3, "contentDiff", cls).detail.paths).toEqual(["$.name"]);
  });

  it("the Arabic summary names each finding and the report counts them by type", async () => {
    const key = gradedKey(), audit = keysWhere(snap.files, k => k.startsWith("bank/platform/audit/"))[0];
    const r = await verify(await restoredWith(f => { f.delete(key); f.delete(audit); }));
    expect(r.counts.byType).toEqual({ missing: 1, auditGap: 1 });
    const s = arabicSummary(r);
    expect(s).toContain("يوجد فقد أو اختلاف");
    expect(s).toContain("فجوة في سجل التدقيق");
    expect(s).toContain(key);
    for (const f of r.findings) expect(FINDING_TYPES).toContain(f.type);
  });
});

describe("DR1 — differences that are NOT a loss (decided and documented)", () => {
  it("an ETag-only difference with equal content → informational etagOnly, exit 0", async () => {
    const r = await verify(await restoredWith(() => {}, m => ({ ...m, etags: Object.fromEntries(Object.keys(m.etags).map(k => [k, "\"0x8DDFFFFFFFFFFF\""])) })));
    expect(r.ok).toBe(true);
    expect(r.counts.informational.etagOnly).toBe(snap.files.size);
    expect(exitCodeFor(r)).toBe(EXIT.NO_LOSS);
    expect(INFO_TYPES).toContain("etagOnly");
  });

  it("a re-serialized document (other key order and indentation) → informational formattingOnly, exit 0", async () => {
    const key = gradedKey();
    const r = await verify(await restoredWith(f => { const d = parse(f.get(key)); const rev = Object.fromEntries(Object.entries(d).reverse()); f.set(key, Buffer.from(JSON.stringify(rev))); }));
    expect(r.ok).toBe(true);
    expect(r.informational).toEqual([{ type: "formattingOnly", key }]);
  });

  it("canonical JSON ignores key order; diffPaths returns paths only", () => {
    expect(canonical({ b: 1, a: [1, { d: 2, c: 3 }] })).toBe(canonical({ a: [1, { c: 3, d: 2 }], b: 1 }));
    expect(diffPaths({ a: 1, b: { c: [1, 2] } }, { a: 1, b: { c: [1, 3, 4] }, z: 0 })).toEqual(["$.b.c[1]", "$.b.c[2]", "$.z"]);
  });
});

describe("DR1 — ignoring is explicit and listed, never implicit; a source of truth is never ignored", () => {
  it("a regenerable or operational document missing is a finding unless --ignore-regenerable is given; then it is listed with counts", async () => {
    const idx = "bank/platform/assignment-index/summary-cache.json", lock = keysWhere(snap.files, k => k.startsWith("bank/platform/locks/"))[0];
    const dir = await restoredWith(f => { f.delete(idx); f.delete(lock); });
    const strict = await verify(dir);
    expect(strict.ok).toBe(false);
    expect(strict.findings.map(f => f.key).sort()).toEqual([idx, lock].sort());
    const loose = await verify(dir, { ignoreRegenerable: true });
    expect(loose.ok).toBe(true);
    const listed = Object.fromEntries(loose.ignored.map(g => [g.container + "/" + g.prefix, g]));
    expect(listed["bank/platform/assignment-index/summary-cache.json"]).toMatchObject({ class: "regenerable", original: 1, restored: 0 });
    expect(listed["bank/platform/locks/"]).toMatchObject({ class: "operational", original: 2, restored: 1 });
    expect(loose.ignored.every(g => g.class !== "sourceOfTruth")).toBe(true);
    expect(arabicSummary(loose)).toContain("bank/platform/assignment-index/summary-cache.json");
    const one = await verify(dir, { ignore: ["platform/assignment-index/summary-cache.json"] });
    expect(one.findings.map(f => f.key)).toEqual([lock]);
    expect(one.ignored.map(g => g.prefix)).toEqual(["platform/assignment-index/summary-cache.json"]);
  });

  it("ignoring a source-of-truth or unknown prefix is refused", async () => {
    const dir = await restoredWith(() => {});
    await expect(verify(dir, { ignore: ["platform/submissions/"] })).rejects.toMatchObject({ code: "IGNORE_SOURCE_OF_TRUTH" });
    await expect(verify(dir, { ignore: ["platform/audit/"] })).rejects.toMatchObject({ code: "IGNORE_SOURCE_OF_TRUTH" });
    await expect(verify(dir, { ignore: ["platform/nothing/"] })).rejects.toMatchObject({ code: "IGNORE_UNKNOWN" });
    await expect(verify(dir, { ignore: ["index/questions-index.json"] })).rejects.toMatchObject({ code: "IGNORE_SOURCE_OF_TRUTH" });
  });

  it("the questions index has no rebuild tool: losing it is a finding even with --ignore-regenerable (Review Fix 1)", async () => {
    const idx = "bank/index/questions-index.json";
    const r = await verify(await restoredWith(f => f.delete(idx)), { ignoreRegenerable: true });
    expectLoss(r, "missing", idx);
    expect(r.ignored.map(g => g.prefix)).not.toContain("index/questions-index.json");
  });
});

describe("DR1 — never production", () => {
  it("a storage URL or a connection string as an input is refused (the verifier has no network code)", async () => {
    for (const bad of ["https://exampleacct.blob.core.windows.net/bank", "DefaultEndpointsProtocol=https;AccountName=example;AccountKey=abc", "/tmp/x?sv=1&sig=abc", "azure://bank"]) {
      await expect(verifyRestore({ original, restored: bad, env: ENV })).rejects.toMatchObject({ code: "REMOTE_INPUT_REFUSED" });
      await expect(verifyRestore({ original: bad, restored: original, env: ENV })).rejects.toMatchObject({ code: "REMOTE_INPUT_REFUSED" });
    }
  });

  it("a snapshot without a manifest, or declaring another environment, is refused; production needs the owner's acknowledgement", async () => {
    const noManifest = path.join(work, "no-manifest");
    mkdirSync(path.join(noManifest, "bank"), { recursive: true });
    await expect(verify(noManifest)).rejects.toMatchObject({ code: "SNAPSHOT_UNDECLARED" });
    await expect(verify(await restoredWith(() => {}, m => ({ ...m, environment: "staging" })))).rejects.toMatchObject({ code: "SNAPSHOT_UNDECLARED" });
    await expect(verify(await restoredWith(() => {}, m => ({ ...m, format: "other/1" })))).rejects.toMatchObject({ code: "SNAPSHOT_UNDECLARED" });
    const prod = await restoredWith(() => {}, m => ({ ...m, environment: "production" }));
    await expect(verify(prod)).rejects.toMatchObject({ code: "PRODUCTION_SNAPSHOT_REFUSED" });
    await expect(verifyRestore({ original, restored: prod, env: { [PRODUCTION_ACK_ENV]: "yes" } })).rejects.toMatchObject({ code: "PRODUCTION_SNAPSHOT_REFUSED" });
    const acknowledged = await verifyRestore({ original, restored: prod, env: { [PRODUCTION_ACK_ENV]: PRODUCTION_ACK_VALUE } });   // passed as a value, never set in process.env
    expect(acknowledged.ok).toBe(true);
    expect(process.env[PRODUCTION_ACK_ENV]).toBeUndefined();
  });

  it("a process configured with a real storage account is refused; the development emulator setting is not", async () => {
    const dir = await restoredWith(() => {});
    await expect(verifyRestore({ original, restored: dir, env: { AZURE_STORAGE_CONNECTION_STRING: "DefaultEndpointsProtocol=https;AccountName=example;AccountKey=ZmFrZQ==;EndpointSuffix=core.windows.net" } })).rejects.toMatchObject({ code: "PRODUCTION_CONTEXT_REFUSED" });
    expect((await verifyRestore({ original, restored: dir, env: { AZURE_STORAGE_CONNECTION_STRING: "UseDevelopmentStorage=true" } })).ok).toBe(true);
    expect(checkInputStrings({ original: "/a", restored: "/b", env: {} })).toBe(null);
  });

  it("the same directory twice, nested inputs, a missing input are refused", async () => {
    await expect(verifyRestore({ original, restored: original, env: ENV })).rejects.toMatchObject({ code: "SAME_INPUT" });
    await expect(verifyRestore({ original, restored: path.join(original, "bank"), env: ENV })).rejects.toMatchObject({ code: "NESTED_INPUT" });
    await expect(verifyRestore({ original, restored: path.join(work, "does-not-exist"), env: ENV })).rejects.toMatchObject({ code: "INPUT_NOT_FOUND" });
  });
});

describe("DR1 — the verifier never writes to its inputs", () => {
  it("both inputs are byte-for-byte, mtime and listing unchanged after a run with findings, through the library and the CLI", async () => {
    const key = gradedKey();
    const restored = await restoredWith(f => { f.delete(key); put(f, "bank/platform/mystery/x.json", {}); });
    const before = [hashTree(original), hashTree(restored)];
    const r = await verify(restored);
    expect(r.ok).toBe(false);
    const out = [];
    const code = await cliMain(["--original", original, "--restored", restored, "--json"], { env: ENV, stdout: s => out.push(s), stderr: s => out.push(s) });
    expect(code).toBe(EXIT.LOSS);
    expect([hashTree(original), hashTree(restored)]).toEqual(before);
  });

  it("the library imports only read functions and names no write, delete or network API", () => {
    const src = readFileSync(VERIFY_SRC, "utf8");
    const imports = [...src.matchAll(/^import\s+(.+?)\s+from\s+"([^"]+)";$/gm)].map(m => [m[2], m[1]]);
    expect(Object.fromEntries(imports)["node:fs/promises"]).toBe("{ lstat, readdir, readFile, realpath }");
    expect(imports.map(([from]) => from).sort()).toEqual(["./inventory.mjs", "node:crypto", "node:fs/promises", "node:path"]);
    expect(src).not.toMatch(/\b(writeFile|appendFile|mkdir|rmdir|rmSync|unlink|rename|copyFile|truncate|chmod|chown|utimes|createWriteStream|symlink|writeSync|openSync)\b/);
    expect(src).not.toMatch(/\bimport\s*\(/);
    expect(src).not.toMatch(/require\s*\(/);
    expect(src).not.toMatch(/node:(https?|net|tls|dgram)|@azure|fetch\s*\(/);
  });

  it("the CLI writes its report only to a NEW file outside both inputs", async () => {
    const restored = await restoredWith(() => {});
    const quiet = { env: ENV, stdout: () => {}, stderr: () => {} };
    const inside = path.join(restored, "report.json");
    expect(await cliMain(["--original", original, "--restored", restored, "--out", inside], quiet)).toBe(EXIT.REFUSED);
    expect(existsSync(inside)).toBe(false);
    expect(await cliMain(["--original", original, "--restored", restored, "--out", path.join(original, "bank", "r.json")], quiet)).toBe(EXIT.REFUSED);
    const out = path.join(work, "report-" + n + ".json");
    expect(await cliMain(["--original", original, "--restored", restored, "--out", out], quiet)).toBe(EXIT.NO_LOSS);
    const report = JSON.parse(readFileSync(out, "utf8"));
    expect(report.format).toBe("tadris-restore-verify-report/1");
    expect(report.ok).toBe(true);
    expect(await cliMain(["--original", original, "--restored", restored, "--out", out], quiet)).toBe(EXIT.REFUSED);   // never overwrites
  });
});

describe("DR1 — the command lines", () => {
  it("exit codes: 0 no loss, 1 loss, 2 refused, 3 usage; the summary is Arabic, --json is the report", async () => {
    const lines = [], push = s => lines.push(s), io = { env: ENV, stdout: push, stderr: push };
    expect(await cliMain(["--original", original, "--restored", await restoredWith(() => {})], io)).toBe(0);
    expect(lines.join("")).toContain("النتيجة: لا فقد");
    lines.length = 0;
    expect(await cliMain(["--original", original, "--restored", await restoredWith(f => f.delete(gradedKey())), "--json"], io)).toBe(1);
    expect(JSON.parse(lines.join("")).counts.byType.missing).toBe(1);
    expect(await cliMain(["--original", original, "--restored", "https://exampleacct.blob.core.windows.net/bank"], io)).toBe(2);
    expect(await cliMain(["--original", original], io)).toBe(3);
    expect(await cliMain(["--original", original, "--restored", original, "--bogus"], io)).toBe(3);
  });

  it("the real process: node scripts/restore-verify.mjs exits 1 on a planted loss and 0 on an identical copy", async () => {
    const lost = await restoredWith(f => f.delete(keysWhere(f, k => k.startsWith("bank/platform/audit/"))[0]));
    const env = { ...process.env };
    delete env.AZURE_STORAGE_CONNECTION_STRING;
    delete env[PRODUCTION_ACK_ENV];
    const run = dir => spawnSync(process.execPath, [path.join(REPO, "scripts/restore-verify.mjs"), "--original", original, "--restored", dir], { encoding: "utf8", env });
    const bad = run(lost);
    expect(bad.status).toBe(1);
    expect(bad.stdout).toContain("فجوة في سجل التدقيق");
    expect(run(await restoredWith(() => {})).status).toBe(0);
  });

  it("the fixture command writes a snapshot into an empty directory, identical to the generator, and refuses a non-empty one", async () => {
    const dir = path.join(work, "fixture-cli");
    const io = { stdout: () => {}, stderr: () => {} };
    expect(await fixtureMain(["--out", dir, "--seed", "7"], io)).toBe(0);
    const r = await verifyRestore({ original, restored: dir, env: ENV });
    expect(r.ok).toBe(true);
    expect(JSON.parse(readFileSync(path.join(dir, MANIFEST_NAME), "utf8")).seed).toBe(7);
    expect(await fixtureMain(["--out", dir, "--seed", "7"], io)).toBe(3);
    expect(await fixtureMain(["--out", path.join(work, "x"), "--seed", "0"], io)).toBe(3);
    expect(await fixtureMain(["--out", path.join(work, "y"), "--environment", "production"], io)).toBe(3);
  });
});

// DR1 Review Fix 1 — properties the design record states, each pinned by a test (the independent review's surviving mutants RV4–RV17).
describe("DR1 Review Fix 1 — links, corrupt originals, lossless comparison, the report's place", () => {
  // a fresh ORIGINAL and RESTORED pair from the synthetic snapshot, each changed by its own function
  async function freshPair(changeOriginal, changeRestored) {
    const id = ++n, dirs = [];
    for (const [side, change] of [["original", changeOriginal], ["restored", changeRestored]]) {
      const files = cloneFiles(snap.files);
      change(files);
      const dir = path.join(work, "pair-" + id + "-" + side);
      await writeSnapshot(dir, { files, manifest: { ...snap.manifest, label: side + " " + id } });
      dirs.push(dir);
    }
    return dirs;
  }
  const classKey = () => keysWhere(snap.files, k => k.startsWith("bank/platform/classes/"))[0];

  it("a link inside a snapshot — to a file, to a folder, at the root — is reported as unsupportedEntry on each side, never followed", async () => {
    const outside = path.join(work, "link-target-" + ++n);
    mkdirSync(path.join(outside, "deep"), { recursive: true });
    writeFileSync(path.join(outside, "secret.json"), JSON.stringify({ planted: true }));
    writeFileSync(path.join(outside, "deep", "inner.json"), JSON.stringify({ planted: true }));
    const [a, b] = await freshPair(() => {}, () => {});
    const links = ["bank/platform/classes/link.json", "bank/platform/linked-folder", "notes"];
    for (const dir of [a, b]) {   // the SAME links on both sides: a verifier that skipped or followed them would see no difference
      symlinkSync(path.join(outside, "secret.json"), path.join(dir, "bank/platform/classes/link.json"));
      symlinkSync(outside, path.join(dir, "bank/platform/linked-folder"));
      symlinkSync(outside, path.join(dir, "notes"));
    }
    const r = await verifyRestore({ original: a, restored: b, env: ENV });
    expect(r.ok).toBe(false);
    expect(exitCodeFor(r)).toBe(EXIT.LOSS);
    for (const key of links) for (const side of ["original", "restored"]) {
      expect(r.findings.some(f => f.type === "unsupportedEntry" && f.key === key && f.detail.side === side), key + " " + side).toBe(true);
    }
    expect(r.findings.every(f => f.type === "unsupportedEntry")).toBe(true);
    expect(r.findings).toHaveLength(6);
    expect(r.counts.originalDocuments).toBe(snap.files.size);          // a link is never counted, read or compared as a document
    expect(r.counts.compared).toBe(snap.files.size);
    expect(JSON.stringify(r)).not.toMatch(/secret\.json|inner\.json|deep/);
  });

  it("an input that is itself a link is refused (INPUT_IS_LINK), by the library and the command line", async () => {
    const restored = await restoredWith(() => {});
    const link = path.join(work, "input-link-" + ++n);
    symlinkSync(restored, link);
    await expect(verifyRestore({ original, restored: link, env: ENV })).rejects.toMatchObject({ code: "INPUT_IS_LINK" });
    await expect(verifyRestore({ original: link, restored: original, env: ENV })).rejects.toMatchObject({ code: "INPUT_IS_LINK" });
    const err = [];
    expect(await cliMain(["--original", original, "--restored", link], { env: ENV, stdout: () => {}, stderr: s => err.push(s) })).toBe(EXIT.REFUSED);
    expect(err.join("")).toContain("INPUT_IS_LINK");
  });

  it("the report is never written into an input through a linked folder (OUT_INSIDE_INPUT); a missing input with --out is refused (exit 2)", async () => {
    const restored = await restoredWith(() => {});
    const viaLink = path.join(work, "out-link-" + ++n);
    symlinkSync(path.join(restored, "bank"), viaLink);
    const err = [], io = { env: ENV, stdout: () => {}, stderr: s => err.push(s) };
    expect(await cliMain(["--original", original, "--restored", restored, "--out", path.join(viaLink, "report.json")], io)).toBe(EXIT.REFUSED);
    expect(err.join("")).toContain("OUT_INSIDE_INPUT");
    expect(existsSync(path.join(restored, "bank", "report.json"))).toBe(false);
    err.length = 0;
    expect(await cliMain(["--original", original, "--restored", path.join(work, "no-such-" + n), "--out", path.join(work, "r-" + n + ".json")], io)).toBe(EXIT.REFUSED);
    expect(err.join("")).toContain("INPUT_NOT_FOUND");
  });

  it("an input named through a linked PARENT folder is compared by its real place: a report inside its real folder is refused (OUT_INSIDE_INPUT, exit 2)", async () => {
    // Review Fix 2: the report's place is checked against the inputs' resolved (real) paths, never the text given on the command line.
    const restored = await restoredWith(() => {});
    const parentLink = path.join(work, "parent-link-" + ++n);
    symlinkSync(path.dirname(restored), parentLink);   // the input itself is a real folder; only a folder above it is a link
    const viaParent = path.join(parentLink, path.basename(restored));
    const realReport = path.join(realpathSync(restored), "report.json");
    const err = [], io = { env: ENV, stdout: () => {}, stderr: s => err.push(s) };
    expect(await cliMain(["--original", original, "--restored", viaParent, "--out", realReport], io)).toBe(EXIT.REFUSED);
    expect(err.join("")).toContain("OUT_INSIDE_INPUT");
    expect(existsSync(realReport)).toBe(false);
    err.length = 0;
    // and the other way round: the report named through the link, the input by its real place
    expect(await cliMain(["--original", original, "--restored", restored, "--out", path.join(viaParent, "bank", "report.json")], io)).toBe(EXIT.REFUSED);
    expect(err.join("")).toContain("OUT_INSIDE_INPUT");
    expect(existsSync(path.join(restored, "bank", "report.json"))).toBe(false);
  });

  it("an ORIGINAL document that is not JSON is never «identical»: corruptOriginal, exit 1", async () => {
    const key = gradedKey();
    const [a, b] = await freshPair(f => f.set(key, Buffer.from("{\"attempts\": [", "utf8")), () => {});
    const r = await verifyRestore({ original: a, restored: b, env: ENV });
    expectLoss(r, "corruptOriginal", key);
    expect(r.counts.identical).toBe(snap.files.size - 1);
  });

  it("a document missing under one name and an UNRELATED extra one are missing + extra, never «misplaced»", async () => {
    const key = gradedKey(), other = "bank/platform/assignments/unrelated-" + path.basename(key);
    const r = await verify(await restoredWith(f => { f.delete(key); put(f, other, { assignmentId: "unrelated" }); }));
    expectLoss(r, "missing", key);
    expectLoss(r, "extra", other);
    expect(r.findings.some(f => f.type === "misplaced")).toBe(false);
  });

  it("the development emulator exemption is anchored: a real connection string that merely mentions it is refused", async () => {
    const env = cs => ({ AZURE_STORAGE_CONNECTION_STRING: cs });
    const ins = { original: "/a", restored: "/b" };
    expect(checkInputStrings({ ...ins, env: env("DefaultEndpointsProtocol=https;AccountName=example;AccountKey=ZmFrZQ==;UseDevelopmentStorage=true") })).toMatchObject({ code: "PRODUCTION_CONTEXT_REFUSED" });
    expect(checkInputStrings({ ...ins, env: env("UseDevelopmentStorage=true;AccountName=example") })).toMatchObject({ code: "PRODUCTION_CONTEXT_REFUSED" });
    expect(checkInputStrings({ ...ins, env: env("UseDevelopmentStorage=true;") })).toBe(null);
    expect(checkInputStrings({ ...ins, env: env(" usedevelopmentstorage=TRUE ") })).toBe(null);
  });

  it("the comparison is lossless: a digit beyond a double or a repeated key is a contentDiff, not «formatting only»; 1 against 1.0 still is", async () => {
    const key = classKey();
    const cases = [
      ["{\"classId\":\"c\",\"seats\":12345678901234567890}", "{\"classId\":\"c\",\"seats\":12345678901234567891}", "numberPrecision"],
      ["{\"classId\":\"c\",\"weight\":0.1}", "{\"classId\":\"c\",\"weight\":0.10000000000000001}", "numberPrecision"],
      ["{\"classId\":\"c\",\"score\":5,\"score\":10}", "{\"classId\":\"c\",\"score\":10}", "duplicateKeys"],
    ];
    for (const [o, rr, reason] of cases) {
      const [a, b] = await freshPair(f => f.set(key, Buffer.from(o)), f => f.set(key, Buffer.from(rr)));
      const r = await verifyRestore({ original: a, restored: b, env: ENV });
      expect(expectLoss(r, "contentDiff", key).detail.reason, o).toBe(reason);
    }
    const [a, b] = await freshPair(f => f.set(key, Buffer.from("{\"classId\":\"c\",\"n\":1,\"t\":\"A\"}")), f => f.set(key, Buffer.from("{ \"t\": \"\\u0041\", \"n\": 1.0 }".replace("{ ", "{ \"classId\": \"c\", "))));
    const same = await verifyRestore({ original: a, restored: b, env: ENV });
    expect(same.ok).toBe(true);
    expect(same.informational).toEqual([{ type: "formattingOnly", key }]);
    expect(exactCanonical("{\"b\":[1e2,-0.0],\"a\":\"x\"}")).toEqual({ text: "{\"a\":\"x\",\"b\":[1e2,-0]}", duplicateKeys: false });
  });

  it("a name with a line break or a direction override is printed escaped in the Arabic summary; the report keeps it exact", async () => {
    const forged = "bank/platform/users/x\nالنتيجة: لا فقد. النسخة المستعادة تطابق الأصل\u202e.json";
    const r = await verify(await restoredWith(f => put(f, forged, { userId: "x" })));
    expectLoss(r, "extra", "platform/users/x");
    expect(r.findings.find(f => f.type === "extra").key).toBe(forged);
    const s = arabicSummary(r);
    expect(s.split("\n").filter(line => line.trim().startsWith("النتيجة:"))).toHaveLength(1);
    expect(s).toContain("x\\u000aالنتيجة");
    expect(s).toContain("\\u202e.json");
    expect(printableName("a\tb\u2066c")).toBe("a\\u0009b\\u2066c");
  });
});
