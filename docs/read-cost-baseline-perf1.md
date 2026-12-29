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

**Update (phase MC1, PF-19):** the first two limitations are closed: the bound counts bytes (the larger of a text's UTF-8 size
and its size in memory), and a rotation of the signature releases the old slot (`docs/enterprise-mc1-cache-byte-bound.md`).
The third is unchanged.

## Phase A2 — «all classes» downloads only the teacher's own current classes' submissions

This phase closes the finding above. In the scope «all classes» (no class, no student requested),
`api/src/lib/teacher-analytics-core.js` used to download the submissions of every published, in-range assignment on the
platform and filter them out afterwards. It now downloads only the submissions of the published, in-range assignments of the
classes that the answer is built from: the teacher's **own** classes (the same tenancy rule, `canAccessDocument`) that are
**canonical-active** (the same lifecycle rule, `normalizeClassStatus`).

How it works:

- The class documents are read in the first stage of the global path, together with the assignments and the one listing of the
  submissions prefix. The read still goes through the same ETag-verified cache, and the prefix is still listed **once** per request.
- The class scope of the request is decided **once**, by `analyticsClassScope` (tenancy, the 404 of a foreign class, the canonical
  lifecycle). Its `inScope` predicate both chooses the submission folders to download and builds every figure (records, KPIs, trend,
  follow-up, class comparison). The download set and the answer therefore cannot disagree on which classes count.
- **No index is used.** The candidate set comes from the class and assignment documents of this request. The single listing of
  `platform/submissions/` is the storage itself, not an index. Nothing is kept between requests: no scope, no candidate set,
  no answer.
- Unchanged: the one whole-prefix listing and its order (the download list is a subsequence of it, so last-write-wins on duplicate
  keys is unchanged), the R28 rule that a name with no assignment folder is still downloaded, the 404-is-missing and
  first-failure-rejects semantics, the read concurrency, the class and student scopes (8E-3), and the explicit archived class
  (a historical view, read through the class path as before).

### Measured (synthetic school, exact counts)

The method and the synthetic school are those of Phase A: classes of 30 students, three teachers in turn, every eleventh class
archived, 8 assignments per class of which 6 are published. The data, the listing order and the clock are fixed, and every request
uses its own storage client. «Requests» = listing pages (at most 5 000 names per page) + downloads. Measured teacher: `teacher-one`.

| Students | Scope «all classes» | Submissions downloaded per request, before → after | Of the «before»: other teachers' / own archived class | Requests per warm request, before → after | KiB downloaded per warm request, before → after |
|---:|---|---:|---|---:|---:|
| 30 | teacher-one | 150 → 150 | 0 / 0 | 154 → 154 | 449 → 449 |
| 30 | teacher-two (no class at this size) | 150 → 0 | 150 / 0 | 154 → 4 | 449 → 0 |
| 150 | teacher-one | 777 → 311 | 466 / 0 | 781 → 315 | 2 391 → 945 |
| 500 | teacher-one | 2 533 → 920 | 1 613 / 0 | 2 537 → 924 | 7 869 → 2 862 |
| 500 | teacher-three | 2 533 → 600 | 1 780 / 153 | 2 537 → 604 | 7 869 → 1 847 |
| 1 000 | teacher-one | 5 120 → 1 689 | 3 379 / 52 | 5 125 → 1 694 | 15 909 → 5 269 |
| 1 000 | teacher-two | 5 120 → 1 533 | 3 432 / 155 | 5 125 → 1 538 | 15 909 → 4 745 |
| 1 000 | teacher-one, date range | 2 545 → 827 | 1 693 / 25 | 2 550 → 832 | 7 906 → 2 605 |
| 1 000 | single-tenant mode (no tenant) | 5 120 → 4 759 | — / 361 | 5 125 → 4 764 | 15 909 → 14 805 |

After the change, the submissions downloaded are exactly the teacher's own current ones in every row (0 other teachers', 0 archived
class's, 0 unparseable). On a cold instance the class, user and assignment documents add the same downloads as before
(1 309 at 1 000 students): cold totals 6 429 → 2 998 for teacher-one at 1 000. The listings are unchanged: 4 per request, and 5
listing pages at 1 000 students. The listed names are unchanged too (6 808 submission names at 1 000), because the submission
listing still covers the whole prefix (see the limits below). The class and student scopes are unchanged.

