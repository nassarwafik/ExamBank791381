import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { INVENTORY, NOT_STORAGE_FRAGMENTS, CLASSES, CRITICALITIES, KINDS, WRITE_MODES, CONTAINERS, classify, patternRegex, regenerableEntries } from "./lib/restore-verify/inventory.mjs";
import { scanApiStorageFragments, unclassifiedFragments, fragmentsOf, isCovered } from "./lib/restore-verify/scan.mjs";

// DR1 (docs/enterprise-dr1-restore-verifier.md §2) — the protection inventory stays COMPLETE: every storage prefix the API names is
// classified (source of truth, regenerable or operational; criticality; writer; write mode), every writer it cites exists and names the
// prefix, and the design record lists every entry. A new prefix in api/src without an entry fails here.

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const found = scanApiStorageFragments(REPO);

describe("DR1 — the storage inventory covers every prefix the API writes", () => {
  it("the scan sees the real storage code (sanity: the core prefixes are found)", () => {
    expect(found.size).toBeGreaterThan(100);
    for (const f of ["platform/submissions/", "platform/assignments/", "platform/gradebooks/", "platform/audit/", "platform/owner-audit/", "platform/coding-grading-jobs/", "sources/", "exams/", "exam-governance/"]) {
      expect([...found.keys()]).toContain(f);
    }
  });

  it("every storage fragment in api/src is classified by an inventory entry (or listed as not storage, with a reason)", () => {
    expect(unclassifiedFragments(found)).toEqual([]);
  });

  it("the scanner reports what is new: a constant, a resolved concatenation, a template name, a new top-level folder", () => {
    const src = [
      "const NEW_PREFIX = \"platform/brand-new-store/\";",
      "const VOL_PREFIX = \"platform/volunteer/\"; const X_PREFIX = VOL_PREFIX + \"secret-ledger/\";",
      "const name = id => `lostroot/${id}.json`;",
      "const POINTER = \"platform/classes/\"; const k = POINTER + \"extra/\";",
    ].join("\n");
    const frags = fragmentsOf(src);
    expect(frags).toContain("platform/brand-new-store/");
    expect(frags).toContain("platform/volunteer/secret-ledger/");
    expect(frags).toContain("lostroot/");
    const unknown = unclassifiedFragments(new Map(frags.map(f => [f, ["synthetic.js"]]))).map(u => u.fragment);
    expect(unknown).toEqual(expect.arrayContaining(["platform/brand-new-store/", "lostroot/"]));
    expect(unknown).not.toContain("platform/classes/extra/");          // under a classified entry
    expect(isCovered("platform/")).toBe(true);                          // a folder holding classified entries
    expect(isCovered("platform/brand-new-store/")).toBe(false);
    expect(isCovered("platform/volunteer/secret-ledger/")).toBe(true);  // the whole volunteer prefix is one classified entry
  });

  it("every entry is well formed: known enums, unique, writers exist and name the prefix, regenerable entries say how", () => {
    const seen = new Set();
    for (const entry of INVENTORY) {
      const id = entry.container + "/" + entry.pattern;
      expect(seen.has(id), id).toBe(false);
      seen.add(id);
      expect(CONTAINERS).toContain(entry.container);
      expect(CLASSES).toContain(entry.class);
      expect(CRITICALITIES).toContain(entry.criticality);
      expect(KINDS).toContain(entry.kind);
      expect(WRITE_MODES).toContain(entry.writeMode);
      expect(typeof entry.etag).toBe("boolean");
      expect(entry.holds.length, id).toBeGreaterThan(5);
      expect(entry.writers.length, id).toBeGreaterThan(0);
      for (const w of entry.writers) expect(existsSync(path.join(REPO, w)), id + " → " + w).toBe(true);
      const evidence = entry.evidence || entry.pattern.split("*")[0];
      expect(entry.writers.some(w => readFileSync(path.join(REPO, w), "utf8").includes(evidence)), id + " evidence " + evidence).toBe(true);
      if (entry.class === "regenerable") expect(typeof entry.regenerate, id).toBe("string");
      if (entry.class === "sourceOfTruth") expect(entry.regenerate, id).toBeUndefined();
    }
    for (const n of NOT_STORAGE_FRAGMENTS) expect(n.reason.length).toBeGreaterThan(5);
  });

  it("no stale entry: every bank entry is named somewhere in the API source", () => {
    const frags = [...found.keys()];
    for (const entry of INVENTORY.filter(x => x.container === "bank")) {
      const re = patternRegex(entry.pattern);
      const named = frags.some(f => re.test(f) || (f.endsWith("/") && entry.pattern.startsWith(f)) || f.startsWith(entry.pattern.split("*")[0]));
      expect(named, entry.pattern).toBe(true);
    }
  });

  it("the «no answer or mark lost» core is classified critical source of truth, and audit is never ignorable", () => {
    for (const p of ["platform/submissions/", "platform/assignments/", "platform/gradebooks/", "platform/coding-grading-jobs/", "platform/audit/", "platform/audit-index/", "platform/owner-audit/", "platform/bagrut/data/*/changes/", "platform/school-isolation/observations/"]) {
      const entry = INVENTORY.find(x => x.pattern === p);
      expect(entry, p).toBeTruthy();
      expect(entry.class).toBe("sourceOfTruth");
      expect(entry.criticality).toBe("critical");
    }
    for (const p of ["platform/audit/", "platform/audit-index/", "platform/owner-audit/", "platform/bagrut/data/*/changes/", "platform/school-isolation/observations/"]) expect(INVENTORY.find(x => x.pattern === p).kind).toBe("audit");
    expect(regenerableEntries().every(x => x.class !== "sourceOfTruth")).toBe(true);
    expect(regenerableEntries().map(x => x.pattern)).toEqual(expect.arrayContaining(["index/questions-index.json", "platform/assignment-index/summary-cache.json", "platform/locks/", "platform/throttle/"]));
  });

  it("classify picks the most specific entry (a wildcard segment is one id)", () => {
    expect(classify("bank", "platform/bagrut/data/bc_0123456789abcdef/changes/x.json").pattern).toBe("platform/bagrut/data/*/changes/");
    expect(classify("bank", "platform/bagrut/data/bc_0123456789abcdef/students/s.json").pattern).toBe("platform/bagrut/data/");
    expect(classify("bank", "platform/auth/qr-login/p1.json").pattern).toBe("platform/auth/qr-login");
    expect(classify("bank", "platform/auth/" + "a".repeat(64) + ".json").pattern).toBe("platform/auth/");
    expect(classify("bank", "platform/games/live-challenge-sessions/x.json").pattern).toBe("platform/games/live-challenge-sessions/");
    expect(classify("bank", "platform/games/live-challenge/t/c.json").pattern).toBe("platform/games/live-challenge/");
    expect(classify("assets", "anything.png").pattern).toBe("");
    expect(classify("bank", "platform/unknown/x.json")).toBe(null);
    expect(classify("raw", "platform/submissions/a/b.json")).toBe(null);
  });

  it("the design record lists every inventory entry and the drill procedure exists", () => {
    const doc = readFileSync(path.join(REPO, "docs/enterprise-dr1-restore-verifier.md"), "utf8");
    for (const entry of INVENTORY) expect(doc, entry.pattern).toContain("`" + entry.container + "/" + entry.pattern + "`");
    const drill = readFileSync(path.join(REPO, "docs/operations-restore-drill.md"), "utf8");
    expect(drill).toContain("لم يُنفَّذ بعد");
    expect(drill).toContain("scripts/restore-verify.mjs");
  });
});
