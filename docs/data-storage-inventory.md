# Data storage inventory and logical ERD (reference)

This is a **reference of what the code stores today**, written from the code at `main` a37fd35b. It changes nothing: no new
storage, no migration, no new index. It exists because the only other descriptions are partial:

- `README.md` («Architecture») names four example paths.
- `docs/enterprise-three-tier-p0-blueprint.md` §6 is the P0 **proposal**. Several paths it proposes were never built, or were
  built differently (see §6 below). Read it for the reasoning, and this file for what exists.

Every relationship below cites the code that creates it. A line that is an inference, not a direct reading, is marked
**(assumption)**. When the code and this file disagree, the code wins; fix this file in the same PR that changes the code.

## 1. Containers

| Container | Holds | Written by |
|---|---|---|
| `bank` | every platform document (`platform/…`), the question bank (`sources/`, `index/`), saved exams (`exams/`, `templates/`), exam governance (`exam-governance/`), presets, smart simulations, mesh assets | the API (`api/src/lib/platform-storage.js`, one container constant `bank`) |
| `assets` | question images of the bank | written by `api/src/functions/build-bank-2025.js`, `bank-import-action.js`, `import-html-exam.js`; read by `question-image.js` and the classification routes |
| `raw` | uploaded import files and import state | written by `api/src/functions/import-upload.js`, `import-fetch-url.js`, `import-analyze.js`, `import-html-exam.js`, `build-bank-2025.js`; read by `inspect-html.js`, `storage-status.js` |

The bundled Exam Library (`api/src/data/exam-library/`) is part of the deployment, read from disk, never from storage
(`api/src/lib/exam-library-store.js:1-10`). Course content is in the repository too (`api/src/data/learning-content/`).

## 2. The isolation key is the teacher, not the school

- **Tenant = the teacher account.** A class carries `ownerId`; everything bound to a class (students, assignments,
  submissions, messages, projects, reports) follows the class (`api/src/lib/teacher-tenancy.js:7-11`, `canAccessDocument`).
- A student carries a copy of its home class's `ownerId` at creation (`api/src/functions/manage-students.js:458-460`). An
  assignment has **no** `ownerId`; its owner is its class's owner (`manage-assignments.js:85`, `:179`).