### Time and memory (secondary evidence)

These were measured on a shared 4-core host (load average 0.3–1.0 during the runs) with the benchmark kept outside the repository.
*Compute* = zero simulated storage latency (the CPU of the analytics, the parsing and the mock). *Modeled* = 15 ms per listing page and
4 ms per download at the library's read concurrency of 8. This is a **model**, not Azure. Each cell gives the median and p95 in ms.
There were 15–30 compute repetitions and 7 modeled ones, so p99 is the slowest run of the sample and is not quoted. Medians under
about 10 ms, or differences under about 5 %, are noise.

| Students | «All classes», teacher-one | Compute before → after | Modeled before → after |
|---:|---|---:|---:|
| 150 | cold | 17.8 / 27.0 → 10.6 / 17.5 | 461 / 469 → 215 / 218 |
| 150 | warm | 17.8 / 21.0 → 7.8 / 10.9 | 438 / 446 → 187 / 194 |
| 500 | cold | 68.5 / 83.9 → 34.9 / 39.2 | 1 466 / 1 476 → 604 / 613 |
| 500 | warm | 53.8 / 61.3 → 24.6 / 28.0 | 1 381 / 1 384 → 520 / 526 |
| 1 000 | cold | 122 / 155 → 74 / 113 | 2 947 / 2 960 → 1 117 / 1 127 |
| 1 000 | warm | 95 / 112 → 51 / 58 | 2 809 / 2 829 → 969 / 979 |

