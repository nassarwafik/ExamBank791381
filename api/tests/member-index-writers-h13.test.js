// Phase H1-3 (docs/enterprise-h1-3-membership-index.md §4; H1-2 design record §13 item 7) — the WRITER INVENTORY and its STATIC GUARD.
// The index stays without false negatives only while EVERY write that can change what a student or class document references goes
// through the maintained writers of api/src/lib/member-index.js. This guard reads the API source and fails when:
//   1. a file assigns a reference field (a student's classId, sharedClasses, sharedHistory or transferHistory; a class's ownerId) and is
//      neither a maintained writer nor a listed in-memory view;
//   2. a maintained writer stops requiring the library, or has fewer maintained calls than its inventory pins;
//   3. a class document is built (buildNewClassroomDocument) or a student document is created or deleted outside a maintained call;
//   4. a raw write names a student or class document in a maintained writer at a site the inventory does not list as one that keeps
//      every reference.
// A new writer is classified HERE, deliberately; the guard is heuristic (it reads source text), so the behavioural tests of
// member-index-h13.test.js and member-index-handlers-h13.test.js are the proof, and this guard is the tripwire for a new site.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const API_SRC = fileURLToPath(new URL("../src/", import.meta.url));
const files = (dir => { const out = []; const walk = d => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (n.endsWith(".js") && !n.endsWith(".test.js")) out.push(p); } }; walk(dir); return out; })(API_SRC);
const rel = p => relative(API_SRC, p).split("\\").join("/");
const source = Object.fromEntries(files.map(p => [rel(p), readFileSync(p, "utf8")]));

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
/** Files that assign a reference field on an IN-MEMORY copy only (a view or a subject for a check) — nothing stored. */
const IN_MEMORY_VIEWS = {
  "functions/owner-handoff.js": "a hand-off ticket's ownerId (not a class document)",
  "functions/student-messages.js": "the messaging subject's ownerId",
  "functions/student-notifications.js": "the notification subject's ownerId",
  "lib/message-store.js": "a message view's classId",
  "lib/project-tracker/project-notices.js": "a notice subject's ownerId",
  "lib/saved-exam-access.js": "a saved exam's ownerId (not a class document)",
  "lib/student-classes.js": "a class subject's ownerId"
};
/**
 * Raw writes of a student or class document in a maintained writer that keep every reference (archive, active, password, the class's
 * labels, lifecycle, materials …) — counted per file, so a new raw write there must be classified.
 */
const KEPT_RAW_WRITES = {
  "functions/manage-students.js": 4,          // archive, active on / off, password reset, unarchive
  "functions/manage-classrooms.js": 10,        // labels, lifecycle, type, lab mode, assistant, materials, tools, columns, roster
  "functions/bagrut-build.js": 3,              // the build marker dropped, an archive restored, the marker on a resumed build
  "lib/teacher-transfer.js": 1,                // the class transfer's student loop (ownerId only)
  "lib/migrations/legacy-ownership.js": 0
};
// an object key (`sharedHistory: …`, never `x.sharedHistory:` of a ternary) or a property assignment (`.sharedHistory = …`)
const REFERENCE_ASSIGNMENT = /\.(classId|sharedClasses|transferHistory|sharedHistory|ownerId)\s*=[^=]|(?<![.\w])classId:\s*(to|toClassId|newClassId|targetClassId)\b|(?<![.\w])(sharedClasses|transferHistory|sharedHistory):|(?<![.\w])ownerId:\s*(to|accountId|owner\.accountId)\b|delete\s+\w+\.(ownerId|classId|sharedClasses|transferHistory|sharedHistory)\b/;
const RAW_DOC_WRITE = /(mutateJsonWithRetry|\bmut|uploadJsonConditional|uploadJson|\bup|\bupload|deleteBlobConditional|deleteBlob)\(\s*\w+\s*,\s*(USER_PREFIX|CLASS_PREFIX|studentBlobName|"platform\/users\/|"platform\/classes\/)/;
const stripComments = text => text.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map(l => l.replace(/(^|[^:"'`\\])\/\/.*$/, "$1")).join("\n");
const lines = file => stripComments(source[file]).split("\n");

describe("H1-3 — the writer inventory and its static guard", () => {
  it("every file that assigns a reference field is a maintained writer or a listed in-memory view", () => {
    const writers = Object.keys(source).filter(f => f !== "lib/member-index.js" && !f.startsWith("lib/index-safety/") && lines(f).some(l => REFERENCE_ASSIGNMENT.test(l)));
    const unclassified = writers.filter(f => !MAINTAINED[f] && !IN_MEMORY_VIEWS[f]);
    expect(unclassified).toEqual([]);
    for (const f of Object.keys(IN_MEMORY_VIEWS)) expect({ f, exists: f in source }).toEqual({ f, exists: true });
  });

  it("each maintained writer requires the library and makes the pinned number of maintained calls", () => {
    for (const [file, { calls }] of Object.entries(MAINTAINED)) {
      const text = stripComments(source[file]);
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

  it("raw writes of a student or class document in a maintained writer are only the listed reference-keeping sites", () => {
    for (const [file, kept] of Object.entries(KEPT_RAW_WRITES)) {
      const raw = lines(file).filter(l => RAW_DOC_WRITE.test(l) && !/memberIndex\./.test(l));
      expect({ file, raw: raw.length }).toEqual({ file, raw: kept });
    }
  });

  it("the guard itself sees a planted unmaintained reference write (it is not vacuous)", () => {
    const planted = "await mutateJsonWithRetry(container, USER_PREFIX + id + \".json\", cur => { cur.classId = to; return cur; });";
    expect(REFERENCE_ASSIGNMENT.test(planted)).toBe(true);
    expect(RAW_DOC_WRITE.test(planted)).toBe(true);
    expect(REFERENCE_ASSIGNMENT.test("return { ...cur, sharedHistory: [...h, e] };")).toBe(true);
    expect(REFERENCE_ASSIGNMENT.test("return { ...cur, ownerId: to };")).toBe(true);
    expect(REFERENCE_ASSIGNMENT.test("if (cur.classId === to) return;")).toBe(false);
  });
});
