// Phase H1-3 (docs/enterprise-h1-3-membership-index.md §4; H1-2 design record §13 item 7) — the WRITER INVENTORY and its STATIC GUARD.
// The index stays without false negatives only while EVERY write that can change what a student or class document references goes
// through the maintained writers of api/src/lib/member-index.js. This guard reads the WHOLE API source (the census of
// helpers/index-safety/writer-census.js) and fails when:
//   1. a file sets a reference field (a student's classId, sharedClasses, sharedHistory or transferHistory; a class's ownerId) in any
//      written form — a property or bracket assignment, a key next to a spread, Object.assign, delete — and is neither a maintained
//      writer nor a listed in-memory view;
//   2. a maintained writer stops requiring the library, or has fewer maintained calls than its inventory pins;
//   3. a class document is built (buildNewClassroomDocument) or a student document is created or deleted outside a maintained call;
//   4. ANY file names a student or class document location and writes anything, and is not classified here (a maintained writer, a file
//      of listed reference-keeping raw writes, or a file whose writes are other documents) — Review Fix 1: a new file is caught however
//      its write is spelled;
//   5. ANY file's raw writes of a student or class document (outside a maintained call) are not exactly the listed reference-keeping
//      sites;
//   6. (follow-up FU1) inside a MAINTAINED writer, its write calls of ANY kind, or its reference assignments outside a maintained call,
//      are not exactly the pinned lists (a write whose name is a parameter, or a reference change added to a kept raw write).
//      The H1-3 design record (§4) numbers the same rules 1-7 (it lists this file's rule 3 as two rules), so this rule 6 is its rule 7.
// A new writer is classified HERE, deliberately; the guard is heuristic (it reads source text: a name that only arrives as a parameter
// is not seen), so the behavioural tests of member-index-h13.test.js and member-index-handlers-h13.test.js are the proof, and this guard
// is the tripwire for a new site.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { loadSource, census, REFERENCE_ASSIGNMENT } = require("./helpers/index-safety/writer-census.js");
const API_SRC = fileURLToPath(new URL("../src/", import.meta.url));
const source = loadSource(API_SRC);   // comments removed, line numbers kept

/** The maintained writers and the number of maintained calls each makes (memberIndex.<writer>(…)). */
const MAINTAINED = {
  "functions/manage-students.js": { calls: 4, why: "create, move, the edit form's move, delete" },
  "functions/manage-classrooms.js": { calls: 2, why: "class create (create-only and plain)" },
  "functions/owner-classes.js": { calls: 1, why: "the owner's class create (its moves and enrolments go through teacher-transfer / shared-enrollment)" },
  "functions/bagrut-build.js": { calls: 2, why: "homeroom create and the rollback that deletes it" },
  "lib/shared-enrollment.js": { calls: 3, why: "enrol, unenrol and the unenrol's put-back" },
  "lib/teacher-transfer.js": { calls: 3, why: "class owner transfer, student transfer and its withdrawal" },
  "lib/migrations/legacy-ownership.js": { calls: 2, why: "the class's owner assigned and undone" }
};
/**
 * Follow-up FU1 (independent review of H1-3, R2: census gap E) — inside each MAINTAINED writer, EVERY write call (whatever its blob-name
 * argument, so a write whose name arrives as a parameter is pinned too) and every line that sets a reference field outside a
 * memberIndex.<writer>(…) call, exactly (writer-census.js everyWrite). A new write call of any kind, a call moved out of a maintained call,
 * or a reference change added to an existing raw write's mutator changes a list and fails the guard until it is classified here.
 *
 * BEFORE PINNING A NEW OR CHANGED ENTRY, REVIEW IT (FU1 Review Fix 1): a new `[raw]` call must be read for every reference field it can
 * set (a student's classId, sharedClasses, sharedHistory, transferHistory; a class's ownerId). A write that changes one belongs inside a
 * memberIndex.<writer>(…) call, never in this list. Never paste the new list from the failure's diff without that review. This census is
 * a tripwire beside the behavioural proof (member-index-h13.test.js, member-index-handlers-h13.test.js), not a proof: it reads text, so a
 * name computed from pieces or a method reached by a computed name is not seen.
 */
