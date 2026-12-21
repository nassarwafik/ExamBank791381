# Read-cost baseline: one teacher's reads versus everyone's data (PERF-1)

Phase 12E-A measured the three hottest read paths and 12E-B gave two of them a per-class index (`read-cost-baseline-12e.md`).
PERF-1 measures the next tier: routes a teacher opens many times a day that still **list a whole prefix and download every
document in it**, then keep the teacher's own. Nothing in this phase changes code, storage, response shapes or behaviour.

Guard: `api/tests/read-cost-tenancy-noise-p1.test.js` (real handlers, real in-memory container, `tests/helpers/read-cost.js`).
It is a **BASELINE**: it pins today's scaling on purpose. A phase that adds class-scoped reads for these routes replaces those
expectations together with that change and its proof. `PERF1_PRINT=1` prints the table below.

## What was measured

Teacher A: one class, 10 students, 4 published assignments, every submission present, a gradebook scheme over the 4 assignments.
Each **other** teacher has the same shape: 1 class, 10 students, 4 assignments, 40 submissions. The body of teacher A is checked
identical for 0, 5 and 20 other teachers (tenancy holds; nothing of another teacher appears). Cold is a new instance (empty
ETag-verified document cache); warm is the next request on the same instance.

| Route (teacher A) | Whole prefixes downloaded | Cold reads, 0 / 5 / 20 other teachers | Added per other teacher | Warm reads at 20 |
|---|---|---|---|---|
| `GET /api/class-gradebook?classId=…` («سجل العلامات») | users | 58 / 108 / 258 | +10 (their students) | 8 |
| `GET /api/class-gradebook?…&resource=sources` | assignments | 5 / 25 / 85 | +4 (their assignments) | 1 |
| `GET /api/reports?type=class` | users, assignments | 56 / 126 / 336 | +14 | 2 |
| `GET /api/reports?type=overview` | users, classes, assignments | 55 / 130 / 355 | +15 | 0 |

Other teachers' submissions are never downloaded by these four routes (only teacher A's own submission folders are listed and
read), and the number of listings does not grow. The growth is linear: 5 teachers add exactly a quarter of what 20 add.

**Formula (cold, these routes):** `downloads = own documents + U_other·[users scanned] + C_other·[classes scanned] + A_other·[assignments scanned]`.

## What it means at school scale

Illustration only, not a measurement of production: 30 teachers × 150 students and 40 assignments a year each is 4 500 user
documents and 1 200 assignment documents a year; the assignments accumulate across years. On a cold instance, one gradebook open
downloads all 4 500 user documents, and one reports overview downloads every user, class and assignment ever stored. A warm
instance avoids the downloads (the cache verifies each ETag against the listing), but still lists every prefix on every request.
The cache holds at most 20 000 documents / 32 MB per storage account (`api/src/lib/etag-doc-cache.js`). Beyond that it evicts,
and warm requests turn cold again.

## Other whole-platform scans found by reading the code (not measured here)

| Where | What it reads on each request |
|---|---|
| `api/src/functions/manage-students.js` (student list with assignments) | every assignment document and a listing of **every submission name** on the platform |
| `api/src/lib/pending-grading.js` («بانتظار التصحيح») | every assignment document and a listing of every submission name |
| `api/src/lib/teacher-analytics-core.js` | every assignment, class and user document, and every submission name |
| `api/src/functions/assignment-results.js`, `assignment-item-analysis.js` | every user document, to build one class's roster |
| `api/src/functions/reports.js` `type=filters`, `teacher-achievement-feed.js`, `project-tracker.js` | every class document |

A submission-name listing returns at most 5 000 names per page, so it costs one round trip per 5 000 submissions on the
platform, and it grows with every school year that stays in storage.

## Recommended follow-up (each is its own reviewed phase)

1. **Before any code: confirm the 12E-B index is AUTHORITATIVE in production.** Until the owner activates it
   (`assignment-index-control`, `read-cost-baseline-12e.md` §"Phase 12E-B AFTER"), the student dashboard and teacher Today still
   scan every assignment.
2. **A membership-safe roster read per class.** This removes the largest term, users: +10 reads per other teacher in this
   fixture, and the whole student body in production. The existing roster index (`classroom.studentIds`,
   `api/src/lib/class-roster-index.js`) **cannot** be used as it is. By its own rule it is a display cache that never decides
   membership; the user documents decide. A design that keeps the user documents authoritative but reads only the candidates is
   needed, for example the index ids downloaded by name, each still checked with `isStudentClassMember`, plus a reconciliation for
   students the index misses. Any design here is reviewed against the tenancy and identity rules of `AGENTS.md` §10.