- **A school is presentation only** (name and logo): «it grants nothing, it is never an authority»
  (`api/src/lib/schools.js:9-18`). A teacher account carries `schoolId` (`api/src/lib/identity/teacher-accounts.js:220`).
  Since SK1 (H8-1, `docs/enterprise-school-key-stamp-sk1.md`) a class created from then on carries `schoolId` (its owning
  teacher's school, stamped once at creation) and a student created from then on carries its class's `schoolId`
  (`api/src/lib/school-stamp.js`). That stamp is a **record, not an authority**: nothing reads it to decide access, and classes
  and students created before SK1, assignments and submissions carry **no** school key. `organizationId` is a reserved constant `"default"`
  (`api/src/functions/owner-teachers.js:186`).
- Unowned (pre-tenancy) documents follow `LEGACY_DATA_OWNER` or stay shared, and are assigned only by the owner's ledgered
  decision (`api/src/lib/migrations/legacy-ownership.js`).

Consequence: separating two schools' data today means separating their teachers. A school-level isolation key is stamped on new
classes and students (SK1) but is not enforced anywhere yet (H8-3 observe and H8-5 enforce are later phases).

## 3. Logical ERD

Embedded entities (an attempt inside its submission, a shared enrolment inside the student) are drawn as entities because
they are first-class in the domain; their storage is the parent document. Optional ends (`o`) follow the code:

- a teacher account may have **no school** (`schoolId` null or absent, `api/src/lib/schools.js:18`);
- a teacher account may have **no access revision**. Then a managed (console) account resolves to no capabilities
  (`source: "unassigned"`), and the imported shared workspace `t_legacy` and `BUILDER_USERS` sessions resolve to the legacy full
  preset (`api/src/lib/access/resolver.js:29-40`, `api/src/lib/identity/teacher-accounts.js:217-218`);
- a class may have **no owner account**: a pre-tenancy class has no `ownerId`, and an `ownerId` may be a `BUILDER_USERS` subject
  rather than a stored account (`api/src/lib/teacher-tenancy.js:4-11`);
- a class is the homeroom of **at most one** Bagrut cohort: a create-only pointer per class (`api/src/lib/bagrut/cohorts.js:20-22`).

```mermaid
erDiagram
  SCHOOL |o--o{ TEACHER_ACCOUNT : "schoolId (display only, optional)"
  SCHOOL |o--o{ CLASS : "schoolId (stamped at creation since SK1, optional, not an authority)"
  TEACHER_ACCOUNT ||--o| ACCESS_REVISION : "accessRevisionId (current, optional)"
  ACCESS_REVISION |o--o| ACCESS_REVISION : "parentRevisionId"
  TEACHER_ACCOUNT ||--o| TEACHER_PROFILE : "sub"
  TEACHER_ACCOUNT |o--o{ CLASS : "class.ownerId (absent for legacy)"
  CLASS ||--o{ STUDENT : "student.classId (home)"
  STUDENT }o--o{ CLASS : "sharedClasses[] (owner-added)"
  STUDENT ||--|| STUDENT_AUTH : "auth name = sha256(identity)"
  CLASS ||--o{ ASSIGNMENT : "assignment.classId"
  CLASS ||--o| CLASS_ASSIGNMENT_INDEX : "published pointers"
  ASSIGNMENT }o--o| SAVED_EXAM : "sourceExamId (snapshot copied)"
  ASSIGNMENT }o--o| GOVERNANCE_REVISION : "source governed-revision"
  ASSIGNMENT }o--o| LIBRARY_ITEM : "source library itemId"
  SAVED_EXAM ||--o| GOVERNANCE_MANIFEST : "examId"
  GOVERNANCE_MANIFEST ||--o{ GOVERNANCE_REVISION : "revisions (create-only)"
  GOVERNANCE_MANIFEST ||--o{ GOVERNANCE_DECISION : "decisions / events (create-only)"
  ASSIGNMENT ||--o{ SUBMISSION : "assignmentId"
  STUDENT ||--o{ SUBMISSION : "studentId"
  SUBMISSION ||--o{ ATTEMPT : "attempts[] (embedded)"
  ATTEMPT ||--o{ CODING_GRADING_JOB : "jobId = hash(assignment, student, attempt, target, revision)"
  CLASS ||--o| GRADEBOOK : "scheme / entries / approvals"
  GRADEBOOK }o--o{ ASSIGNMENT : "parts read assignment results"
  BANK_SOURCE ||--o{ BANK_INDEX_ENTRY : "sourceId"
  TEACHER_ACCOUNT ||--o{ BANK_SOURCE : "ownerId (non-official)"
  TEACHER_ACCOUNT ||--o{ SAVED_EXAM : "ownerId"
  AUDIT_EVENT ||--o{ AUDIT_INDEX_POINTER : "per teacher (actor, forTeacher)"
  CLASS ||--o{ TRANSFER_RECORD : "class moved between teachers (record written last)"
  STUDENT ||--o{ MESSAGE : "direct / shared"
  CLASS ||--o{ MESSAGE : "announcements"
  CLASS ||--o{ NOTIFICATION_EVENT : "class stream"
  STUDENT ||--o{ NOTIFICATION_EVENT : "personal stream"
  STUDENT ||--o| LEARNING_PROGRESS : "studentId"
  CLASS ||--o{ TUTORING_LESSON : "classId"
  BAGRUT_COHORT |o--o{ CLASS : "homerooms (one cohort per class)"
```

### Evidence for each relationship

| Relationship | Code |
|---|---|
| school → teacher account | `api/src/lib/schools.js:9-18`, `api/src/lib/identity/teacher-accounts.js:220` |
| school → new class, class → new student (SK1 stamp) | `api/src/lib/school-stamp.js`, `api/src/functions/manage-classrooms.js` (`buildNewClassroomDocument`), `api/src/functions/manage-students.js` (`createStudentRecord`) |
| teacher account → current access revision; revision → parent | `api/src/lib/access/revisions.js:11-17`, `api/src/lib/access/resolver.js:33` |
| teacher → class (`ownerId`) | `api/src/functions/manage-classrooms.js:163-167`, `api/src/lib/teacher-tenancy.js:7-11` |
| class → student (home), owner copied | `api/src/functions/manage-students.js:458-460` |
| student ↔ shared class | `api/src/lib/shared-enrollment.js:8-12`, `:71`; `api/src/lib/class-membership.js` |
| student → auth document | `api/src/functions/manage-students.js:478`, `:496-520` |
| class → assignment | `api/src/functions/manage-assignments.js:179` |
| assignment → saved exam / governed revision / library item | `manage-assignments.js:179` (`sourceExamId`, `examSnapshot`), `:131-132`, `:113` |
| saved exam → governance | `api/src/lib/exam-governance.js:11-14`, `api/src/lib/exam-governance-model.js:33-39` |
| assignment + student → submission | `api/src/functions/student-submission.js:70` |
| submission → attempts (embedded) | `student-submission.js:289`, `:338` |
| attempt → coding grading job | `api/src/lib/coding/official-grading.js:10-13`, `:93`, `:101-102` |
| class → gradebook | `api/src/functions/class-gradebook.js:56-58`, `api/src/lib/gradebook/approval.js:1-11` |
| class → published-assignment index | `api/src/lib/class-assignment-index.js:1-3`, `:49` |
| bank source → index entries; owner stamp | `api/src/lib/bank-index-writes.js:1-17`, `api/src/lib/bank-tenancy.js:1-4` |
| saved exam → owner | `api/src/lib/saved-exam-access.js:21-35`, `:55-85` |
| audit event → per-teacher pointer | `api/src/lib/audit-log.js:9-15` |
| class → transfer record | `api/src/lib/teacher-transfer.js:13-27`, `:103-110` |
| messages, notifications | `api/src/lib/message-store.js:4-5`, `:43`; `api/src/lib/notification-events.js:10-12` |
| assignment → owed class notification (outbox) | `api/src/lib/assignment-notification-outbox.js` (record name, `recordAssignmentNotificationOwed`, `deliverAssignmentPublished`) |
| learning progress, tutoring lessons, bagrut cohorts | `api/src/lib/learning-progress.js:3`, `api/src/lib/tutoring-lessons.js:4`, `api/src/lib/bagrut/cohorts.js:8-20` |

## 4. Collections

Legend — **SoT**: source of truth. **CAS**: ETag compare-and-swap (`mutateJsonWithRetry`, at most 5 attempts, no delay
between them, `platform-storage.js:61`, `:117`). **create-only**: `If-None-Match: *` (`uploadJsonConditional(…, null)`,
`:97`). **overwrite**: unconditional `uploadJson`. **Isolation** is the key a request is checked against.

| Collection | Path | SoT | Isolation | Concurrency | Retention / deletion |
|---|---|---|---|---|---|
| Teacher account | `platform/accounts/teachers/<id>.json` | yes | owner only | create-only; CAS | never deleted by a teacher |
| Username reservation | `platform/accounts/usernames/<hash>.json` | yes (uniqueness) | — | create-only | — |
| Owner account, sessions | `platform/accounts/owners/`, `platform/sessions/owners/` | yes | owner | create-only; CAS | — |
| Access revision | `platform/access/revisions/<revisionId>.json` | yes | owner | create-only, immutable | kept (history) |
| School | `platform/schools/<sch_…>.json` | yes | owner | create-only; CAS | — |
| Class | `platform/classes/<classId>.json` | yes | `ownerId` | create-only with request key (D3), CAS | archive / graduate; no delete action (`manage-classrooms.js:680`) |
| Student (user) | `platform/users/<uuid>.json` | yes (membership) | `ownerId`, home `classId` | CAS | hard delete leaves submissions, without identity since PR-15 (§7) |
| Student auth | `platform/auth/<sha256(identity)>.json` | yes (login) | — | create-only, compensated | deleted with the student |
| Roster index | `classroom.studentIds` (in the class) | **no** — display count | — | CAS, repairable | — |
| Assignment | `platform/assignments/<uuid>.json` | yes (incl. `examSnapshot`) | class `ownerId` | create-only with request key (`docs/data-integrity-assignment-create.md`), a plain write without one (older clients); CAS + per-assignment lease for lifecycle | archive / purge |
| Published-assignment index | `platform/assignment-index/classes/<classId>.json`, `control.json` | **no** — pointers, trusted only when the control is authoritative and epochs match | class | CAS union | — |
| Assignment list cache | `platform/assignment-index/summary-cache.json` | **no** — ETag-verified | — | conditional, best effort | — |
| Submission (+ attempts, draft) | `platform/submissions/<assignmentId>/<studentId>.json` | yes (answers, grades) | class of the assignment | CAS; lease for state-creating writes; `submitKey`; `draftRevision` | stays after student delete |
| Assignment lock | `platform/locks/assignment-<id>.lock` | no data | — | blob lease 30 s | — |
| Coding grading job | `platform/coding-grading-jobs/<jobId>.json` | yes (delivery state) | — | CAS + delivery lease; hash-derived id | — |
| Gradebook | `platform/gradebooks/<classId>/{scheme,entries,approvals}.json` | yes (scheme, decisions, frozen approvals) | class | CAS, `revision` | — |
| Question bank | `sources/<id>.json`, `index/questions-index.json` | sources yes; index derived | `ownerId` (non-official) | CAS (B4); create with request key | — |
| Saved exam | `exams/<examId>.json`, `templates/<day>/…` | yes | `ownerId` | create-only / CAS (`baseEtag` optional) | — |
| Exam governance | `exam-governance/<examId>/{manifest,revisions/,revision-meta/,events/,decisions/}` | manifest + immutable revisions | saved exam owner / manifest creator | manifest CAS; the rest create-only | immutable |
| Teacher audit | `platform/audit/<ISO>-<rand>.json`, `platform/audit-index/<teacher>/…` | yes | actor / `forTeacher` | unique name, overwrite-free in practice | **≥ 400 days, never deleted** (D17) |
| Owner audit | `platform/owner-audit/…` | yes | owner | as above; strict for D14 | **≥ 400 days, never deleted** |
| Messages | `platform/messages/{direct,announcements,shared}/…` | yes | class / student | create-only sequence; edit by CAS | purge on student delete |
| Deleted student identity removal record | `platform/privacy/deleted-students/<studentId>.json` | yes (a removal still owed; no name, no identity number) | — | written before the core delete (failure refuses it); progress by CAS; claimed by deleting it (`deleted-student-identity.js`) | removed when the removal completes |
| Notifications | `platform/notifications/{class,student,read-state}/…` | yes | class / student | create-only sequence; read state CAS | — |
| Assignment notification outbox | `platform/assignment-notification-outbox/<classId>/<assignmentId>.json` | yes (a class notification still owed; identifiers only) | class (repaired only by the creating teacher, in their space) | create-only before the assignment; claim by CAS (30 s); removed ETag-conditionally once delivered or no longer owed (`assignment-notification-outbox.js`, `docs/data-integrity-assignment-notifications.md`) | removed when delivered / cancelled; an orphan after 10 min |
| Learning progress etc. | `platform/learning-{progress,practice,study,annotations}/<studentId>…` | yes | student → class | CAS | — |
| Class transfer record | `platform/transfers/<id>.json` | yes (record of a completed run) | owner | create-only, written **last** (`teacher-transfer.js:103-110`) | kept |
| Legacy ownership ledger | `platform/migrations/<id>.json` | yes (ledger) | owner | create-only, written **first**, completed at the end (`migrations/legacy-ownership.js:7-10`, `:170`) | kept |
| Throttles, locks | `platform/throttle/…`, `platform/locks/…` | operational | — | CAS / lease | — |

Other prefixes found in the code (projects, games, recognition, feed, push, reminders, tutoring, bagrut, volunteer, catalog,
`platform/system/…`) follow the same primitives; `grep -rhoE "[\"'\`]platform/[A-Za-z0-9_-]+" api/src | sort -u` lists 43
top-level `platform/` prefixes at a37fd35b, 44 at 57f7303e and 45 with `platform/assignment-notification-outbox` (Phase F2).

## 5. Write-consistency patterns (cross-document)

Blob storage has no multi-document transaction. Every cross-document operation is ordered so that an interruption leaves a
harmless, repairable state:

| Operation | Order | Interrupted state |
|---|---|---|
| Create student | auth create-only → user document; compensation deletes the auth (`manage-students.js:496-520`) | an orphan auth, reclaimed later |
| Change access | revision create-only → account CAS (`access/revisions.js:11-14`) | an unreferenced revision |
| Publish assignment | index pointer first → assignment document (`manage-assignments.js:183-187`) | a stale pointer, ignored by readers |
| Create assignment as published (its class notification) | index pointer → outbox record create-only → assignment create-only → claim the record (CAS) → re-check → class event → record removed → push (`manage-assignments.js` create, `assignment-notification-outbox.js`) | a pending or claimed record: delivered once by the retry with the same key or the teacher's next list (the class's stream is searched first); a record without an assignment is removed after 10 min (`docs/data-integrity-assignment-notifications.md`) |
| Governance step | decision / revision create-only → manifest CAS (`api/src/lib/exam-governance.js:11-14`, `:39-41`) | a discarded record |
| Start / submit attempt | per-assignment lease around state-creating writes (`assignment-lock.js`, `student-submission.js:146-149`) | lease expires in 30 s |
| Coding grading | plan inside the attempt CAS → job upsert → dispatch → callback re-derives authority (`official-grading.js:5-24`) | `retryable`, recovery sweep |
| Transfer a class | class CAS (with an `ownerHistory` entry) → each student CAS → transfer record last (`teacher-transfer.js:69-81`, `:83-101`, `:103-110`) | the class is with the new teacher, some students still carry the previous `ownerId`, and **no transfer record exists**; the previous teacher keeps seeing those students (a student's own `ownerId` decides first, `:13-14`) until the same transfer is run again, which resumes it (`:21-23`). A failure of single students inside a completed run is listed in the record (`failedStudentIds`) |
| Legacy ownership | ledger create-only first, then each change by CAS, then the ledger is completed (`migrations/legacy-ownership.js:7-12`, `apply` `:150-222`, ledger at `:170`); `undo` checks every document before writing back (`:236`, `:266`) | the ledger shows what applied; the same request key resumes it |

## 6. Where the P0 blueprint (§6) differs from the code

| Blueprint proposal | Today |
|---|---|
| `platform/owner-index/<sub>.json` per-teacher class index | not built; teacher routes list `platform/classes/` |
| `platform/audit-by-actor/…` | built as `platform/audit-index/<teacher>/…` (O4) |
| `platform/accounts/index.json` | not built |
| `platform/access/presets/…` in storage | presets are code (`api/src/lib/access/presets.js`) |
| `platform/access/revisions/<account>/<revId>.json` | flat `platform/access/revisions/<revisionId>.json` |
| `platform/catalog/bank-collections/`, `platform/assignment-library/` | not built; library items are bundled or under `platform/catalog/exam-library-*` |
| `organizationId` reserved | still the constant `"default"`; schools are display only (§2) |
| `platform/system/features.json` (§6.1) | not built |
| `platform/catalog/exam-library-collections/` (§6.1) | not built; only `platform/catalog/exam-library-items/`, `-audience`, `-imported` |
| §6.5 assignment fields `ownerId`, `origin`, `libraryRef { itemId, version }`, `sourceExamOwnerId` | not built; an assignment stores `source { kind, itemId, etag }` or `source { kind: "governed-revision", … }` (`manage-assignments.js:113`, `:131-132`) |
| §6.5 «origin teacher: the server reads the saved exam and never accepts a client snapshot» | not built: the server still accepts the exam copy sent by the browser (`manage-assignments.js:97`). Library items are assigned by reference only (P6-C), a governed exam's published revision replaces the sent copy (`:124-132`), and a restricted managed teacher gets `READY_ASSIGNMENTS_ONLY` (`:118-121`) |

## 7. Known structural limits (from the code; measurements in the cited documents)

- **Whole-prefix reads.** Several teacher routes list a whole prefix and filter in memory. Measured cold reads for one teacher
  grow linearly with every other teacher's data: the gradebook 58 / 108 / 258 downloads at 0 / 5 / 20 other teachers
  (`docs/read-cost-baseline-perf1.md`, guard `api/tests/read-cost-tenancy-noise-p1.test.js`, re-run at a37fd35b with the same
  numbers). Teacher Today still lists classes, users and submission folders on every request (`docs/read-cost-baseline-12e.md`).
- **Global single-blob documents** take every writer of their kind: `index/questions-index.json`,
  `platform/assignment-index/summary-cache.json`, `platform/system/access-control.json`. CAS retries five times without delay.
- **Assignment create had no request key** at a37fd35b: a retry after a lost response created a second copy in the same class
  (`manage-assignments.js:171`, `src/assignments/useAssignmentsController.ts:191-196`). Reproduced and fixed with the class-create
  pattern (`docs/data-integrity-assignment-create.md`); a client without a key still gets the old behaviour.
- **Personal data is denormalized.** The student document keeps the identity number (`code`, `identityNumber`). Submissions
  created before PR-15 copied it as `studentCode` with `studentName`; new submissions no longer do. Since PR-15 a hard delete
  removes both from the student's submissions, live game entries and feed events and keeps the marks, through a durable record
  `platform/privacy/deleted-students/<studentId>.json` (`docs/enterprise-pr15-deleted-student-data.md`). Students deleted before
  PR-15 are not migrated.
- **Backups** depend on Azure settings the owner turns on (`docs/operations-backup-restore.md`); the repository cannot tell
  whether they are on.
- **Protection inventory (DR1).** The prefixes the API writes, classified for restore (source of truth, regenerable or
  operational; criticality; writer; write mode), are data in `scripts/lib/restore-verify/inventory.mjs`. Two guards fail CI
  on a gap: a static scan of storage texts in `api/src` of the forms it reads (`scripts/storage-inventory.dr1.test.mjs`) and
  a check of every blob name the API tests write through the in-memory storage double
  (`scripts/test-setup/storage-names-guard.mjs`). Neither proves that every name the API can write is classified (a name
  joined at run time in an untested path escapes both). The restore verifier compares a restored copy with the original
  against the inventory (`docs/enterprise-dr1-restore-verifier.md`).