const PINNED_WRITES = {
  "functions/manage-students.js": {
    calls: [
      "[raw] client getBlockBlobClient(blobName).upload(body, Buffer.byte",
      "[raw] deleteBlobConditional(container, authName, etag); return tru",
      "[raw] mutateJsonWithRetry(container, name, current => { if (!curre",
      "[raw] uploadJsonConditional(container, authName, authDocument, nul",
      "[raw] uploadJsonConditional(container, authName, authDocument, nul",
      "[maintained] uploadJson(container, USER_PREFIX + userId + \".json\", studen",
      "[raw] deleteBlobConditional(container, authName, authEtag); } catc",
      "[raw] mutateJsonWithRetry(container, USER_PREFIX + student.userId ",
      "[raw] mutateJsonWithRetry(container, authBlobName, cur => { if (!c",
      "[raw] mutateJsonWithRetry(container, USER_PREFIX + student.userId ",
      "[raw] mutateJsonWithRetry(container, USER_PREFIX + student.userId ",
      "[raw] mutateJsonWithRetry(container, USER_PREFIX + student.userId ",
      "[raw] client getBlobClient(AUTH_PREFIX + studentCodeHash(code) + \"",
      "[maintained] client getBlobClient(USER_PREFIX + student.userId + \".json\")",
      "[raw] uploadJsonConditional(container, targetAuthName, newAuthDoc,",
      "[raw] deleteBlobConditional(container, targetAuthName, createdAuth",
      "[raw] mutateJsonWithRetry(container, curAuthName, c => { if (!c) t",
      "[raw] mutateJsonWithRetry(container, targetAuthName, c => { if (!c",
      "[raw] client getBlobClient(curAuthName).deleteIfExists(); if (newP"
    ],
    references: [
      "document.sharedClasses = sharedClassEntries(document).filter(entry => entry.classId !== classId);"
    ]
  },
  "functions/manage-classrooms.js": {
    calls: [
      "[raw] client getBlockBlobClient(blobName).upload(body, Buffer.byte",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, blobName, current => { if (!current) { const ",
      "[raw] mut(container, blobName, cur => { if (!cur || cur.archivedAt",
      "[maintained] uploadJsonConditional)(container, CLASS_PREFIX + classId + \"",
      "[maintained] up(container, CLASS_PREFIX + classId + \".json\", classroom), ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", doc => { if",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => ",
      "[raw] mut(container, CLASS_PREFIX + classId + \".json\", current => "
    ],
    references: []
  },
  "functions/owner-classes.js": {
    calls: [
      "[maintained] uploadJsonConditional)(container, CLASS_PREFIX + classroom.c"
    ],
    references: [
      "return { student, fromClass: { ...fromClass, classId: fromId }, target: { ...target, classId: toClas",
      "return doc && String(doc.classId || id) === id && (await teacherOf(container, String(doc.ownerId || "
    ]
  },
  "functions/bagrut-build.js": {
    calls: [
      "[raw] storage.uploadJsonConditional(container, name, doc, null)) |",
      "[maintained] createOnly(CLASS_PREFIX + classId + \".json\", classDoc), { de",
      "[raw] createOnly(homeroomPointerName(classId), { schemaVersion: 1,",
      "[maintained] storage.deleteBlobConditional(container, CLASS_PREFIX + clas",
      "[raw] storage.deleteBlob(container, homeroomPointerName(classId));",
      "[raw] storage.mutateJsonWithRetry(container, CLASS_PREFIX + classI",
      "[raw] storage.mutateJsonWithRetry(container, CLASS_PREFIX + classI",
      "[raw] storage.mutateJsonWithRetry(container, CLASS_PREFIX + classI",
      "[raw] storage.deleteBlob(container, homeroomPointerName(classId));"
    ],
    references: []
  },
  "lib/shared-enrollment.js": {
    calls: [],
    references: []
  },
  "lib/teacher-transfer.js": {
    calls: [
      "[raw] mut(container, USER_PREFIX + s.userId + \".json\", cur => { if",
      "[raw] storage.uploadJsonConditional)(container, LEDGER_PREFIX + tr",
      "[raw] mut(container, teacherDirectStateName(teacherId, studentId),",
      "[raw] storage.uploadJsonConditional)(container, LEDGER_PREFIX + tr"
    ],
    references: [
      "return { ...cur, ownerId: to, profileRevision: Number(cur.profileRevision || 0) + 1, updatedAt: at }",
      "return [{ fromTeacher: from, toTeacher: to, classId: toClassId, fromSchool: previous.schoolId, toSch"
    ]
  },
  "lib/migrations/legacy-ownership.js": {
    calls: [
      "[raw] upload(container, ledgerName(ledger.migrationId), ledger, nu",
      "[raw] mut(container, c.path, fn)); await write(cur => { if (c.type",
      "[raw] mut(container, ledgerName(migrationId), cur => ({ ...cur, st",
      "[raw] mut(container, ledgerName(migrationId), cur => ({ ...cur, ..",
      "[maintained] upload(container, c.path, next, etag), { deps }); else await",
      "[raw] upload(container, c.path, next, etag); } catch (e) { if (sto",
      "[raw] mut(container, ledgerName(migrationId), cur => ({ ...cur, st"
    ],
    references: [
      "return { ...cur, ownerId: to, ownerHistory: [...history, { from: null, to, at, by: actor, reason: no",
      "return { ...cur, ownerId: to, legacyOwnershipMigrationId: migrationId, profileRevision: Number(cur.p",
      "delete next.ownerId;"
    ]
  }
};
/** Files that assign a reference field on an IN-MEMORY copy only (a view or a subject for a check) — nothing stored. */
const IN_MEMORY_VIEWS = {
  "functions/owner-handoff.js": "a hand-off ticket's ownerId (not a class document)",
  "functions/student-messages.js": "the messaging subject's ownerId",
  "functions/student-notifications.js": "the notification subject's ownerId",
  "lib/message-store.js": "a message view's classId",
  "lib/project-tracker/project-notices.js": "a notice subject's ownerId",
  "lib/saved-exam-access.js": "a saved exam's ownerId (not a class document)",
  "lib/student-classes.js": "a class subject's ownerId",
  "functions/student-submission.js": "the submitting student seen as a member of the assignment's class (a copy for the check)",
  "functions/teacher-achievement-feed.js": "the feed's class scope (a copy for the reply)",
  "lib/project-tracker/student-projects.js": "a project view's classId"
};
/**
 * Raw writes of a student or class document (outside a maintained call) that keep every reference — counted per file across the WHOLE
 * API, so a new raw write anywhere must be classified. Any file not listed must have none.
 */
const RAW_SITES = {
  "functions/manage-students.js": { sites: 4, why: "archive, active on / off, password reset, unarchive" },
  "functions/manage-classrooms.js": { sites: 13, why: "labels, lifecycle (archive and its withdrawal), type, lab mode, assistant, materials, tools, columns, roster; and the file's own uploadJson helper" },
  "functions/bagrut-build.js": { sites: 3, why: "the build marker dropped, an archive restored, the marker on a resumed build" },
  "lib/teacher-transfer.js": { sites: 1, why: "the class transfer's student loop (a student's ownerId stamp; not a class reference)" },
  "functions/owner-bagrut.js": { sites: 1, why: "a homeroom's «being built» marker removed" },
  "functions/platform-login.js": { sites: 1, why: "the student sign-in's session stamp" },
  "functions/qr-login.js": { sites: 1, why: "the QR sign-in's session stamp" },
  "functions/session-devices.js": { sites: 1, why: "a student device session revoked" },
  "functions/student-profile.js": { sites: 2, why: "the student's avatar and its achievement-sharing choice" },
  "lib/class-roster-index.js": { sites: 2, why: "the class's roster index (studentIds) synced and reconciled" }
};
/** Files that name a student or class document location and write, but only OTHER documents (their raw sites must stay 0). */
const OTHER_WRITES = {
  "functions/achievement-feed.js": "feed posts", "functions/assignment-results.js": "submissions", "functions/assignment-review.js": "submissions",
  "functions/class-gradebook.js": "gradebook documents", "functions/game-live-session-student.js": "live game sessions",
  "functions/game-live-session.js": "live game sessions", "functions/game-number-conversion.js": "game results",
  "functions/learning-training.js": "practice documents", "functions/manage-assignments.js": "assignments",
  "functions/manage-tutoring-lessons.js": "tutoring lessons", "functions/owner-volunteer.js": "volunteer centres and pointers",
  "functions/student-submission.js": "submissions", "functions/teacher-achievement-feed.js": "feed posts",
  "lib/assignment-notification-outbox.js": "the notification outbox", "lib/assignment-reminder-sweep.js": "reminder notices",
  "lib/assistant/assignment-similarity.js": "the assistant's similarity records", "lib/assistant/exam-lock.js": "the assistant's lock records",
  "lib/coding/official-grading.js": "grading jobs and submissions", "lib/deleted-student-identity.js": "the deleted student's identity records",
  "lib/member-index-reads.js": "the member index's read signal (H1-4: platform/member-index/reads-signal.json); it only READS student and class documents",
  "lib/message-read-state.js": "read markers", "lib/project-tracker/project-notices.js": "project notices",
  "lib/project-tracker/service.js": "project snapshots and progress", "lib/project-tracker/user-directory-cache.js": "nothing stored (a cache)",
  "lib/schools.js": "school documents", "lib/student-messaging-purge.js": "a deleted student's messaging data",
  "lib/tutoring-lesson-reminder.js": "lesson reminder notices"
};
const SELF = "lib/member-index.js";
const lines = file => source[file].split("\n");
const rawSitesOf = (files, file) => files[file].sites.filter(x => !x.maintained);
/** The census rules 4 and 5 over a source map → the offences (empty when every site is classified). */
function censusOffences(src) {
  const files = census(src), out = [];
  for (const file of Object.keys(files).filter(f => f !== SELF)) {
    const { namesLocation, writes } = files[file];
    if (namesLocation && writes && !MAINTAINED[file] && !RAW_SITES[file] && !OTHER_WRITES[file]) out.push(file + ": names a student or class document and writes; not classified");
    const raw = rawSitesOf(files, file).length, pinned = RAW_SITES[file] ? RAW_SITES[file].sites : 0;
    if (raw !== pinned) out.push(file + ": " + raw + " raw student / class document write(s), " + pinned + " listed");
  }
  return out;
}

/** Follow-up FU1: rule 6 over a source map → the offences (empty when every maintained writer's lists are exactly the pinned ones). */
function pinnedOffences(src) {
  const files = census(src), out = [];
  for (const [file, pinned] of Object.entries(PINNED_WRITES)) {
    const { calls, references } = files[file] || { calls: [], references: [] };
    if (JSON.stringify(calls) !== JSON.stringify(pinned.calls)) out.push(file + ": write calls differ from the pinned list");
    if (JSON.stringify(references) !== JSON.stringify(pinned.references)) out.push(file + ": reference assignments outside a maintained call differ from the pinned list");
  }
  return out;
}

describe("H1-3 — the writer inventory and its static guard", () => {
  it("every file that assigns a reference field is a maintained writer or a listed in-memory view", () => {
    const writers = Object.keys(source).filter(f => f !== "lib/member-index.js" && !f.startsWith("lib/index-safety/") && lines(f).some(l => REFERENCE_ASSIGNMENT.test(l)));
    const unclassified = writers.filter(f => !MAINTAINED[f] && !IN_MEMORY_VIEWS[f]);
    expect(unclassified).toEqual([]);
    for (const f of Object.keys(IN_MEMORY_VIEWS)) expect({ f, exists: f in source }).toEqual({ f, exists: true });
  });

  it("each maintained writer requires the library and makes the pinned number of maintained calls", () => {
    for (const [file, { calls }] of Object.entries(MAINTAINED)) {
      const text = source[file];
      expect({ file, requires: /require\("(\.\.\/|\.\/)+(lib\/)?member-index"\)/.test(text) }).toEqual({ file, requires: true });
      const made = (text.match(/memberIndex\.(mutateUser|createUser|deleteUser|mutateClass|createClass|deleteClass|writeClassConditional|writeUserConditional)\(/g) || []).length;
      expect({ file, made }).toEqual({ file, made: calls });
    }
  });

  it("a class document is built, and a student document is created or deleted, only inside a maintained call", () => {
    for (const file of Object.keys(source).filter(f => /buildNewClassroomDocument\(/.test(source[f]))) {
      if (file === "functions/manage-classrooms.js" && /^function buildNewClassroomDocument/m.test(source[file]) && (source[file].match(/buildNewClassroomDocument\(/g) || []).length === 2) {
        expect(source[file]).toMatch(/memberIndex\.createClass\(container, classId, classroom/);
        continue;
      }
      expect({ file, maintained: /memberIndex\.createClass\(/.test(source[file]) }).toEqual({ file, maintained: true });
    }
    const createdStudents = Object.keys(source).filter(f => /role:\s*"student",\s*$/m.test(source[f]) && /uploadJson/.test(source[f]));
    expect(createdStudents).toEqual(["functions/manage-students.js"]);
    expect(source["functions/manage-students.js"]).toMatch(/memberIndex\.createUser\(container, userId, student, \(\) => uploadJson\(/);
    const deletes = Object.keys(source).filter(f => f !== "lib/member-index.js" && lines(f).some(l => /(deleteIfExists|deleteBlobConditional|deleteBlob)\(/.test(l) && /(USER_PREFIX|CLASS_PREFIX)/.test(l)));
    for (const file of deletes) for (const l of lines(file).filter(x => /(deleteIfExists|deleteBlobConditional|deleteBlob)\(/.test(x) && /(USER_PREFIX|CLASS_PREFIX)/.test(x))) expect({ file, line: l.trim().slice(0, 80), maintained: /memberIndex\.delete(User|Class)\(/.test(l) }).toMatchObject({ maintained: true });
  });

  it("every file of the API that names a student or class document and writes is classified, and its raw writes are exactly the listed sites", () => {
    expect(censusOffences(source)).toEqual([]);
    for (const f of [...Object.keys(RAW_SITES), ...Object.keys(OTHER_WRITES)]) expect({ f, exists: f in source }).toEqual({ f, exists: true });
    for (const f of Object.keys(OTHER_WRITES)) expect({ f, maintained: !!MAINTAINED[f], raw: !!RAW_SITES[f] }).toEqual({ f, maintained: false, raw: false });
    // the census is not vacuous: it sees the maintained sites and the raw ones it pins
    const files = census(source);
    expect(Object.values(files).reduce((n, x) => n + x.sites.filter(s => s.maintained).length, 0)).toBeGreaterThanOrEqual(5);
    expect(Object.keys(files).filter(f => f !== SELF && files[f].namesLocation && files[f].writes).length).toBe(Object.keys(MAINTAINED).length + Object.keys(RAW_SITES).length - Object.keys(RAW_SITES).filter(f => MAINTAINED[f]).length + Object.keys(OTHER_WRITES).length);
  });

  it("6. (the H1-3 record's rule 7) inside each maintained writer, every write call and every reference assignment outside a maintained call is exactly the pinned list (FU1)", () => {
    expect(Object.keys(PINNED_WRITES).sort()).toEqual(Object.keys(MAINTAINED).sort());
    const files = census(source);
    for (const file of Object.keys(PINNED_WRITES)) {
      expect({ file, calls: files[file].calls }).toEqual({ file, calls: PINNED_WRITES[file].calls });
      expect({ file, references: files[file].references }).toEqual({ file, references: PINNED_WRITES[file].references });
    }
    expect(pinnedOffences(source)).toEqual([]);
    // not vacuous: the lists see maintained and raw calls, and the raw sites the census pins are among them
    const all = Object.values(PINNED_WRITES).flatMap(x => x.calls);
    expect(all.filter(c => c.startsWith("[maintained] ")).length).toBeGreaterThanOrEqual(5);
    expect(all.filter(c => c.startsWith("[raw] ")).length).toBeGreaterThan(Object.keys(MAINTAINED).reduce((n, f) => n + (RAW_SITES[f] ? RAW_SITES[f].sites : 0), 0));
  });

  // Follow-up FU1 (R2): two writes inside a MAINTAINED file that rules 1-5 cannot see — a write whose blob name arrives as a parameter, and a
  // reference change added to an existing raw write's mutator (census gap E). Rules 1-5 pass both; rule 6 fails both.
  const STUDENTS = "functions/manage-students.js";
  const KEPT_RAW = "await mutateJsonWithRetry(container, USER_PREFIX + student.userId + \".json\", cur => {\n";
  const GROWN = {
    "a new write whose name is a parameter": text => text + "\nasync function moveByName(container, name, to) {\n  await mutateJsonWithRetry(container, name, cur => ({ ...cur, classId: to }));\n}\n",
    "a reference change added to a kept raw write (gap E)": text => text.replace(KEPT_RAW, KEPT_RAW + "      cur.classId = to;\n")
  };
  for (const [form, grow] of Object.entries(GROWN)) {
    it("rule 6 catches " + form + " inside a maintained writer, which rules 1-5 miss", () => {
      const before = source[STUDENTS], after = grow(before);
      expect(after).not.toBe(before);
      const planted = { ...source, [STUDENTS]: after };
      // rules 1-5 (as before FU1): a maintained file is exempt from rule 1, its maintained calls are unchanged, its raw sites too
      expect((after.match(/memberIndex\.(mutateUser|createUser|deleteUser|mutateClass|createClass|deleteClass|writeClassConditional|writeUserConditional)\(/g) || []).length).toBe(MAINTAINED[STUDENTS].calls);
      expect(censusOffences(planted)).toEqual([]);
      expect(pinnedOffences(planted).filter(o => o.startsWith(STUDENTS + ": ")).length).toBeGreaterThan(0);
    });
  }

  it("the guard itself sees a planted unmaintained reference write (it is not vacuous)", () => {
    const planted = "await mutateJsonWithRetry(container, USER_PREFIX + id + \".json\", cur => { cur.classId = to; return cur; });";
    expect(REFERENCE_ASSIGNMENT.test(planted)).toBe(true);
    expect(REFERENCE_ASSIGNMENT.test("return { ...cur, sharedHistory: [...h, e] };")).toBe(true);
    expect(REFERENCE_ASSIGNMENT.test("return { ...cur, ownerId: to };")).toBe(true);
    expect(REFERENCE_ASSIGNMENT.test("if (cur.classId === to) return;")).toBe(false);
    expect(REFERENCE_ASSIGNMENT.test("const where = { classId: req.classId };")).toBe(false);   // a plain key, no spread: not a copy
  });

  // Review Fix 1 (independent review L2): the four forms the earlier guard missed, each written as a NEW file and as a new site in a file
  // whose writes are other documents. Each must be caught by the reference rule (1) AND by the census (4, 5).
  const BYPASS_FORMS = {
    "spread copy": "  await mut(container, USER_PREFIX + id + \".json\", cur => ({ ...cur, classId: dest }));",
    "bracket assignment": "  await mutateJsonWithRetry(container, USER_PREFIX + id + \".json\", cur => { cur[\"classId\"] = dest; return cur; });",
    "Object.assign": "  await storage.mutateJsonWithRetry(container, \"platform/users/\" + id + \".json\", cur => Object.assign(cur, { classId: dest }));",
    "class owner spread": "  await (deps.mutateJsonWithRetry || mutateJsonWithRetry)(container, CLASS_PREFIX + classId + \".json\", cls => ({ ...cls, ownerId: newOwner }));"
  };
  const newFile = body => [
    "const { mutateJsonWithRetry } = require(\"../lib/platform-storage\");",
    "const storage = require(\"../lib/platform-storage\");",
    "const USER_PREFIX = \"platform/users/\";",
    "const CLASS_PREFIX = \"platform/classes/\";",
    "const mut = mutateJsonWithRetry;",
    "async function moveSomewhere(container, id, classId, dest, newOwner, deps = {}) {",
    body,
    "}",
    "module.exports = { moveSomewhere };"
  ].join("\n");

  for (const [form, body] of Object.entries(BYPASS_FORMS)) {
    it("a NEW writer that bypasses the library with a " + form + " is caught (reference rule and census)", () => {
      expect(REFERENCE_ASSIGNMENT.test(body)).toBe(true);
      const planted = { ...source, "functions/new-writer.js": newFile(body) };
      const offences = censusOffences(planted);
      expect(offences).toContain("functions/new-writer.js: names a student or class document and writes; not classified");
      expect(offences).toContain("functions/new-writer.js: 1 raw student / class document write(s), 0 listed");
      // the same site added to an existing file whose writes are other documents, and to a file of listed reference-keeping writes
      for (const host of ["functions/manage-assignments.js", "lib/class-roster-index.js"]) {
        const grown = { ...source, [host]: source[host] + "\nconst USER_PREFIX = \"platform/users/\", CLASS_PREFIX = \"platform/classes/\", mut = mutateJsonWithRetry;\nasync function moveSomewhere(container, id, classId, dest, newOwner, deps = {}) {\n" + body + "\n}\n" };
        expect(censusOffences(grown).some(o => o.startsWith(host + ": "))).toBe(true);
      }
    });
  }

  it("a NEW writer that reaches the location through a shared constant (memberIndex.USER_PREFIX) or a name helper is caught", () => {
    const viaMember = "const memberIndex = require(\"../lib/member-index\");\nconst storage = require(\"../lib/platform-storage\");\nasync function f(container, id, dest) {\n  await storage.mutateJsonWithRetry(container, memberIndex.USER_PREFIX + id + \".json\", cur => ({ ...cur, classId: dest }));\n}\n";
    const viaHelper = "const { uploadJson } = require(\"../lib/platform-storage\");\nconst UP = \"platform/users/\";\nconst docName = id => UP + id + \".json\";\nasync function f(container, id, doc) {\n  const name = docName(id);\n  await uploadJson(container, name, doc);\n}\n";
    for (const text of [viaMember, viaHelper]) expect(censusOffences({ ...source, "lib/new-writer.js": text })).toContain("lib/new-writer.js: 1 raw student / class document write(s), 0 listed");
  });
});
