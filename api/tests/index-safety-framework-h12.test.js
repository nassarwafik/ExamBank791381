// Phase H1-2 (docs/enterprise-h1-2-index-safety-framework.md; groundwork for PF-06, owner decision ق8) — the index-safety framework:
// the equivalence comparator (api/src/lib/index-safety/membership-index-comparator.js), the seeded synthetic world, the fault and race
// scenario runner, and the reference index the framework is proven on (api/tests/helpers/index-safety/). Nothing here touches a route.
//
//   A. the comparator's verdict rules on small hand-built inputs (false negative = critical, false positive = counted, unreadable /
//      malformed / duplicated / non-canonical = violation, truth issues fail closed) and its deterministic JSON;
//   B. PLANTED DEFECTS: each known index defect, planted in a correct index of a 500-user world, is flagged with its kind;
//   C. SCENARIOS on 500 and 1000 synthetic users: fault-free histories (sequential and interleaved), injected storage faults (failed
//      write and read, lost response, ETag conflict, partial batch, a corrupted entry) and forced races (lost update, move back, delete
//      and re-add, transfer back) — the comparator runs after EVERY storage step and «no false negative» must hold at each one;
// The mutation campaign's own validity (its anchors) is checked by scripts/index-safety-mutation-campaign.h12.test.mjs, OUTSIDE the
// campaign's suite: an anchor check inside it would fail for every planted mutant and «kill» each one without the comparator.
// Synthetic data only.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/lib/index-safety/membership-index-comparator.js");
const W = require("./helpers/index-safety/world.js");
const R = require("./helpers/index-safety/reference-index.js");
const { runScenario, createChecker, plainContainer } = require("./helpers/index-safety/scenario-runner.js");

const adapter = R.referenceIndex;

// ---------------------------------------------------------------------------------------------------------------------------- helpers
const su = (userId, classId, extra = {}) => ({ name: W.userBlob(userId), id: userId, doc: { schemaVersion: 3, role: "student", userId, classId, active: true, archived: false, ...extra } });
const sc = (classId, ownerId) => ({ name: W.classBlob(classId), id: classId, doc: { schemaVersion: 1, classId, ...(ownerId ? { ownerId } : {}) } });
const ce = (classId, memberIds, over = {}) => ({ key: classId, name: "classes/" + classId + ".json", state: "ok", doc: { schemaVersion: 1, kind: "class-members", classId, memberIds, ...over } });
const te = (teacherId, classIds, over = {}) => ({ key: teacherId, name: "teachers/" + teacherId + ".json", state: "ok", doc: { schemaVersion: 1, kind: "teacher-classes", teacherId, classIds, ...over } });
const kindsOf = report => [...new Set(C.INDEX_NAMES.flatMap(n => report.indexes[n].violations.map(v => v.kind)))].sort();
const fnOf = (report, index = "classMembers") => report.indexes[index].falseNegatives;
const fpOf = (report, index = "classMembers") => report.indexes[index].falsePositives;

// A small school: two teachers, one unowned class; u1 home c1, u2 home c1 shared into c2, u3 archived home c2 (not a member), u4
// login-disabled in c2 (still a member).
const smallScan = () => ({
  users: [su("u1", "c1"), su("u2", "c1", { sharedClasses: [{ classId: "c2" }] }), su("u3", "c2", { archived: true }), su("u4", "c2", { active: false }),
    { name: W.userBlob("t1doc"), id: "t1doc", doc: { role: "teacher", userId: "t1doc", classId: "c1" } }],
  classes: [sc("c1", "t_0000000000000001"), sc("c2", "teacher.b@school.test"), sc("c3", null)]
});
const smallIndex = () => ({
  classMembers: [ce("c1", ["u1", "u2"]), ce("c2", ["u2", "u4"])],
  teacherClasses: [te("t_0000000000000001", ["c1"]), te("teacher.b@school.test", ["c2"]), te(C.UNOWNED_KEY, ["c3"])]
});
const compareSmall = (mutateIndex = () => {}, mutateScan = () => {}) => {
  const scan = smallScan(), index = smallIndex();
  mutateScan(scan); mutateIndex(index);
  return C.compareMembership(scan, index);
};

async function freshWorld(users = 500, seed = 21) {
  const world = W.buildWorld({ seed, users });
  const memory = W.seedContainer(world);
  await adapter.rebuild(plainContainer(memory));
  return { world, memory };
}
const snapshot = memory => createChecker(memory, adapter)();
const studentsOf = memory => memory.names(W.USER_PREFIX).map(n => memory.getJson(n)).filter(d => d && d.role === "student").sort((a, b) => (a.userId < b.userId ? -1 : 1));
/** A deterministic home-only member (not archived, no shared class) of a class with at least `minMembers` members. */
function pickMember(memory, { minMembers = 2, exclude = [] } = {}) {
  const all = studentsOf(memory);
  const count = c => all.filter(u => !u.archived && u.classId === c).length;
  return all.find(u => !u.archived && !(u.sharedClasses || []).length && count(u.classId) >= minMembers && !exclude.includes(u.userId));
}
const otherClass = (world, classId) => world.classes.map(c => c.classId).filter(c => c !== classId && !c.startsWith("LEGACY")).sort()[0];
const compact = r => (r ? { at: r.at, counts: r.report.counts, kinds: kindsOf(r.report), fn: fnOf(r.report).slice(0, 2), fnTeachers: fnOf(r.report, "teacherClasses").slice(0, 2), truth: r.report.truthIssues.slice(0, 2) } : null);
/** «No false negative» held after every step: no violation report at all, and the final report is safe. */
function expectSafeThroughout(result) {
  expect(compact(result.firstViolation), result.scenario).toBeNull();
  expect(result.summary.maxFalseNegatives).toBe(0);
  expect(result.final.ok).toBe(true);
}
async function repairAndExpectExact(memory) {
  await adapter.rebuild(plainContainer(memory));
  const report = snapshot(memory);
  expect(report.verdict).toBe("EQUIVALENT");
  return report;
}

