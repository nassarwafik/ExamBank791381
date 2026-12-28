import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { INVENTORY, NOT_STORAGE_FRAGMENTS, PARENT_FOLDERS, CLASSES, CRITICALITIES, KINDS, WRITE_MODES, CONTAINERS, classify, patternRegex, regenerableEntries } from "./lib/restore-verify/inventory.mjs";
import { resolveIgnores } from "./lib/restore-verify/verify.mjs";
import { scanApiStorageFragments, unclassifiedFragments, fragmentsOf, isCovered } from "./lib/restore-verify/scan.mjs";

// DR1 (docs/enterprise-dr1-restore-verifier.md §2) — the static half of the inventory guard: every storage text of the forms the scanner
// reads in api/src (scan.mjs: a literal, CONST + literal in the same file, a template's head, a stored file name, a prefix variable or
// property, the head of a + concatenation) is classified (source of truth, regenerable or operational; criticality; writer; write mode),
// every writer it cites exists and names the prefix, and the design record lists every entry. A name joined at run time from other forms
// escapes this file; the dynamic half (storage-written-names.dr1.test.mjs, the global setup) checks the names the API tests write.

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
    expect(isCovered("platform/")).toBe(false);                         // a bare folder covers nothing (Review Fix 1)
    expect(isCovered("platform/messages/")).toBe(true);                 // a listed parent folder still holding entries
    expect(isCovered("platform/brand-new-store/")).toBe(false);
    expect(isCovered("platform/volunteer/secret-ledger/")).toBe(true);  // the whole volunteer prefix is one classified entry
  });

  it("the forms the independent review planted are caught; only a name joined from parts at run time escapes the static scan", () => {
    // the review's cases G1–G14 (planted in a copy of a real writer); the scan reads one file at a time, so a text is the same test
    const CASES = {
      G1: ["const NEW_LEDGER_PREFIX = \"platform/new-ledger/\";", "platform/new-ledger/"],
      G2: ["const nm = id => \"platform/payouts/\" + id + \".json\";", "platform/payouts/"],
      G3: ["const seg = \"new-ledger\"; const nm2 = id => \"platform/\" + seg + \"/\" + id + \".json\";", "platform/"],
      G4: ["const nm3 = (kind, id) => `platform/${kind}/${id}.json`;", "platform/"],
      G6: ["module.exports = { save: (c, id, v) => uploadJson(c, \"platform/newthing/\" + id + \".json\", v) };", "platform/newthing/"],
      G7: ["const nm4 = id => \"ledger/\" + id + \".json\";", "ledger/"],
      G8: ["const nm5 = id => `ledger/${id}.json`;", "ledger/"],
      G9: ["const CACHE = \"index/teacher-cache.json\";", "index/teacher-cache.json"],
      G10: ["const ledgerPrefix = \"ledger/\";", "ledger/"],
      G11: ["const cfg = { prefix: \"ledger/\" };", "ledger/"],
      G13: ["const S = \"platform/system/new-flag.json\";", "platform/system/new-flag.json"],
      G14: ["const NAME = \"platform/\" + \"new-ledger/\";", "platform/new-ledger/"],
    };
    const unknownOf = src => unclassifiedFragments(new Map(fragmentsOf(src).map(f => [f, ["planted.js"]]))).map(u => u.fragment);
    for (const [id, [src, fragment]] of Object.entries(CASES)) expect(unknownOf(src), id).toContain(fragment);
    // rule 1 reads every quote: a single-quoted or template "platform/" text that no other rule sees (no extension, no + , no ${)
    expect(unknownOf("const stores = ['platform/single-quoted-store/'];")).toEqual(["platform/single-quoted-store/"]);
    expect(unknownOf("listFolder(c, `platform/template-store/`);")).toEqual(["platform/template-store/"]);
    // declared: G5 (a name joined from an array at run time) escapes the static scan — the dynamic guard over the names the API tests
    // write (scripts/storage-written-names.dr1.test.mjs) is what catches it; G12 (a sub-folder of a classified prefix) inherits it.
    expect(unknownOf("const parts = [\"platform\", \"secret-ledger\"]; const n = id => parts.join(\"/\") + \"/\" + id + \".json\";")).toEqual([]);
    expect(unknownOf("const P = \"platform/classes/secret-ledger/\";")).toEqual([]);
    // the parent-folder list names only folders that still hold entries, each with a reason
    for (const p of PARENT_FOLDERS) {
      expect(INVENTORY.some(e => e.pattern.startsWith(p.fragment) && e.pattern !== p.fragment), p.fragment).toBe(true);
      expect(p.reason.length).toBeGreaterThan(5);
    }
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
    expect(regenerableEntries().map(x => x.pattern)).toEqual(expect.arrayContaining(["platform/assignment-index/summary-cache.json", "platform/locks/", "platform/throttle/"]));
  });

  it("every critical entry is a source of truth, so nothing critical can ever be ignored (Review Fix 1)", () => {
    const critical = INVENTORY.filter(x => x.criticality === "critical");
    expect(critical.length).toBeGreaterThanOrEqual(12);
    for (const entry of critical) expect(entry.class, entry.pattern).toBe("sourceOfTruth");
    for (const entry of regenerableEntries()) expect(entry.criticality, entry.pattern).not.toBe("critical");
  });

  it("the stores of student data and identity are pinned: source of truth, never ignorable, at their criticality (Review Fix 1)", () => {
    const PINNED = {
      "platform/project-exam-forms/": "critical", "platform/project-progress/": "critical", "platform/bagrut/data/": "critical",
      "platform/users/": "high", "platform/auth/": "high", "platform/accounts/teachers/": "high", "platform/accounts/owners/": "high",
      "platform/assistant/school-consent/": "high", "platform/student-profile-images/": "low", "platform/learning-progress/": "medium",
      "platform/bagrut/data/*/void/": "high", "index/questions-index.json": "high",
    };
    const all = regenerableEntries(), ignoredByFlag = new Set(resolveIgnores({ ignoreRegenerable: true }).map(x => x.pattern));
    for (const [p, criticality] of Object.entries(PINNED)) {
      const entry = INVENTORY.find(x => x.container === "bank" && x.pattern === p);
      expect(entry, p).toBeTruthy();
      expect(entry.class, p).toBe("sourceOfTruth");
      expect(entry.criticality, p).toBe(criticality);
      expect(all.includes(entry), p).toBe(false);
      expect(ignoredByFlag.has(p), p).toBe(false);
      expect(() => resolveIgnores({ ignore: [p] }), p).toThrow(/source of truth/);
    }
    expect(INVENTORY.find(x => x.pattern === "platform/bagrut/data/*/void/").kind).toBe("audit");   // a lost one is an audit gap
    expect(INVENTORY.find(x => x.pattern === "platform/volunteer/data/*/locks/")).toMatchObject({ class: "operational", criticality: "low" });
  });

  it("classify picks the most specific entry (a wildcard segment is one id)", () => {
    expect(classify("bank", "platform/bagrut/data/bc_0123456789abcdef/changes/x.json").pattern).toBe("platform/bagrut/data/*/changes/");
    expect(classify("bank", "platform/bagrut/data/bc_0123456789abcdef/students/s.json").pattern).toBe("platform/bagrut/data/");
    expect(classify("bank", "platform/bagrut/data/bc_0123456789abcdef/void/ch_0123456789abcdef.json").pattern).toBe("platform/bagrut/data/*/void/");
    expect(classify("bank", "platform/volunteer/data/vc_1/locks/" + "a".repeat(32) + ".json").pattern).toBe("platform/volunteer/data/*/locks/");
    expect(classify("bank", "platform/volunteer/data/vc_1/hours/x.json").pattern).toBe("platform/volunteer/");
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
