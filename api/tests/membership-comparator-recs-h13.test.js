// Phase H1-3 (docs/enterprise-h1-3-membership-index.md §9) — the comparator recommendations of the H1-2 independent review and re-review
// (api/src/lib/index-safety/membership-index-comparator.js). Each test here was run FIRST against the baseline comparator (the merge of
// PR #1078) and failed there, except the rec 3 «truncated listing» limitation and the rec 4 test, which are labelled as pins of
// behaviour the baseline already had (the design record §9 gives the recorded outcome of each). Synthetic data only.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const C = require("../src/lib/index-safety/membership-index-comparator.js");
const W = require("./helpers/index-safety/world.js");

const su = (userId, classId, extra = {}) => ({ name: W.userBlob(userId), id: userId, doc: { schemaVersion: 3, role: "student", userId, classId, active: true, archived: false, ...extra } });
const sc = (classId, ownerId) => ({ name: W.classBlob(classId), id: classId, doc: { schemaVersion: 1, classId, ...(ownerId ? { ownerId } : {}) } });
const ce = (classId, memberIds) => ({ key: classId, name: "classes/" + classId + ".json", state: "ok", doc: { schemaVersion: 1, kind: "class-members", classId, memberIds } });
const te = (teacherId, classIds) => ({ key: teacherId, name: "teachers/" + teacherId + ".json", state: "ok", doc: { schemaVersion: 1, kind: "teacher-classes", teacherId, classIds } });
const kindsOf = report => [...new Set(C.INDEX_NAMES.flatMap(n => report.indexes[n].violations.map(v => v.kind)))].sort();
const issueKinds = report => [...new Set(report.truthIssues.map(i => i.kind))].sort();
const smallScan = () => ({ users: [su("u1", "c1"), su("u2", "c2")], classes: [sc("c1", "t_0000000000000001"), sc("c2", null)] });
const smallIndex = () => ({ classMembers: [ce("c1", ["u1"]), ce("c2", ["u2"])], teacherClasses: [te("t_0000000000000001", ["c1"]), te(C.UNOWNED_KEY, ["c2"])] });

describe("H1-3 — the comparator recommendations", () => {
  it("rec 1: a truth whose map values are not sets is scanMalformed, never compared", () => {
    for (const bad of [["u1"], "u1", { u1: true }, null]) {
      const truth = C.computeMembershipTruth(smallScan());
      truth.classMembers.set("c1", bad);
      const report = C.compareMembershipIndex(truth, smallIndex());
      expect(report.verdict, JSON.stringify(bad)).toBe("VIOLATION");
      expect(issueKinds(report), JSON.stringify(bad)).toEqual(["scanMalformed"]);
    }
    const teacher = C.computeMembershipTruth(smallScan());
    teacher.teacherClasses.set(C.UNOWNED_KEY, ["c2"]);
    expect(issueKinds(C.compareMembershipIndex(teacher, smallIndex()))).toEqual(["scanMalformed"]);
  });

  it("rec 2: an unknown option, a memberPredicate that is not a function or a candidateClassIds that is not one is rejected", () => {
    const cases = [{ memberPredicat: () => true }, { memberPredicate: "isStudentInClass" }, { candidateClassIds: ["c1", "c2"] }, { candidateClassIds: null }, { requireCompleteListing: "yes" }];
    for (const options of cases) {
      const report = C.compareMembership(smallScan(), smallIndex(), options);
      expect(report.verdict, JSON.stringify(Object.keys(options))).toBe("VIOLATION");
      expect(issueKinds(report), JSON.stringify(options)).toEqual(["optionMalformed"]);
    }
    expect(C.compareMembership(smallScan(), smallIndex(), {}).verdict).toBe("EQUIVALENT");
    expect(C.compareMembership(smallScan(), smallIndex(), { memberPredicate: () => true, candidateClassIds: u => [u.classId] }).verdict).toBe("EQUIVALENT");
  });

  it("rec 3: a truncated but well-formed listing cannot be seen (PIN of the limitation) — so the caller must PROVE the listing complete", () => {
    const truncated = { users: [su("u1", "c1")], classes: smallScan().classes };      // u2's page lost: still a well-formed list
    const lenient = C.compareMembership(truncated, { ...smallIndex(), classMembers: [ce("c1", ["u1"])] });
    expect(lenient.verdict).toBe("EQUIVALENT");                                       // the limitation, pinned: nothing can see it
    const unproven = C.compareMembership(truncated, smallIndex(), { requireCompleteListing: true });
    expect(unproven.verdict).toBe("VIOLATION");
    expect(issueKinds(unproven)).toEqual(["scanMalformed"]);
    expect(C.compareMembership({ ...smallScan(), complete: false }, smallIndex(), { requireCompleteListing: true }).ok).toBe(false);
    expect(C.compareMembership({ ...smallScan(), complete: true }, smallIndex(), { requireCompleteListing: true }).verdict).toBe("EQUIVALENT");
  });

  it("rec 4 (PIN on the baseline; kills the count-only mutant on the head): a duplicated ORPHAN key is a violation only — never an orphan entry with false positives (the one exclusion point)", () => {
    const index = smallIndex();
    index.classMembers.push(ce("c9", ["u1"]), { ...ce("c9", ["u2"]), name: "classes/c9-copy.json" });
    const report = C.compareMembershipIndex(C.computeMembershipTruth(smallScan()), index);
    expect(kindsOf(report)).toEqual(["duplicateKey"]);
    expect(report.indexes.classMembers.counts).toMatchObject({ orphanEntries: 0, falsePositives: 0 });
    expect(report.indexes.classMembers.falsePositives).toEqual([]);
  });

  it("re-review rec 3: a candidate class that is not a string (null, a number) is a truth issue, never the key \"null\"", () => {
    const options = { candidateClassIds: user => [user.classId, null, 7], memberPredicate: () => true };
    const truth = C.computeMembershipTruth(smallScan(), options);
    expect(truth.classMembers.has("null")).toBe(false);
    expect(truth.classMembers.has("7")).toBe(false);
    expect(truth.issues.map(i => i.kind)).toEqual(["nonCanonicalClassId", "nonCanonicalClassId"]);
  });
});