// ===================================================================================================================== A. comparator
describe("H1-2 A — the comparator's verdict rules", () => {
  it("an index equal to the full scan is EQUIVALENT (ok and exact); the archived student is not a member, the disabled one is", () => {
    const report = compareSmall();
    expect(report).toMatchObject({ schemaVersion: 1, verdict: "EQUIVALENT", ok: true, exact: true });
    expect(report.counts).toEqual({ falseNegatives: 0, falsePositives: 0, violations: 0, unverified: 0, truthIssues: 0 });
    const truth = C.computeMembershipTruth(smallScan());
    expect([...truth.classMembers.get("c2")].sort()).toEqual(["u2", "u4"]);       // shared-in u2 and disabled u4; archived u3 is not
    expect([...truth.teacherClasses.get(C.UNOWNED_KEY)]).toEqual(["c3"]);
    expect(truth.issues).toEqual([]);
  });

  it("a member missing from an entry is a CRITICAL false negative: VIOLATION", () => {
    const report = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1"]); });
    expect(report).toMatchObject({ verdict: "VIOLATION", ok: false, exact: false });
    expect(fnOf(report)).toEqual([{ key: "c1", entry: "present", ids: ["u2"] }]);
    expect(report.counts.falseNegatives).toBe(1);
  });

  it("a non-empty class with no entry: every member is a false negative; an EMPTY class with no entry omits nothing", () => {
    const report = compareSmall(ix => { ix.classMembers = ix.classMembers.filter(e => e.key !== "c2"); });
    expect(fnOf(report)).toEqual([{ key: "c2", entry: "missing", ids: ["u2", "u4"] }]);
    const clean = compareSmall();
    expect(clean.indexes.classMembers.counts.emptyNotIndexed).toBe(1);                  // c3 has no member and no entry
    expect(clean.ok).toBe(true);
  });

  it("an extra id is a false positive: allowed (ok) but counted, and the index is not exact", () => {
    const report = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1", "u2", "u3"]); });
    expect(report).toMatchObject({ verdict: "SAFE_WITH_EXTRAS", ok: true, exact: false });
    expect(fpOf(report)).toEqual([{ key: "c1", entry: "present", ids: ["u3"] }]);
  });

  it("an orphan entry (a key the scan does not know) is counted: its ids are false positives", () => {
    const report = compareSmall(ix => { ix.classMembers.push(ce("c9", ["u1"])); });
    expect(report).toMatchObject({ ok: true, exact: false });
    expect(fpOf(report)).toEqual([{ key: "c9", entry: "orphan", ids: ["u1"] }]);
    expect(report.indexes.classMembers.counts.orphanEntries).toBe(1);
  });

  it("an UNREADABLE entry is a violation and is never read as empty — even for a class with no member", () => {
    const report = compareSmall(ix => { ix.classMembers[1] = { key: "c2", name: "classes/c2.json", state: "unreadable", reason: "unparseable JSON" }; });
    expect(report.ok).toBe(false);
    expect(kindsOf(report)).toEqual(["unreadable"]);
    expect(report.counts.unverified).toBe(2);                                           // its members are unverified, not satisfied
    expect(fnOf(report)).toEqual([]);
    const empty = compareSmall(ix => { ix.classMembers.push({ key: "c3", name: "classes/c3.json", state: "unreadable", reason: "read failed" }); });
    expect(empty.ok).toBe(false);
    expect(kindsOf(empty)).toEqual(["unreadable"]);
  });

  it("a malformed entry fails closed: an unsupported version, another kind, ids that are not a list or not strings", () => {
    const cases = [
      ix => { ix.classMembers[0] = ce("c1", ["u1", "u2"], { schemaVersion: 2 }); },
      ix => { ix.classMembers[0] = ce("c1", ["u1", "u2"], { kind: "teacher-classes" }); },
      ix => { ix.classMembers[0] = ce("c1", "u1,u2"); },
      ix => { ix.classMembers[0] = ce("c1", { u1: true, u2: true }); },
      ix => { ix.classMembers[0] = ce("c1", ["u1", 2]); },
      ix => { ix.classMembers[0] = { key: "c1", name: "classes/c1.json", state: "ok", doc: ["u1", "u2"] }; }
    ];
    for (const plant of cases) {
      const report = compareSmall(plant);
      expect(report.ok).toBe(false);
      expect(kindsOf(report).some(k => k === "malformed" || k === "unreadable")).toBe(true);
      expect(report.counts.unverified).toBe(2);
    }
  });

  it("a DUPLICATED key (two entries, or an entry whose document names another key) is a violation, never «last one wins»", () => {
    const twice = compareSmall(ix => { ix.classMembers.push({ ...ce("c1", ["u1", "u2"]), name: "classes/c1-copy.json" }); });
    expect(twice.ok).toBe(false);
    expect(kindsOf(twice)).toEqual(["duplicateKey"]);
    const named = compareSmall(ix => { ix.classMembers.push({ key: "c9", name: "classes/c9.json", state: "ok", doc: { schemaVersion: 1, kind: "class-members", classId: "c1", memberIds: [] } }); });
    expect(named.ok).toBe(false);
    expect(kindsOf(named)).toEqual(["duplicateKey", "keyMismatch"]);
  });

  it("an entry whose document disagrees with where it is stored is a key mismatch", () => {
    const report = compareSmall(ix => { ix.classMembers[1] = { ...ix.classMembers[1], doc: { ...ix.classMembers[1].doc, classId: "c2x" } }; });
    expect(report.ok).toBe(false);
    expect(kindsOf(report)).toContain("keyMismatch");
  });

  it("a key that differs only by case or whitespace never matches: violation plus false negatives", () => {
    const spaced = compareSmall(ix => { ix.classMembers[0] = { ...ce(" c1", ["u1", "u2"]) }; });
    expect(spaced.ok).toBe(false);
    expect(kindsOf(spaced)).toEqual(expect.arrayContaining(["nonCanonicalKey", "keyMismatch"]));
    expect(fnOf(spaced)).toEqual([{ key: "c1", entry: "missing", ids: ["u1", "u2"] }]);
    const cased = compareSmall(ix => { ix.classMembers[0] = ce("C1", ["u1", "u2"]); });
    expect(cased.ok).toBe(false);
    expect(kindsOf(cased)).toEqual(["keyMismatch"]);
    expect(fnOf(cased)).toEqual([{ key: "c1", entry: "missing", ids: ["u1", "u2"] }]);
    // a near miss of a class with NO member omits nobody, and is still flagged
    const emptyNear = compareSmall(ix => { ix.classMembers.push(ce("C3", [])); });
    expect(emptyNear.ok).toBe(false);
    expect(kindsOf(emptyNear)).toEqual(["keyMismatch"]);
  });

  it("an id that is not canonical (whitespace, case of another id) or repeated is a violation, and does not satisfy the member", () => {
    const spaced = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1", " u2"]); });
    expect(kindsOf(spaced)).toEqual(["nonCanonicalId"]);
    expect(fnOf(spaced)).toEqual([{ key: "c1", entry: "present", ids: ["u2"] }]);
    const cased = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1", "U2"]); });
    expect(fnOf(cased)).toEqual([{ key: "c1", entry: "present", ids: ["u2"] }]);
    expect(fpOf(cased)).toEqual([{ key: "c1", entry: "present", ids: ["U2"] }]);
    const twice = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1", "u2", "u2"]); });
    expect(twice.ok).toBe(false);
    expect(kindsOf(twice)).toEqual(["duplicateId"]);
  });

  it("an id that only LOOKS canonical (fullwidth, zero-width, bidi mark, NBSP, Arabic digit) is a violation and never satisfies the member", () => {
    expect("ｕ２".normalize("NFKC")).toBe("u2");                                         // the fullwidth form folds onto the member under NFKC
    for (const look of ["ｕ２", "u2\u200b", "\u200bu2", "u2\u200f", "\u200eu2", "u\u202b2", "u2\u2066", "u2\ufeff", "u2\u00a0", "u\u0662"]) {
      const report = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1", look]); });
      expect(report.verdict, JSON.stringify(look)).toBe("VIOLATION");
      expect(kindsOf(report), JSON.stringify(look)).toEqual(["nonCanonicalId"]);
      expect(fnOf(report), JSON.stringify(look)).toEqual([{ key: "c1", entry: "present", ids: ["u2"] }]);
    }
  });

  it("a key that only LOOKS canonical (fullwidth, zero-width, bidi mark, NBSP) never matches: violation plus false negatives", () => {
    expect("ｃ１".normalize("NFKC")).toBe("c1");
    for (const look of ["ｃ１", "c1\u200b", "\u200fc1", "c1\u202c", "c1\u00a0", "c\u0661"]) {
      for (const named of [look, "c1"]) {                                                // the document names the same key, or the canonical one
        const report = compareSmall(ix => { ix.classMembers[0] = { ...ce(look, ["u1", "u2"]), doc: { ...ce(look, ["u1", "u2"]).doc, classId: named } }; });
        expect(report.verdict, JSON.stringify([look, named])).toBe("VIOLATION");
        expect(kindsOf(report), JSON.stringify([look, named])).toContain("nonCanonicalKey");
        expect(fnOf(report), JSON.stringify([look, named])).toEqual([{ key: "c1", entry: "missing", ids: ["u1", "u2"] }]);
      }
    }
    const teacher = compareSmall(ix => { ix.teacherClasses[1] = te("teacher.b@school.test\u200b", ["c2"]); });
    expect(kindsOf(teacher)).toContain("nonCanonicalKey");
    expect(fnOf(teacher, "teacherClasses")).toEqual([{ key: "teacher.b@school.test", entry: "missing", ids: ["c2"] }]);
  });

  it("a ONE-member class with no entry is a false negative (and a one-class teacher with no entry)", () => {
    const report = compareSmall(ix => { ix.teacherClasses[2] = te(C.UNOWNED_KEY, ["c3", "c5"]); }, scan => { scan.users.push(su("u5", "c5")); scan.classes.push(sc("c5", null)); });
    expect(report.verdict).toBe("VIOLATION");
    expect(fnOf(report)).toEqual([{ key: "c5", entry: "missing", ids: ["u5"] }]);
    expect(report.counts.falseNegatives).toBe(1);
    expect(report.counts.violations).toBe(0);
    const teacher = compareSmall(ix => { ix.teacherClasses = ix.teacherClasses.filter(e => e.key !== "teacher.b@school.test"); });
    expect(fnOf(teacher, "teacherClasses")).toEqual([{ key: "teacher.b@school.test", entry: "missing", ids: ["c2"] }]);
  });

  it("a LONE non-canonical id (every member present, nothing missing) still fails the verdict as a counted violation", () => {
    const report = compareSmall(ix => { ix.classMembers[0] = ce("c1", ["u1", "u2", "u9 "]); });
    expect(report).toMatchObject({ verdict: "VIOLATION", ok: false, exact: false });
    expect(fnOf(report)).toEqual([]);
    expect(fpOf(report)).toEqual([]);
    expect(report.counts.violations).toBe(1);
    expect(report.indexes.classMembers.violations).toEqual([{ kind: "nonCanonicalId", key: "c1", name: "classes/c1.json", detail: "id \"u9 \" is not canonical" }]);
  });

  it("prototype-named keys and ids (__proto__, constructor, toString) are compared exactly, without a throw", () => {
    const scan = () => ({
      users: [su("__proto__", "constructor"), su("toString", "constructor"), su("hasOwnProperty", "toString"), su("valueOf", "__proto__")],
      classes: [sc("constructor", "constructor"), sc("toString", "toString"), sc("__proto__", null)]
    });
    const index = () => ({
      classMembers: [ce("constructor", ["__proto__", "toString"]), ce("toString", ["hasOwnProperty"]), ce("__proto__", ["valueOf"])],
      teacherClasses: [te("constructor", ["constructor"]), te("toString", ["toString"]), te(C.UNOWNED_KEY, ["__proto__"])]
    });
    expect(C.compareMembership(scan(), index())).toMatchObject({ verdict: "EQUIVALENT", ok: true, exact: true });
    const dropped = index(); dropped.classMembers[0] = ce("constructor", ["toString"]);
    expect(fnOf(C.compareMembership(scan(), dropped))).toEqual([{ key: "constructor", entry: "present", ids: ["__proto__"] }]);
    const gone = index(); gone.classMembers = gone.classMembers.filter(e => e.key !== "__proto__"); gone.teacherClasses = gone.teacherClasses.filter(e => e.key !== "toString");
    const goneReport = C.compareMembership(scan(), gone);
    expect(fnOf(goneReport)).toEqual([{ key: "__proto__", entry: "missing", ids: ["valueOf"] }]);
    expect(fnOf(goneReport, "teacherClasses")).toEqual([{ key: "toString", entry: "missing", ids: ["toString"] }]);
    const near = index(); near.classMembers[0] = ce("Constructor", ["__proto__", "toString"]); near.teacherClasses.push(te("TOSTRING", []));
    const nearReport = C.compareMembership(scan(), near);
    expect(nearReport.verdict).toBe("VIOLATION");
    expect(nearReport.indexes.classMembers.violations.map(v => [v.kind, v.key])).toEqual([["keyMismatch", "Constructor"]]);
    expect(nearReport.indexes.teacherClasses.violations.map(v => [v.kind, v.key])).toEqual([["keyMismatch", "TOSTRING"]]);
    expect(fnOf(nearReport)).toEqual([{ key: "constructor", entry: "missing", ids: ["__proto__", "toString"] }]);
    const extra = index(); extra.classMembers.push(ce("hasOwnProperty", ["constructor"]));
    expect(fpOf(C.compareMembership(scan(), extra))).toEqual([{ key: "hasOwnProperty", entry: "orphan", ids: ["constructor"] }]);
  });

  it("the teacher index: a missing class is a false negative, an unowned class must be under the reserved key, account ids may hold «.» and «@»", () => {
    const missing = compareSmall(ix => { ix.teacherClasses[0] = te("t_0000000000000001", []); });
    expect(fnOf(missing, "teacherClasses")).toEqual([{ key: "t_0000000000000001", entry: "present", ids: ["c1"] }]);
    const unowned = compareSmall(ix => { ix.teacherClasses = ix.teacherClasses.filter(e => e.key !== C.UNOWNED_KEY); });
    expect(fnOf(unowned, "teacherClasses")).toEqual([{ key: C.UNOWNED_KEY, entry: "missing", ids: ["c3"] }]);
    expect(compareSmall().indexes.teacherClasses.violations).toEqual([]);
  });

  it("a shared-in student must be in the shared class's entry", () => {
    const report = compareSmall(ix => { ix.classMembers[1] = ce("c2", ["u4"]); });
    expect(fnOf(report)).toEqual([{ key: "c2", entry: "present", ids: ["u2"] }]);
  });

  it("TRUTH issues fail closed: an unreadable user or class, an identity that disagrees with its blob, a duplicated identity, non-canonical ids", () => {
    const cases = [
      [scan => { scan.users.push({ name: W.userBlob("u9"), id: "u9", unreadable: "unparseable JSON" }); }, "unreadableUser"],
      [scan => { scan.users.push({ name: W.userBlob("u9"), id: "u9", doc: null }); }, "unreadableUser"],
      [scan => { scan.classes.push({ name: W.classBlob("c9"), id: "c9", unreadable: "read failed" }); }, "unreadableClass"],
      [scan => { scan.users.push(su("u9", "c1")); scan.users[scan.users.length - 1].id = "u8"; }, "identityMismatch"],
      [scan => { scan.classes.push({ ...sc("c9", null), id: "c8" }); }, "identityMismatch"],
      [scan => { scan.users.push({ ...su("u1", "c2"), name: "platform/users/u1-copy.json" }); }, "duplicateIdentity"],
      [scan => { scan.classes.push({ ...sc("c1", "t_0000000000000001"), name: "platform/classes/c1-copy.json" }); }, "duplicateIdentity"],
      [scan => { scan.users.push(su("u 9", "c1", {})); }, "nonCanonicalUserId"],
      [scan => { scan.users.push(su("u9", " c1")); }, "nonCanonicalClassId"],
      [scan => { scan.classes.push(sc("c9", "owner with spaces")); }, "nonCanonicalOwner"]
    ];
    for (const [plant, kind] of cases) {
      const report = compareSmall(() => {}, plant);
      expect(report.ok, kind).toBe(false);
      expect(report.truthIssues.map(i => i.kind), kind).toContain(kind);
    }
  });

  it("a MALFORMED scan fails closed (scanMalformed): a missing scan, or users / classes that are not lists, is never an empty truth", () => {
    const emptyIndex = { classMembers: [], teacherClasses: [] };
    const scans = [undefined, null, "scan", {}, { users: [] }, { classes: [] }, { users: { u1: su("u1", "c1") }, classes: [] }, { users: [], classes: null }, { users: [], classes: {} }];
    for (const scan of scans) {
      const report = C.compareMembership(scan, emptyIndex);
      expect(report.verdict, JSON.stringify(scan)).toBe("VIOLATION");
      expect(report.ok).toBe(false);
      expect(report.truthIssues.map(i => i.kind), JSON.stringify(scan)).toContain("scanMalformed");
    }
    // a well-formed EMPTY school proves its empty index — but not a candidate index that is not a list of entries
    expect(C.compareMembership({ users: [], classes: [] }, emptyIndex).verdict).toBe("EQUIVALENT");
    for (const candidate of [undefined, {}, { classMembers: [], teacherClasses: null }, { classMembers: {}, teacherClasses: [] }]) {
      const report = C.compareMembership({ users: [], classes: [] }, candidate);
      expect(report.verdict).toBe("VIOLATION");
      expect(kindsOf(report)).toEqual(["indexMalformed"]);
    }
  });

  it("a truth without its maps or its issue list fails closed (scanMalformed), never an empty truth", () => {
    const emptyIndex = { classMembers: [], teacherClasses: [] };
    const truths = [undefined, null, {}, { classMembers: new Map(), teacherClasses: new Map() }, { classMembers: new Map(), issues: [] },
      { classMembers: {}, teacherClasses: new Map(), issues: [] }, { classMembers: new Map(), teacherClasses: new Map(), issues: "none" }];
    for (const truth of truths) {
      const report = C.compareMembershipIndex(truth, emptyIndex);
      expect(report.verdict).toBe("VIOLATION");
      expect(report.truthIssues.map(i => i.kind)).toContain("scanMalformed");
    }
    expect(C.compareMembershipIndex({ classMembers: new Map(), teacherClasses: new Map(), issues: [] }, emptyIndex).verdict).toBe("EQUIVALENT");
  });

  it("a record with NO identity from its blob name is a scan problem (missingIdentity), never skipped", () => {
    const cases = [
      scan => { scan.users[0] = { name: W.userBlob("u2x"), doc: scan.users[0].doc }; },          // a blob u2x.json holding userId u1
      scan => { scan.users[0] = { ...scan.users[0], id: null }; },
      scan => { scan.users[0] = { ...scan.users[0], id: 7 }; },
      scan => { scan.classes[2] = { name: W.classBlob("c3x"), doc: scan.classes[2].doc }; },     // a blob c3x.json holding classId c3
      scan => { scan.classes[2] = { ...scan.classes[2], id: "" }; }
    ];
    for (const plant of cases) {
      const report = compareSmall(() => {}, plant);
      expect(report.verdict).toBe("VIOLATION");
      expect(report.truthIssues.map(i => i.kind)).toContain("missingIdentity");
    }
  });

  it("the member predicate is replaceable (a population that keeps archived home students)", () => {
    const keepArchived = (u, c) => u.role === "student" && (String(u.classId) === c || (u.sharedClasses || []).some(s => s.classId === c));
    const report = C.compareMembership(smallScan(), smallIndex(), { memberPredicate: keepArchived });
    expect(fnOf(report)).toEqual([{ key: "c2", entry: "present", ids: ["u3"] }]);
  });

  it("a read's own population is provable: archived students in their home class, students who moved out of a class", () => {
    // manage-students with includeArchived lists u3 (archived, home c2); assignment results list u6, who moved from c1 to c2
    const scan = () => { const s = smallScan(); s.users.push(su("u6", "c2", { transferHistory: [{ fromClassId: "c1", toClassId: "c2", at: W.AT }] })); return s; };
    const index = () => { const ix = smallIndex(); ix.classMembers[1] = ce("c2", ["u2", "u4", "u6"]); return ix; };
    expect(C.compareMembership(scan(), index()).verdict).toBe("EQUIVALENT");             // canonical membership: neither group is a member
    const homeOrShared = (u, c) => String(u.classId) === c || (u.sharedClasses || []).some(x => x && x.classId === c);
    const withArchived = C.compareMembership(scan(), index(), { memberPredicate: (u, c) => homeOrShared(u, c) });
    expect(fnOf(withArchived)).toEqual([{ key: "c2", entry: "present", ids: ["u3"] }]);
    const movedOut = u => [...new Set([...(u.transferHistory || []).map(t => t.fromClassId), ...(u.sharedHistory || []).filter(h => h.action === "removed").map(h => h.classId)])];
    const withMoved = C.compareMembership(scan(), index(), { candidateClassIds: movedOut, memberPredicate: () => true });
    expect(withMoved.verdict).toBe("VIOLATION");
    expect(fnOf(withMoved)).toEqual([{ key: "c1", entry: "present", ids: ["u6"] }]);
    const broken = C.compareMembership(scan(), index(), { candidateClassIds: () => "c1" });   // a population that is not a list fails closed
    expect(broken.truthIssues.map(i => i.kind)).toContain("nonCanonicalClassId");
  });

  it("the report is deterministic JSON: shuffled inputs give the same bytes, keys are sorted, nothing depends on the clock", () => {
    const plant = ix => { ix.classMembers[0] = ce("c1", ["u1"]); ix.classMembers.push(ce("c9", ["u7", "u5"]), { key: "c8", name: "x", state: "unreadable", reason: "r" }); };
    const a = C.formatComparatorReport(compareSmall(plant));
    const b = C.formatComparatorReport(compareSmall(ix => { plant(ix); ix.classMembers.reverse(); ix.teacherClasses.reverse(); }, scan => { scan.users.reverse(); scan.classes.reverse(); }));
    expect(b).toBe(a);
    expect(JSON.parse(a)).toEqual(compareSmall(plant));
    expect(C.formatComparatorReport({ b: 1, a: { d: [2, 1], c: null } })).toBe("{\"a\":{\"c\":null,\"d\":[2,1]},\"b\":1}\n");
    expect(a).toMatch(/"falsePositives":\[\{"entry":"orphan","ids":\["u5","u7"\],"key":"c9"\}\]/);
  });
});