3. **Assignments by class for teacher views.** The 12E-B index carries published ids only. Gradebook sources and reports also need
   closed assignments, so they need either an index of every reportable status or a per-teacher listing. That is a design decision
   for the owner, because reportability is grading semantics.
4. **Submission folders instead of the global submission listing** in `manage-students` and `pending-grading`: list
   `platform/submissions/<assignmentId>/` for the teacher's own assignments only.

Each step must keep tenancy, fail closed on an unreadable or untrusted index (as 12E-B does), and replace the matching BASELINE
expectation in the guard with the new measured formula.

## Phase A — teacher analytics through the ETag-verified cache

`api/src/lib/teacher-analytics-core.js` (the teacher's «لوحة المتابعة», the owner's view of a teacher's dashboard and the AI
insight) now reads the class, user and assignment documents through the same ETag-verified document cache as the roster, the
Reports Center and the gradebook (`classes-students-read-cache.js` → `etag-doc-cache.js`). Every request still **lists** the class
and user prefixes, and the assignment prefix whenever the teacher may see assignments (without that access it is not listed or
read at all, as before); a document is reused only when the listing reports, right now, the ETag of the copy kept. A blob listed without an ETag
is always downloaded, and a storage error fails the request (a kept copy is never served in its place). The cache keeps raw stored
documents, keyed by storage URL and blob name, never by teacher. Tenancy, membership and scope run on every request as before. No
answer is cached. The submission reads (R28 / 8E-3) are **unchanged**.

Measured on a synthetic school (classes of 30 students, a third of them the measured teacher's, 8 assignments per class of which 6
published, ~85 % submissions; fixed data, order and clock; one storage client per request). Downloads per request:

| Students | Scope | Before (cold = warm) | After, cold | After, warm | Of which classes + users + assignments, warm |
|---:|---|---:|---:|---:|---|
| 30 | one class | 192 | 192 | 150 | 42 → 0 |
| 150 | one class | 358 | 358 | 160 | 198 → 0 |
| 500 | one class | 814 | 814 | 158 | 656 → 0 |
| 1 000 | one class | 1 463 | 1 463 | 154 | 1 309 → 0 |
| 1 000 | one student | 1 315 | 1 315 | 6 | 1 309 → 0 |
| 1 000 | all the teacher's classes | 6 429 | 6 429 | 5 120 | 1 309 → 0 |

The listings per request are unchanged (3 to 9). `api/tests/analytics-read-cache-pa.test.js` checks that the answers equal the
pre-phase read (deep equality, `generatedAt` aside), cold and warm, through every change it makes. Byte-identical answers (SHA-256 of
the whole answer under a fixed clock, every size and scope above, and 226 of 250 answers of a 25-step change scenario) were shown by
the phase's benchmark, which is kept outside the repository. The answers differ in two cases only, both expected:

- a document that changes or is deleted between the listing and its read: the answer is then the state the listing reported
  (before the change) or the state after it, never another, and the next request is exact;
- a failing download of a document that did **not** change: the pre-phase read downloads it and fails (HTTP 500); the cached read
  does not need that download and answers correctly. A failing download of a **changed** document, or a failing listing, still
  fails the request exactly as before.

**What remains (not changed here; its own phase):** in the scope «all classes», the submission candidates are every **published
assignment on the platform**, not the teacher's own classes. At 1 000 students the measured teacher (12 of 34 classes, 11 of them
current) downloads 5 120 submissions on every request; 3 431 of them (67 %) are outside the teacher's current classes and are
filtered out afterwards: 3 379 (66 %) belong to other teachers' classes and 52 to the teacher's own archived class. Narrowing
the candidates to the teacher's accessible, current classes changes the submission read path. It needs its own equivalence proof,
like R28 / 8E-3.

**Known limitations of the shared cache (before this phase, unchanged by it):** the size bound counts JavaScript characters, not
bytes, so Arabic text can take up to about 64 MB per storage URL; a connection string with a shared access signature (SAS) puts
the signature in the storage URL, so each rotation leaves an old slot that is never released; the kept user documents hold every
field of the stored user document, as they already did for the student-management routes.