At 30 students (one class, the measured teacher's) nothing changes. The class and student scopes are unchanged within noise at
every size, and their download counts are identical. Ten simultaneous mixed requests (three teachers, every scope) at 1 000 students:
cold 34 127 → 16 508 downloads, modeled batch 3 333 → 1 399 ms; warm 26 222 → 8 603 downloads, 3 151 → 1 183 ms. Ten simultaneous
cold «all classes» requests at 1 000: modeled batch median 3 588 / 3 586 → 1 529 / 1 454 ms (two rounds, 9 repetitions each). Every
concurrent answer equals the sequential answer (0 mismatches). Peak heap during one cold «all classes» request at 1 000 students:
20.0 → 14.4 MB (warm 17.7 → 13.6 MB). Memory retained by the cache is unchanged (same 1 309 documents, 1.33 MB UTF-8), because
submissions are not cached.

### Parity rule

The answer is deep-equal to the pre-A2 pipeline (test seam `scopedGlobalReads: false`) and to the full scan (every listed
submission downloaded) for every scope. `api/tests/analytics-global-scope-reads-a2.test.js` checks this for 10 scopes through 18 kinds
of change: class archived (both archived forms) and restored, class transferred and transferred back, a legacy unowned class
assigned, an assignment unpublished, published or moved between teachers' classes, submissions added or regraded, a membership
removed, a student moved, a class deleted. At each step the downloaded names of the global scopes equal an independent oracle
computed from the stored documents. The benchmark answers (SHA-256 under a fixed clock) are identical before and after: 7 queries ×
4 sizes, cold and warm. In a 35-step change scenario with 13 queries, at 150, 500 and 1 000 students, 447 of 455 answers are
byte-identical. All 8 differences are the out-of-scope storage failures described below (HTTP 500 before; after, the same answer as
once the failure is cleared).

The only differences are deliberate and safer:

- **A storage failure on a submission outside the scope** (another teacher's class, an archived class) no longer fails the request
  (HTTP 500 before), because that blob is no longer read. A failure on an in-scope submission, a failing listing or a failing class
  read still fails the request. The class read fails before any submission is downloaded.
- **Hand-edited data only:** a blob stored under another teacher's (or an archived class's) assignment folder, whose document claims
  one of this teacher's assignments, is no longer read. No writer of the platform produces such a blob, because every submission is
  stored at `platform/submissions/{its assignmentId}/{studentId}.json`. The R28 rule already treats the name as a prefilter. A2
  applies it to the narrower set. The test pins the answer as equal to the full scan of the store without that blob.

### Tenancy bound

A teacher's «all classes» request downloads **no** submission of another teacher's class. It downloads a submission outside its own
current classes only when the blob name has no assignment folder (unparseable, kept by the R28 over-inclusion rule). No writer
produces such a name, and in the synthetic school there are none. The legacy unowned classes are visible to every teacher
that is not an owner-created account (owner decision D7). Their submissions are read by each such teacher exactly as their figures
were already shown.

### Limits

- **The submission listing still covers the whole prefix.** Each «all classes» request still lists every submission name on the
  platform (names only, no document). At 1 000 synthetic students this is 6 808 names in 2 pages. The listing grows with the
  platform, not with the teacher. Listing only the teacher's candidate folders (as the class scope does since 8E-3) would make it
  bounded, at the cost of one listing per candidate assignment (66 at 1 000 students for teacher-one) and of the flat-name rule.
  This is a separate decision with its own proof.
- In the global scope the class documents are now read in the first stage, before the submission downloads start. With a warm cache
  this read is a listing only. Cold, it overlaps the assignment read and the submission listing. The time tables above include it.
- Per-instance cache, freshness window and the limits of the shared cache: unchanged from Phase A.

## Phase H1-1 — the seven teacher reads of every user document through the ETag-verified cache

Design record: `docs/enterprise-h1-1-teacher-reads-cache.md` (part of PF-06, owner decision ق8). Assignment results and its reminders,
assignment progress and item analysis read the user documents (and progress its class documents) through the shared ETag-verified
cache, with `listJsonCached` (`api/src/lib/classes-students-read-cache.js`): listJson's exact contract, the same cache and bound as the
roster. Progress and the roster also read their published-assignment scan (taken when the per-class index is not authoritative)
through it. The user documents stay the authority of membership (`class-membership.js`); every request still lists the prefix.

Guard: `api/tests/read-cost-teacher-reads-h11.test.js` (`H11_PRINT=<file>` writes the table). Teacher A: one class of 10 students, one
published assignment, 9 submissions, and a moved student with a result there; each other teacher: 10 students, 1 assignment, 10
submissions. Downloads per request:

| Route (teacher A) | Warm at 10 / 100 / 500 other users, before | After | Cold at 10 / 100 / 500 (unchanged) | Listings (unchanged) |
|---|---|---|---|---:|
| `GET /api/assignment-results` | 34 / 124 / 524 | 13 / 13 / 13 | 34 / 124 / 524 | 1 |
| `POST /api/assignment-results` `remindStudents` | 35 / 125 / 525 | 14 / 14 / 14 | 34 / 124 / 524 | 2 |
| `GET /api/assignment-progress` | 37 / 145 / 625 | 11 / 11 / 11 | 37 / 145 / 625 | 4 |
| `GET /api/manage-students?classId=…` | 7 / 16 / 56 | 5 / 5 / 5 | 39 / 147 / 627 | 5 |
| `GET /api/assignment-item-analysis` | 33 / 123 / 523 | 12 / 12 / 12 | 33 / 123 / 523 | 1 |
| `POST /api/manage-classrooms` `archive` (+ `unarchive`) | 4 / 4 / 4 | 4 / 4 / 4 | 36 / 135 / 575 | 6 |
| `POST /api/manage-classrooms` `reconcileRoster` | 3 / 3 / 3 | 3 / 3 / 3 | 24 / 114 / 514 | 1 |

A warm open is now constant in the number of other teachers on all seven routes (0 user documents downloaded again). None of
these routes makes a properties (HEAD) read, cold or warm (counted apart by `tests/helpers/read-cost.js` since H4-3; the guard
asserts 0); the figures were measured again after merging H4-3 (#1072) and are unchanged. The cold term
(+1 per other user) and the whole-prefix listing remain: H1-3 / H1-4 (the member index, the owner's decision) remove them. Answers are
byte-identical to the uncached read (SHA-256), cold, warm and after every change the guard makes.