// ================================================================================================================ B. planted defects
describe("H1-2 B — every planted index defect is flagged (500 synthetic users)", () => {
  const CI = R.CLASS_INDEX, TI = R.TEACHER_INDEX;
  const plantAndCheck = async plant => {
    const { world, memory } = await freshWorld(500, 33);
    expect(snapshot(memory).verdict).toBe("EQUIVALENT");
    plant({ world, memory });
    return snapshot(memory);
  };
  const editEntry = (memory, name, edit) => { const doc = memory.getJson(name); edit(doc); memory.setJson(name, doc); };

  const DEFECTS = [
    ["D1 a dropped member", ({ memory }) => { const u = pickMember(memory); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds = d.memberIds.filter(id => id !== u.userId); }); }, { ok: false, fn: 1 }],
    ["D2 a member in the wrong class", ({ world, memory }) => { const u = pickMember(memory); const to = otherClass(world, u.classId); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds = d.memberIds.filter(id => id !== u.userId); }); editEntry(memory, R.classEntryName(to), d => { d.memberIds.push(u.userId); d.memberIds.sort(); }); }, { ok: false, fn: 1, fp: 1 }],
    ["D3 a stale member after a move (the user moved, the index did not)", ({ world, memory }) => { const u = pickMember(memory); memory.setJson(W.userBlob(u.userId), { ...u, classId: otherClass(world, u.classId) }); }, { ok: false, fn: 1, fp: 1 }],
    ["D4 a lost update (an older version of the entry written back over a newer add)", ({ memory }) => { const u = pickMember(memory); const name = R.classEntryName(u.classId); const older = memory.getJson(name); editEntry(memory, name, d => { d.memberIds.push("u-new-0001"); d.memberIds.sort(); }); memory.setJson(W.userBlob("u-new-0001"), W.studentDoc({ userId: "u-new-0001", classId: u.classId, n: 9001 })); memory.setJson(name, older); }, { ok: false, fn: 1 }],
    ["D5 a teacher's class missing", ({ world, memory }) => { const t = world.teacherIds[0]; editEntry(memory, R.teacherEntryName(t), d => { d.classIds = d.classIds.slice(1); }); }, { ok: false, fnTeachers: 1 }],
    ["D6 a duplicated key (a second entry claiming the same class)", ({ memory }) => { const u = pickMember(memory); memory.setJson(CI + u.classId + "-copy.json", memory.getJson(R.classEntryName(u.classId))); }, { ok: false, kinds: ["duplicateKey", "keyMismatch"] }],
    ["D7 an unreadable entry (never read as empty)", ({ memory }) => { const u = pickMember(memory); const e = memory.store.get(R.classEntryName(u.classId)); memory.store.set(R.classEntryName(u.classId), { ...e, content: Buffer.from("{\"memberIds\":[", "utf8") }); }, { ok: false, kinds: ["unreadable"], fn: 0, unverified: true }],
    ["D8 a key that changed case (legacy id lower-cased)", ({ world, memory }) => { const id = world.classes.find(c => c.classId.startsWith("LEGACY") && memory.has(R.classEntryName(c.classId))).classId; const doc = memory.getJson(R.classEntryName(id)); memory.store.delete(R.classEntryName(id)); memory.setJson(R.classEntryName(id.toLowerCase()), { ...doc, classId: id.toLowerCase() }); }, { ok: false, kinds: ["keyMismatch"], fnMin: 1 }],
    ["D9 a key with surrounding whitespace", ({ memory }) => { const u = pickMember(memory); const doc = memory.getJson(R.classEntryName(u.classId)); memory.store.delete(R.classEntryName(u.classId)); memory.setJson(CI + " " + u.classId + ".json", { ...doc, classId: " " + u.classId }); }, { ok: false, kinds: ["keyMismatch", "nonCanonicalKey"], fnMin: 2 }],
    ["D10 a member id with whitespace", ({ memory }) => { const u = pickMember(memory); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds = d.memberIds.map(id => (id === u.userId ? id + " " : id)); }); }, { ok: false, kinds: ["nonCanonicalId"], fn: 1 }],
    ["D11 a whole entry missing", ({ memory }) => { const u = pickMember(memory); memory.store.delete(R.classEntryName(u.classId)); }, { ok: false, fnMin: 2 }],
    ["D12 an unsupported entry version", ({ memory }) => { const u = pickMember(memory); editEntry(memory, R.classEntryName(u.classId), d => { d.schemaVersion = 2; }); }, { ok: false, kinds: ["malformed"], unverified: true }],
    ["D13 a teacher entry stored as a class entry (another kind)", ({ world, memory }) => { const u = pickMember(memory); memory.setJson(R.classEntryName(u.classId), { ...memory.getJson(R.teacherEntryName(world.teacherIds[0])), classId: u.classId }); }, { ok: false, kinds: ["malformed"] }],
    ["D14 a repeated member id", ({ memory }) => { const u = pickMember(memory); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds.push(u.userId); }); }, { ok: false, kinds: ["duplicateId"], fn: 0 }],
    ["D15 a shared-in student missing from the shared class", ({ memory }) => { const u = studentsOf(memory).find(s => (s.sharedClasses || []).length); editEntry(memory, R.classEntryName(u.sharedClasses[0].classId), d => { d.memberIds = d.memberIds.filter(id => id !== u.userId); }); }, { ok: false, fn: 1 }],
    ["D16 a login-disabled student missing (still a member)", ({ memory }) => { const u = studentsOf(memory).find(s => s.active === false && !s.archived); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds = d.memberIds.filter(id => id !== u.userId); }); }, { ok: false, fn: 1 }],
    ["D17 an unowned class missing from the reserved key", ({ memory }) => { editEntry(memory, TI + C.UNOWNED_KEY + ".json", d => { d.classIds = d.classIds.slice(1); }); }, { ok: false, fnTeachers: 1 }],
    ["D18 ids that are not a list", ({ memory }) => { const u = pickMember(memory); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds = d.memberIds.join(","); }); }, { ok: false, kinds: ["malformed"], unverified: true }],
    ["D19 an extra id only (allowed, counted)", ({ memory }) => { const u = pickMember(memory); editEntry(memory, R.classEntryName(u.classId), d => { d.memberIds.push("u-gone-0001"); d.memberIds.sort(); }); }, { ok: true, exact: false, fp: 1 }],
    ["D20 an unreadable user document (the truth itself is undecidable)", ({ memory }) => { const u = pickMember(memory); const e = memory.store.get(W.userBlob(u.userId)); memory.store.set(W.userBlob(u.userId), { ...e, content: Buffer.from("{", "utf8") }); }, { ok: false, truth: "unreadableUser" }]
  ];

  for (const [title, plant, want] of DEFECTS) {
    it(title, async () => {
      const report = await plantAndCheck(plant);
      expect(report.ok).toBe(want.ok);
      if (want.exact !== undefined) expect(report.exact).toBe(want.exact);
      if (want.fn !== undefined) expect(report.indexes.classMembers.counts.falseNegatives).toBe(want.fn);
      if (want.fnMin !== undefined) expect(report.indexes.classMembers.counts.falseNegatives).toBeGreaterThanOrEqual(want.fnMin);
      if (want.fp !== undefined) expect(report.counts.falsePositives).toBe(want.fp);
      if (want.fnTeachers !== undefined) expect(report.indexes.teacherClasses.counts.falseNegatives).toBe(want.fnTeachers);
      if (want.kinds) expect(kindsOf(report)).toEqual(want.kinds);
      if (want.unverified) expect(report.counts.unverified).toBeGreaterThan(0);
      if (want.truth) expect(report.truthIssues.map(i => i.kind)).toContain(want.truth);
    });
  }
  it("the catalogue holds at least 10 defects, and a report per defect is deterministic JSON", async () => {
    expect(DEFECTS.length).toBeGreaterThanOrEqual(10);
    const one = C.formatComparatorReport(await plantAndCheck(DEFECTS[1][1]));
    const two = C.formatComparatorReport(await plantAndCheck(DEFECTS[1][1]));
    expect(two).toBe(one);
  });
});

// ======================================================================================================================= C. scenarios
describe("H1-2 C1 — the synthetic world and fault-free histories", () => {
  it("the world is seeded: the same seed gives the same documents and history; 500 and 1000 users build and index EQUIVALENT", async () => {
    const a = W.buildWorld({ seed: 5, users: 200 }), b = W.buildWorld({ seed: 5, users: 200 });
    expect(JSON.stringify([...a.docs])).toBe(JSON.stringify([...b.docs]));
    expect(JSON.stringify(W.generateHistory(a, { seed: 9, steps: 80 }))).toBe(JSON.stringify(W.generateHistory(b, { seed: 9, steps: 80 })));
    expect(JSON.stringify([...W.buildWorld({ seed: 6, users: 200 }).docs])).not.toBe(JSON.stringify([...a.docs]));
    for (const users of [500, 1000]) {
      const { world, memory } = await freshWorld(users, 40 + users);
      expect(world.userIds.length).toBe(users);
      const students = studentsOf(memory);
      expect(students.filter(s => (s.sharedClasses || []).length).length).toBeGreaterThan(0);
      expect(students.filter(s => s.archived).length).toBeGreaterThan(0);
      expect(students.filter(s => s.active === false).length).toBeGreaterThan(0);
      expect(world.classes.filter(c => !c.ownerId).length).toBeGreaterThan(0);
      expect(world.classes.filter(c => /[A-Z]/.test(c.classId)).length).toBeGreaterThan(0);
      expect(snapshot(memory).verdict).toBe("EQUIVALENT");
    }
    const ops = W.generateHistory(W.buildWorld({ seed: 3, users: 500 }), { seed: 4, steps: 400 });
    const types = new Set(ops.map(o => o.type));
    for (const t of ["create", "move", "archive", "unarchive", "disable", "enable", "delete", "readd", "shareIn", "unshare", "createClass", "transferClass", "bulkImport", "bulkMove"]) expect(types.has(t), t).toBe(true);
  });

  it("500 users, a sequential history of 150 operations: no false negative after any step, and EXACT at the end", async () => {
    const { world, memory } = await freshWorld(500, 51);
    const result = await runScenario({ name: "history-500-sequential", memory, adapter, ops: W.generateHistory(world, { seed: 52, steps: 150 }) });
    expectSafeThroughout(result);
    expect(result.final.verdict).toBe("EQUIVALENT");
    expect(result.summary.steps).toBeGreaterThan(600);
    expect(Object.values(result.outcomes).filter(o => o.outcome === "failed")).toEqual([]);
  });

  it("1000 users, a history of 150 operations, four at a time in a seeded interleaving: safe at every step, EXACT at the end", async () => {
    const { world, memory } = await freshWorld(1000, 61);
    const result = await runScenario({ name: "history-1000-interleaved", memory, adapter, ops: W.generateHistory(world, { seed: 62, steps: 150 }), schedule: { kind: "seeded", seed: 63, concurrency: 4 } });
    expectSafeThroughout(result);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("a new class and its first member, a first shared-in student, request input padded with spaces, a transfer and a bulk import: EXACT", async () => {
    const { world, memory } = await freshWorld(500, 71);
    const u = pickMember(memory), v = pickMember(memory, { exclude: [u.userId] }), t = world.teacherIds[1];
    const ops = [
      { id: "a", type: "createClass", classId: "cls-new-first", ownerId: t, n: 1 },
      { id: "b", type: "create", userId: "u-first-0001", classId: "  cls-new-first ", n: 2 },
      { id: "c", type: "shareIn", userId: u.userId, classId: " cls-new-first" },
      { id: "d", type: "move", userId: v.userId, to: "cls-new-first  " },
      { id: "e", type: "transferClass", classId: "cls-new-first", to: world.teacherIds[0] },
      { id: "f", type: "createClass", classId: "cls-new-unowned", ownerId: null, n: 3 },
      { id: "g", type: "bulkImport", classId: "cls-new-unowned", students: [{ userId: "u-bulk-0001", n: 4 }, { userId: "u-bulk-0002", n: 5 }, { userId: "u-bulk-0003", n: 6 }] },
      { id: "h", type: "transferClass", classId: "cls-new-unowned", to: t }
    ];
    const result = await runScenario({ name: "new-class-first-member", memory, adapter, ops });
    expectSafeThroughout(result);
    expect(result.final.verdict).toBe("EQUIVALENT");
    expect(memory.getJson(R.classEntryName("cls-new-first")).memberIds).toEqual(["u-first-0001", u.userId, v.userId].sort());
    expect(memory.getJson(R.classEntryName("cls-new-unowned")).memberIds).toEqual(["u-bulk-0001", "u-bulk-0002", "u-bulk-0003"]);
    expect(memory.getJson(R.teacherEntryName(world.teacherIds[0])).classIds).toContain("cls-new-first");
    expect(memory.getJson(R.teacherEntryName(t)).classIds).toContain("cls-new-unowned");
  });

  it("the runner is deterministic: the same scenario twice gives the same step log and the same final JSON", async () => {
    const run = async () => {
      const { world, memory } = await freshWorld(500, 81);
      return runScenario({ name: "determinism", memory, adapter, ops: W.generateHistory(world, { seed: 82, steps: 60 }), schedule: { kind: "seeded", seed: 83, concurrency: 3 }, faults: [{ type: "fail", kind: "write", rate: 0.05, times: Infinity }], faultSeed: 84 });
    };
    const [a, b] = [await run(), await run()];
    expect(JSON.stringify(b.steps)).toBe(JSON.stringify(a.steps));
    expect(C.formatComparatorReport(b.final)).toBe(C.formatComparatorReport(a.final));
    expect(JSON.stringify(b.outcomes)).toBe(JSON.stringify(a.outcomes));
  });
});

describe("H1-2 C2 — injected storage faults: safe after every step, exact after the repair", () => {
  const moveScenario = async (name, faults, extra = {}) => {
    const { world, memory } = await freshWorld(500, 91);
    const u = pickMember(memory), from = u.classId, to = otherClass(world, from);
    const result = await runScenario({ name, memory, adapter, ops: [{ id: "m", type: "move", userId: u.userId, to }], faults: faults.map(f => ({ op: "m", ...f })), ...extra });
    return { world, memory, u, from, to, result, user: memory.getJson(W.userBlob(u.userId)) };
  };

  it("F1 a failed STRICT add: the operation fails and the user document is not written", async () => {
    const { result, user, from } = await moveScenario("F1", [{ type: "fail", kind: "write", prefix: R.CLASS_INDEX }]);
    expectSafeThroughout(result);
    expect(result.outcomes.m.outcome).toBe("failed");
    expect(user.classId).toBe(from);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("F2 a failed user write after the add: an extra id (false positive) only; the repair makes it exact", async () => {
    const { result, user, from, memory } = await moveScenario("F2", [{ type: "fail", kind: "write", prefix: W.USER_PREFIX }]);
    expectSafeThroughout(result);
    expect(result.outcomes.m.outcome).toBe("failed");
    expect(user.classId).toBe(from);
    expect(result.final).toMatchObject({ verdict: "SAFE_WITH_EXTRAS" });
    expect(result.final.counts.falsePositives).toBe(1);
    await repairAndExpectExact(memory);
  });

  it("F3 a failed best-effort remove: the move applies, the old class keeps an extra id, the repair removes it", async () => {
    const { result, user, to, from, memory } = await moveScenario("F3", [{ type: "fail", kind: "write", prefix: R.CLASS_INDEX, nth: 2 }]);
    expectSafeThroughout(result);
    expect(result.outcomes.m).toMatchObject({ outcome: "applied", deferred: [from] });
    expect(user.classId).toBe(to);
    expect(fpOf(result.final)).toEqual([{ key: from, entry: "present", ids: [user.userId] }]);
    await repairAndExpectExact(memory);
  });

  it("F4 a lost response on the strict add (stored, reported as a time-out): the operation fails, an extra id only", async () => {
    const { result, user, from, to } = await moveScenario("F4", [{ type: "lostResponse", kind: "write", prefix: R.CLASS_INDEX }]);
    expectSafeThroughout(result);
    expect(result.outcomes.m.outcome).toBe("failed");
    expect(user.classId).toBe(from);
    expect(fpOf(result.final)).toEqual([{ key: to, entry: "present", ids: [user.userId] }]);
  });

  it("F5 a lost response on the user write (stored, reported as a time-out): the student moved, the old class keeps an extra id", async () => {
    const { result, user, from, to, memory } = await moveScenario("F5", [{ type: "lostResponse", kind: "write", prefix: W.USER_PREFIX }]);
    expectSafeThroughout(result);
    expect(result.outcomes.m.outcome).toBe("failed");
    expect(user.classId).toBe(to);
    expect(fpOf(result.final)).toEqual([{ key: from, entry: "present", ids: [user.userId] }]);
    await repairAndExpectExact(memory);
  });

  it("F6 one ETag conflict on the index entry: the compare-and-set retries and the result is EXACT", async () => {
    const { result, user, to } = await moveScenario("F6", [{ type: "etagConflict", kind: "write", prefix: R.CLASS_INDEX }]);
    expectSafeThroughout(result);
    expect(result.injected).toHaveLength(1);
    expect(result.outcomes.m.outcome).toBe("applied");
    expect(user.classId).toBe(to);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("F7 ETag conflicts that exhaust the retries of the strict add: the operation fails, nothing changes", async () => {
    const { result, user, from } = await moveScenario("F7", [{ type: "etagConflict", kind: "write", prefix: R.CLASS_INDEX, times: 5 }]);
    expectSafeThroughout(result);
    expect(result.injected).toHaveLength(5);
    expect(result.outcomes.m).toMatchObject({ outcome: "failed", error: "StorageConflictError" });
    expect(user.classId).toBe(from);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("F8 partial batches: a bulk import and a bulk move that fail part-way leave extra ids only", async () => {
    const { world, memory } = await freshWorld(500, 101);
    const target = otherClass(world, world.classes[5].classId);
    const movers = studentsOf(memory).filter(s => !s.archived && s.classId !== target && !(s.sharedClasses || []).length).slice(0, 5).map(s => s.userId);
    const ops = [
      { id: "imp", type: "bulkImport", classId: target, students: Array.from({ length: 8 }, (_, i) => ({ userId: "u-batch-000" + i, n: 100 + i })) },
      { id: "mov", type: "bulkMove", userIds: movers, to: target }
    ];
    const result = await runScenario({ name: "F8", memory, adapter, ops, faults: [
      { op: "imp", type: "fail", kind: "write", prefix: W.USER_PREFIX, nth: 4, times: Infinity },
      { op: "mov", type: "fail", kind: "write", prefix: W.USER_PREFIX, nth: 3, times: 1 }
    ] });
    expectSafeThroughout(result);
    expect(result.outcomes.imp.outcome).toBe("failed");
    expect(result.outcomes.mov.outcome).toBe("failed");
    expect(memory.names(W.USER_PREFIX + "u-batch-")).toHaveLength(3);
    expect(movers.map(id => memory.getJson(W.userBlob(id)).classId === target)).toEqual([true, true, false, false, false]);
    expect(result.final.counts.falsePositives).toBe(5 + 1);                        // 5 imports without a document, 1 failed move
    await repairAndExpectExact(memory);
  });

  it("F9 a corrupted entry is flagged at once (unreadable, never empty); a writer meeting it fails closed; the repair restores it", async () => {
    const { world, memory } = await freshWorld(500, 111);
    const u = pickMember(memory), to = otherClass(world, u.classId);
    expect(memory.getJson(R.classEntryName(to)).memberIds.length).toBeGreaterThan(0);
    const result = await runScenario({ name: "F9", memory, adapter, ops: [{ id: "x", type: "corrupt", name: R.classEntryName(to) }, { id: "m", type: "move", userId: u.userId, to }] });
    expect(result.firstViolation.at).toMatchObject({ op: "x", kind: "corrupt" });
    expect(kindsOf(result.firstViolation.report)).toEqual(["unreadable"]);
    expect(result.summary.maxFalseNegatives).toBe(0);                               // never read as an empty entry
    expect(result.final.counts.unverified).toBeGreaterThan(0);
    expect(result.outcomes.m.outcome).toBe("failed");
    expect(memory.getJson(W.userBlob(u.userId)).classId).toBe(u.classId);
    await repairAndExpectExact(memory);
  });

  it("F10 a failed read of the user document, and of the index entry: the operation fails, nothing changes", async () => {
    for (const prefix of [W.USER_PREFIX, R.CLASS_INDEX]) {
      const { result, user, from } = await moveScenario("F10 " + prefix, [{ type: "fail", kind: "read", prefix }]);
      expectSafeThroughout(result);
      expect(result.outcomes.m.outcome).toBe("failed");
      expect(user.classId).toBe(from);
      expect(result.final.verdict).toBe("EQUIVALENT");
    }
  });

  it("F11 a deletion whose every remove fails (home and shared class): extra ids only", async () => {
    const { memory } = await freshWorld(500, 121);
    const u = studentsOf(memory).find(s => !s.archived && (s.sharedClasses || []).length);
    const result = await runScenario({ name: "F11", memory, adapter, ops: [{ id: "d", type: "delete", userId: u.userId }], faults: [{ op: "d", type: "fail", kind: "write", prefix: R.CLASS_INDEX, times: Infinity }] });
    expectSafeThroughout(result);
    expect(result.outcomes.d.outcome).toBe("applied");
    expect(memory.has(W.userBlob(u.userId))).toBe(false);
    expect(result.final.counts.falsePositives).toBe(2);
    await repairAndExpectExact(memory);
  });

  it("F12 a failed teacher-index add on a transfer: the class keeps its owner; a failed remove leaves an extra class only", async () => {
    const { world, memory } = await freshWorld(500, 131);
    const c = world.classes.find(x => x.ownerId && !x.classId.startsWith("LEGACY")), to = world.teacherIds.find(t => t !== c.ownerId);
    const first = await runScenario({ name: "F12a", memory, adapter, ops: [{ id: "t", type: "transferClass", classId: c.classId, to }], faults: [{ op: "t", type: "fail", kind: "write", prefix: R.TEACHER_INDEX }] });
    expectSafeThroughout(first);
    expect(first.outcomes.t.outcome).toBe("failed");
    expect(memory.getJson(W.classBlob(c.classId)).ownerId).toBe(c.ownerId);
    const second = await runScenario({ name: "F12b", memory, adapter, ops: [{ id: "t", type: "transferClass", classId: c.classId, to }], faults: [{ op: "t", type: "fail", kind: "write", prefix: R.TEACHER_INDEX, nth: 2 }] });
    expectSafeThroughout(second);
    expect(second.outcomes.t).toMatchObject({ outcome: "applied", deferred: [c.ownerId] });
    expect(fpOf(second.final, "teacherClasses")).toEqual([{ key: c.ownerId, entry: "present", ids: [c.classId] }]);
    await repairAndExpectExact(memory);
  });

  it("F13 the listing is gated and faultable: a 503 part-way through the repair's listing stops it before any write or delete", async () => {
    const { memory } = await freshWorld(200, 137);
    const orphan = R.classEntryName("ghost-class");
    memory.setJson(orphan, R.classEntry("ghost-class", []));                       // an entry only a COMPLETE repair may delete
    const repair = { ...adapter, apply: (container, op) => (op.type === "rebuild" ? adapter.rebuild(container) : adapter.apply(container, op)) };
    const failed = await runScenario({ name: "F13a", memory, adapter: repair, ops: [{ id: "r", type: "rebuild" }], faults: [{ op: "r", type: "fail", kind: "list", prefix: "list:" + W.USER_PREFIX, nth: 40 }] });
    expectSafeThroughout(failed);
    expect(failed.outcomes.r).toMatchObject({ outcome: "failed", error: "ServerBusy" });
    expect(failed.injected).toEqual([{ op: "r", kind: "list", name: "list:" + W.USER_PREFIX, type: "fail" }]);
    expect(failed.steps.filter(s => s.kind === "list").length).toBe(40);           // each listed item was one gated step
    expect(failed.steps.some(s => s.kind === "write" || s.kind === "delete")).toBe(false);
    expect(memory.has(orphan)).toBe(true);
    const clean = await runScenario({ name: "F13b", memory, adapter: repair, ops: [{ id: "r", type: "rebuild" }] });
    expectSafeThroughout(clean);
    expect(clean.outcomes.r.outcome).toBe("applied");
    expect(clean.steps.filter(s => s.kind === "list").length).toBeGreaterThan(200);
    expect(memory.has(orphan)).toBe(false);
    expect(clean.final.verdict).toBe("EQUIVALENT");
  });
});

describe("H1-2 C3 — forced races: safe after every step", () => {
  it("R1 lost update: two students added to one class with interleaved read-modify-writes — the ETag check rejects one write, the retry keeps both", async () => {
    const { world, memory } = await freshWorld(500, 141);
    const target = otherClass(world, "");
    const u = pickMember(memory), v = pickMember(memory, { exclude: [u.userId] });
    const ops = [
      { id: "a", type: "create", userId: "u-race-0001", classId: target, n: 1 },
      { id: "b", type: "create", userId: "u-race-0002", classId: target, n: 2 },
      { id: "c", type: "shareIn", userId: u.userId, classId: target },
      { id: "d", type: "shareIn", userId: v.userId, classId: target }
    ].filter(op => op.type === "create" || (memory.getJson(W.userBlob(op.userId)).classId !== target));
    const result = await runScenario({ name: "R1", memory, adapter, ops, schedule: { kind: "roundRobin" } });
    expectSafeThroughout(result);
    const writes = result.steps.filter(s => s.kind === "write" && s.name === R.classEntryName(target));
    expect(writes.length).toBeGreaterThan(ops.length);                              // at least one write was rejected and retried
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("R2 move and move back of one student, the second started after the first committed: the lock keeps the second out until the first is done", async () => {
    const { world, memory } = await freshWorld(500, 151);
    const u = pickMember(memory), a = u.classId, b = otherClass(world, a);
    const ops = [{ id: "go", type: "move", userId: u.userId, to: b }, { id: "back", type: "move", userId: u.userId, to: a }];
    const result = await runScenario({ name: "R2", memory, adapter, ops, schedule: { kind: "phases", phases: [{ op: "go", until: { kind: "write", name: W.userBlob(u.userId) } }, { op: "back" }, { op: "go" }] } });
    expectSafeThroughout(result);
    expect(memory.getJson(W.userBlob(u.userId)).classId).toBe(a);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("R3 delete and re-add of one student into the same class: safe at every step, EXACT", async () => {
    const { memory } = await freshWorld(500, 161);
    const u = pickMember(memory);
    const ops = [{ id: "del", type: "delete", userId: u.userId }, { id: "add", type: "readd", userId: u.userId, classId: u.classId, n: 5 }];
    const result = await runScenario({ name: "R3", memory, adapter, ops, schedule: { kind: "phases", phases: [{ op: "del", until: { kind: "delete", name: W.userBlob(u.userId) } }, { op: "add" }, { op: "del" }] } });
    expectSafeThroughout(result);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("R4 a class transferred and transferred back at once: the teacher index never loses the class", async () => {
    const { world, memory } = await freshWorld(500, 171);
    const c = world.classes.find(x => x.ownerId && !x.classId.startsWith("LEGACY")), other = world.teacherIds.find(t => t !== c.ownerId);
    const ops = [{ id: "go", type: "transferClass", classId: c.classId, to: other }, { id: "back", type: "transferClass", classId: c.classId, to: c.ownerId }];
    const result = await runScenario({ name: "R4", memory, adapter, ops, schedule: { kind: "phases", phases: [{ op: "go", until: { kind: "write", name: W.classBlob(c.classId) } }, { op: "back" }, { op: "go" }] } });
    expectSafeThroughout(result);
    expect(memory.getJson(W.classBlob(c.classId)).ownerId).toBe(c.ownerId);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  it("R5 share-in, home move and archive of one student at once, round robin: safe at every step, EXACT", async () => {
    const { world, memory } = await freshWorld(500, 181);
    const u = pickMember(memory), b = otherClass(world, u.classId);
    const c = world.classes.map(x => x.classId).filter(x => x !== u.classId && x !== b).sort()[1];
    const ops = [{ id: "s", type: "shareIn", userId: u.userId, classId: c }, { id: "m", type: "move", userId: u.userId, to: b }, { id: "a", type: "archive", userId: u.userId }];
    const result = await runScenario({ name: "R5", memory, adapter, ops, schedule: { kind: "roundRobin" } });
    expectSafeThroughout(result);
    expect(result.final.verdict).toBe("EQUIVALENT");
  });

  // One test per world size (review fix 1, F-6): each stays well inside the default per-test time limit, which is not widened.
  for (const [users, seed] of [[500, 191], [1000, 193]]) {
    it("R6 seeded interleavings with seeded faults on " + users + " users: safe after every step; the repair makes it EXACT", async () => {
      const { world, memory } = await freshWorld(users, seed);
      const faults = [
        { type: "fail", kind: "write", rate: 0.04, times: Infinity },
        { type: "lostResponse", kind: "write", rate: 0.03, times: Infinity },
        { type: "etagConflict", kind: "write", prefix: R.INDEX_PREFIX, rate: 0.05, times: Infinity },
        { type: "fail", kind: "read", rate: 0.02, times: Infinity }
      ];
      const result = await runScenario({ name: "R6-" + users, memory, adapter, ops: W.generateHistory(world, { seed: seed + 1, steps: 120 }), schedule: { kind: "seeded", seed: seed + 2, concurrency: 4 }, faults, faultSeed: seed + 3 });
      expectSafeThroughout(result);
      expect(new Set(result.injected.map(f => f.type))).toEqual(new Set(["fail", "lostResponse", "etagConflict"]));
      expect(Object.values(result.outcomes).some(o => o.outcome === "failed")).toBe(true);
      await repairAndExpectExact(memory);
    });
  }
});

// Hotfix H1-3 test cost (api/tests/helpers/index-safety/scenario-runner.js createChecker; candidate-loader.js) — the oracle's memo and
// the shared operation context make the runner faster and change NO answer: the same scenario, with faults, a corrupted entry and
// violations, gives the same step log, final report, first violation and outcomes with the memo off, on, and in "verify" mode (where
// every check is computed from scratch AND compared with what the memo would have answered).
describe("H1-2 D — the oracle's memo changes no answer (hotfix H1-3 test cost)", () => {
  const scenarioOf = async (checkerMemo, users = 500, seed = 31) => {
    const { world, memory } = await freshWorld(users, seed);
    const ops = W.generateHistory(world, { seed: seed + 1, steps: 60 });
    const victim = R.classEntryName(pickMember(memory).classId);
    ops.splice(30, 0, { id: "op-corrupt", type: "corrupt", name: victim });
    const faults = [
      { type: "fail", kind: "write", rate: 0.04, times: Infinity },
      { type: "lostResponse", kind: "write", rate: 0.03, times: Infinity },
      { type: "etagConflict", kind: "write", prefix: R.INDEX_PREFIX, rate: 0.05, times: Infinity },
      { type: "fail", kind: "read", rate: 0.02, times: Infinity }
    ];
    return runScenario({ name: "memo-" + checkerMemo, memory, adapter, ops, schedule: { kind: "seeded", seed: seed + 2, concurrency: 4 }, faults, faultSeed: seed + 3, checkerMemo });
  };
  const answers = r => ({ steps: r.steps, final: r.final, firstViolation: r.firstViolation, outcomes: r.outcomes, injected: r.injected, summary: r.summary });

  it("off, on and verify give the same answers after every step, and every kind of reuse really happened", async () => {
    const off = await scenarioOf(false), on = await scenarioOf(true), verify = await scenarioOf("verify");
    expect(off.firstViolation).not.toBeNull();                       // the corrupted entry: the answers compared include violations
    expect(answers(on)).toEqual(answers(off));
    expect(answers(verify)).toEqual(answers(off));
    expect(on.checks.calls).toBe(off.summary.steps + 1);              // one check after every step, and the final one
    // each reuse really happened: in "verify" mode each was checked against the computed answer; in the default mode the unchanged-store
    // reuse (the counter AND every entry by identity, FU1) really answered without a scan
    for (const kind of ["unchangedStore", "sameTruth", "sameVerdict"]) expect({ kind, used: verify.checks[kind] > 0 }).toEqual({ kind, used: true });
    expect(on.checks.unchangedStore).toBe(verify.checks.unchangedStore);
    expect(on.checks.unchangedStore).toBeGreaterThan(0);
  });

  it("two scenarios run at the same time keep their gates apart (one shared operation context)", async () => {
    const alone = [await scenarioOf(true, 500, 41), await scenarioOf(true, 500, 43)];
    const together = await Promise.all([scenarioOf(true, 500, 41), scenarioOf(true, 500, 43)]);
    expect(together.map(answers)).toEqual(alone.map(answers));
  });

  it("a checker sees bytes replaced under the same ETag (the store's change counter and the parse cache both notice)", async () => {
    const { memory } = await freshWorld(500, 33);
    const check = createChecker(memory, adapter);
    expect(check().ok).toBe(true);
    const name = R.classEntryName(pickMember(memory).classId), entry = memory.store.get(name);
    memory.store.set(name, { ...entry, content: Buffer.from("{\"memberIds\":[", "utf8") });   // same ETag, other bytes
    expect(kindsOf(check())).toContain("unreadable");
    memory.store.set(name, entry);
    expect(check().ok).toBe(true);
  });

  // Follow-up FU1 (independent review of the test-cost hotfix, F4): an entry changed IN PLACE (its object given new bytes without the
  // store's set, as api/tests/analytics-read-cache-pa.test.js does) is seen by the default memo, exactly as by a fresh checker.
  it("a checker sees an entry whose bytes were replaced in place, without the store's set", async () => {
    const { memory } = await freshWorld(500, 35);
    const check = createChecker(memory, adapter);
    expect(check().ok).toBe(true);
    const name = R.classEntryName(pickMember(memory).classId), entry = memory.store.get(name), good = entry.content, version = memory.store.version;
    entry.content = Buffer.from("{\"memberIds\":[", "utf8");                                   // in place: the change counter does not move
    expect(memory.store.version).toBe(version);
    expect(kindsOf(createChecker(memory, adapter)())).toContain("unreadable");
    expect(kindsOf(check())).toContain("unreadable");
    entry.content = good;
    expect(check().ok).toBe(true);
  });
});
