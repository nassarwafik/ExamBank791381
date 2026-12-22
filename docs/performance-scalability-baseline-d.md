# Scalability baseline: the student exam path and the teacher's class reads (Phase D)

Phase D records a **local, reproducible baseline** of how the student exam path and the teacher's heaviest class reads behave as a
class and the platform grow, so that later phases can be measured against the same numbers. Nothing in this phase changes code,
storage, response shapes or behaviour. Everything was measured in-process on synthetic data (tier 1 of `AGENTS.md` §11): no
production, no Azure resource, no PR preview of this content, no load against any live service.

- Measured at `421123a7` (main after #968). Main then moved to `9b652ba4` (#969, teacher analytics through the document cache) and
  `57f7303e` (#970, idempotent assignment creation). Their API changes are `teacher-analytics-core.js`, `manage-assignments.js` and
  the new `assignment-create-key.js`; none of the five handlers measured here loads any of them (checked by module resolution), and
  assignment creation is not part of any measured path (the fixtures seed assignments directly), so every number below holds for
  `57f7303e` as well. The count guard (below) runs on that head.
- Teacher analytics is deliberately **not** re-measured here (see `read-cost-baseline-perf1.md`, Phase A section).
- Guard: `api/tests/exam-path-storage-counts-d.test.js` pins the per-request storage counts of the student exam path for 1 and
  10 concurrent students (and 10 with five other teachers' data): downloads and writes by prefix, the total number of writes (no
  write outside the counted prefixes) and zero deletes, plus answer integrity. It is a **BASELINE** in the same sense as PERF-1: a phase that
  changes the cost of this path replaces those expectations together with its change and proof.

## Method

**Handlers.** The real Azure Functions handlers are called in-process: `student-assignment.js` (the exam document),
`student-submission.js` (state, `startAttempt`, `saveDraft`, `submit`), and for the teacher `manage-students.js`
(`GET /api/students?classId=…&includeArchived=1`, the class roster as the client opens it), `assignment-results.js`
(`GET /api/assignment-results?assignmentId=…`, the submissions list of one assignment) and `assignment-progress.js`
(`GET /api/assignment-progress`, the assignments page). The real grading, the real per-assignment lock
(`api/src/lib/assignment-lock.js`) and the real medal sync run. Stubbed only: the token check (`requireStudentAuth` /
`requireBuilderAuth`) and the capability grants.

**Storage.** The repository's in-memory container (`api/tests/fixtures/memory-container.js`, ETag-conditional writes with Azure's
409 / 412 semantics) with every operation counted and attributed to the request that issued it. Counts (downloads, listings,
writes, 409 / 412 conflicts, bytes) are **deterministic** and are the primary evidence: every count below was identical in all
repetitions and at every class size.

**Data.** Teacher A: one class of N students, one published timed exam (60 minutes, one attempt, 20 questions: 10 multiple choice,
5 short answer, 5 table fill; the assignment document is 14 305 bytes of JSON as stored) and, for the teacher reads, 4 published
assignments with a finished submission of every student. Each **other** teacher has the same shape (N students, 4 assignments, all
submitted; 10 students on the student-path runs). Even-numbered students submit an all-correct exam (auto-graded and finalized,
so the medal path runs); odd-numbered students submit free text (held for the teacher's review).

**Flow per student**, every step issued by all N students at the same moment (the worst case: the whole class presses «ابدأ» at
the bell): open the exam (exam document + state), `startAttempt`, the exam body after start, read the draft, three autosaves
(7, 14, then 20 answers, each with `expectedDraftRevision` and the attempt identity), `submit` with a `submitKey` and one answer
changed since the last save.

**Hard checks (not metrics).** After every run: every acknowledged save is exactly the stored draft (no lost save); every student
has exactly one attempt, numbered 1, no attempt left open; the stored answers equal what was sent; no other submission document
was created or changed. Teacher reads: identical bodies cold and warm, identical for 0 / 5 / 20 other teachers, nothing of another
teacher in the body.

**Timings** are secondary: local, on a shared 4-core host, Node 22, each batch repeated 5 times with the 1-minute load average
recorded; medians with their range. They are not production latencies.

**Two models** (the in-memory fixture differs from Azure in two ways that matter at scale; both are labelled MODEL wherever used):

1. *Latency.* The fixture answers in microseconds. A fixed delay before every storage call (5, 10 or 20 ms, plus 0–5 ms seeded
   jitter) gives operations the time to interleave as they would against Blob Storage.
2. *Lease.* The fixture's lease **queues** waiters (FIFO). An Azure blob lease **refuses** a second holder at once
   (409 `LeaseAlreadyPresent`); `withAssignmentLock` then retries with exponential backoff, not capped (8 lease attempts, 7 sleeps
   of 60 ms × 2^i plus 0–60 ms jitter: 7 620–8 040 ms of sleep, about 7.8–8.2 s with the lease calls), then throws its busy error.
   `student-submission.js` turns that error into a 503 whose text is `CONFLICT_MESSAGE` (defined at its line 37):
   «حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.». The client shows the server's Arabic text as it is
   (`src/userFacingErrors.ts`) and does not retry the start by itself. The Azure-like model reproduces the refusal; the FIFO model is
   the ideal queue for comparison. A student who gets a 503 is modelled as pressing again after 500 ms
   (at most 5 times).

## 1. Student exam path: storage cost per request (deterministic)

| Step | Downloads (of which 404) | Listings | Writes | Read per request | Written per request |
|---|---|---|---|---|---|
| Open: exam document before start (`GET student-assignment`) | 4 (1) | 0 | 0 | 14.4 kB (user + class + assignment; KiB) | – |
| Open: state (`GET student-submission`) | 4 (1) | 0 | 0 | 14.4 kB | – |
| `startAttempt` | 8 (2) | 0 | 2 | 28.7 kB | 0.5 kB |
| Exam body after start (`GET student-assignment`) | 4 | 0 | 0 | 14.9 kB | – |
| Read the draft (`GET student-submission`) | 4 | 0 | 0 | 14.9 kB | – |
| `saveDraft` | 6 | 0 | 1 | 30.5 kB | 1.6 kB |
| `submit`, auto-graded and finalized | 8 (1) | 0 | 2 | 42.1 kB | 9.9 kB |
| `submit`, held for the teacher's review | 6 | 0 | 1 | 32.7 kB | 9.7 kB |

By prefix: every request reads the student's user document and class document once and the assignment document once; inside its
compare-and-set write, `startAttempt`, `saveDraft` and `submit` read the submission and **the assignment again** (the "still
published" re-check, Roadmap #7), and `startAttempt` reads the class twice more (the QA2-8 archive re-check, inside the write and
after it). `startAttempt` also tries to create the lock blob on every call (create-only; it answers 409 after the first start of
the assignment, 49 of 50 starts at N = 50). A finalized submit adds the medal sync (one submission re-read, one feed read, one feed
write).

**What scales and what does not.** No step lists a prefix, and the counts are the same per request for 1, 5, 10, 25 and 50
concurrent students and with 20 other teachers' classes, assignments and submissions in storage (5 repetitions each, identical).
The cost of the exam path is O(1) per request in class size and in platform size. Its only shared object is the assignment
(document read, lock blob leased).

**Read amplification.** A save reads 30.5 kB to write 1.6 kB: two of its six downloads are the whole assignment document with its
exam snapshot. This scales with the exam's size, not with the class.

## 2. Student exam path under concurrency

### 2a. Fixture as it is (no latency, FIFO lease), N students at once

| Students | Load avg | Whole flow, median [range] | `startAttempt` p50 / p95 | `saveDraft` p50 / p95 | `submit` p50 / p95 (final ; review) | 503 | Lost saves | Integrity problems |
|---|---|---|---|---|---|---|---|---|
| 1 | 2.46 | 7 ms [4.8–21.0] | 0.7 / 0.7 ms | 0.7 / 0.7 ms | 2.1 ms | 0 | 0 | 0 |
| 5 | 2.46 | 21 ms [14.5–23.5] | 1.4 / 1.6 | 1.9 / 2.4 | 4.1 ; 3.7 | 0 | 0 | 0 |
| 10 | 2.46 | 34 ms [32.5–36.2] | 2.8 / 3.8 | 3.6 / 4.0 | 8.1 ; 7.5 | 0 | 0 | 0 |
| 25 | 2.46 | 71 ms [52.0–79.8] | 6.1 / 8.1 | 8.0 / 9.2 | 19.1 ; 17.8 | 0 | 0 | 0 |
| 50 | 2.46 | 107 ms [103.5–148.8] | 9.7 / 13.0 | 13.2 / 13.5 | 27.9 ; 24.2 | 0 | 0 | 0 |

With 20 other teachers in storage (N = 1 / 10 / 50): same counts, flow 8 / 37 / 148 ms first run, 5 / 29 / 111 ms on the re-run
(load 2.34 then 1.50); no problem. The in-process time is CPU only (grading, JSON) and grows linearly with N on one event loop.

### 2b. MODEL — 10 ms per storage call, ideal FIFO lease

| Students | Whole flow median | `startAttempt` p50 / p95 | `saveDraft` p50 / p95 | `submit` p50 / p95 | 503 |
|---|---|---|---|---|---|
| 1 | 739 ms | 148 / 148 ms | 87 / 90 ms | 129 ms | 0 |
| 10 | 1 325 ms | 400 / 706 | 87 / 93 | 124 / 130 | 0 |
| 50 | 3 834 ms | 1 626 / 3 036 | 89 / 95 | 138 / 144 | 0 |

Saves and submits of different students write different documents: their time does not move with N. Only `startAttempt`
serializes: **every** `startAttempt` takes the per-assignment lock (`needLock`, `student-submission.js` line 148), including an
idempotent repeat on a live attempt, a second press after a 503 and a press after reloading the page (the idempotent answer is
decided inside the lock, line 170).

### 2c. MODEL — Azure-like lease (refused while held), N students start at the same moment

| Latency per call | Students | `startAttempt` p50 / p95 (median of 5 runs) | 503 replies per run | Students who saw ≥ 1 503 | Max 503 for one student | Lost saves / integrity problems |
|---|---|---|---|---|---|---|
| 5 ms | 10 | 363 / 4 121 ms | 0 ×5 | 0 | 0 | 0 / 0 |
| 5 ms | 25 | 1 120 / 7 997 | 4, 5, 5, 2, 4 | 2–5 of 25 | 1 | 0 / 0 |
| 5 ms | 50 | 2 162 / 7 988 | 26, 22, 22, 23, 25 | 22–24 of 50 | 2 | 0 / 0 |
| 10 ms | 10 | 672 / 8 051 | 0, 1, 0, 1, 0 | 0–1 of 10 | 1 | 0 / 0 |
| 10 ms | 25 | 1 229 / 8 057 | 9, 9, 8, 11, 8 | 8–11 of 25 | 1 | 0 / 0 |
| 10 ms | 50 | 7 924 / 8 054 | 39, 43, 40, 52, 39 | 29–34 of 50 | 3 | 0 / 0 |
| 20 ms | 10 | 821 / 8 277 | 2 ×5 | 2 of 10 | 1 | 0 / 0 |
| 20 ms | 25 | 4 435 / 8 195 | 16, 16, 21, 24, 19 | 13–17 of 25 | 2 | 0 / 0 |
| 20 ms | 50 | 8 095 / 8 203 | 71, 70, 67, 68, 69 | 36–39 of 50 | 4 | 0 / 0 |

At 10 ms and N = 50 a start makes 6.1 lease attempts on average, 5.5 of them refused. A refused start waits the whole backoff
budget (about 7.8–8.2 s, the p95 column) before its 503. **The wait reaches more students than the 503 count:** at 10 ms and
N = 50 the median start takes about 7.9 s, and already at N = 10 the p95 is about 8 s with zero or one 503.
**Correctness held in every run:** the 503 is retryable, `startAttempt` is idempotent, the timer starts only at the successful
start, and every student ended with one attempt numbered 1 and the answers sent. The effect is the student's experience at the
bell: in this model, between about one student in ten (25 students, 5 ms) and three in four (50 students, 20 ms) wait about 8 s
and then read «حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.», a message about saving data shown when starting the exam,
at least once. Pressing «ابدأ» again is the only way on (no automatic retry), and that press takes the same lock.

Starts that all land in the same instant are the worst case. **Reviewer-measured** (independent review, same harness and head,
50 students, 10 ms, 3 runs each): presses spread at random over 2 s gave 9, 9 and 12 students with a 503; over 5 s, 7, 10 and 12.
Even a realistic spread leaves about a fifth of the class waiting about 8 s for the error. This is a model, not a production
measurement; the real share depends on the real per-call latency and on how simultaneous the starts are.

### 2d. One student, two tabs, the same attempt

20 runs without latency, then 100 runs with 5 ms + 0–20 ms seeded jitter (so both orders occur). Consistent = exactly one outcome
won, the other was refused or was a replay, and the stored state is exactly the winner's.

| Scenario | Consistent (jitter) | Replies | Outcome |
|---|---|---|---|
| T1 two saves on the same base revision | 100 / 100 | 200 + 409 `DRAFT_STALE` | revision advanced once, winner's answers stored |
| T2 two saves without a base revision (a bundle cached from before QA-8) | 100 / 100 | 200 + 200 | last writer wins (A 53, B 47); no error, as designed for old clients |
| T3 save and submit at once on the same base | 100 / 100 | 200 + 409 | save won 47 (no attempt), submit won 53 (one attempt, its answers) |
| T4 the same submit twice (same `submitKey`) | 100 / 100 | 200 + 200 (one `replay`) | one attempt |
| T5 two submits from two tabs (different keys) | 100 / 100 | 200 + 409 | one attempt, the winner's answers |

Every contended request paid one 412 and one retry of `mutateJsonWithRetry` (on average 7 downloads and 1–1.5 writes per request).
No retry budget was exhausted.

## 3. Teacher class reads as the class and the platform grow

**Assignment index state.** The fixture has no assignment-index control document, so the class-assignment index
(12E-B, `read-cost-baseline-12e.md`) is in its default **migrating** state: `loadPublishedAssignmentsForClasses`
(`api/src/lib/class-assignment-index.js`) scans every assignment of the platform for the roster and the assignments page. Every
number in this section is of that state. When the owner activates the index (authoritative), only the class's indexed assignments
are downloaded. **Reviewer-measured** with the index authoritative (50 students, each route primed once; 0 / 5 / 20 other
teachers): roster cold 262 / 517 / 1 282, warm **11 for every O** (instead of 9 / 29 / 89); assignments progress 259 / 514 / 1 279
(instead of 257 / 532 / 1 357); results 102 / 352 / 1 102, unchanged. Which state production is in is the owner's information;
this phase does not know it.

Cold = a new container object (empty ETag-verified document cache), warm = the next request on it. Before measuring, the roster
was opened once: the first roster read after the seed reconciles the class's roster index (Roadmap #25) and writes the class
document once; every row below is the steady state. Every count was identical in all 5 repetitions.

| Route | Students | Other teachers | Cold downloads / listings | Warm downloads | Cold ms median [range] | Warm ms median [range] |
|---|---|---|---|---|---|---|
| Roster | 50 | 0 / 5 / 20 | 260 / 535 / 1 360 (5 listings) | 9 / 29 / 89 | 11.0 / 11.1 / 23.3 | 4.2 / 5.3 / 16.4 |
| Roster | 200 | 0 / 5 / 20 | 1 010 / 2 035 / 5 110 | 9 / 29 / 89 | 24.5 / 38.5 / 95.1 | 14.7 / 20.3 / 48.8 |
| Roster | 500 | 0 / 5 / 20 | 2 510 / 5 035 / 12 610 | 9 / 29 / 89 | 65.8 / 102.3 / 239.0 [233.9–263.8] | 25.3 / 48.2 / 123.8 [112.7–141.1] |
| Results of one assignment | 50 | 0 / 5 / 20 | 102 / 352 / 1 102 (1 listing) | same as cold | 2.3 / 3.3 / 9.2 | 1.8 / 2.8 / 8.9 |
| Results of one assignment | 200 | 0 / 5 / 20 | 402 / 1 402 / 4 402 | same as cold | 7.4 / 12.5 / 34.9 | 5.6 / 12.2 / 34.0 |
| Results of one assignment | 500 | 0 / 5 / 20 | 1 002 / 3 502 / 11 002 | same as cold | 14.7 / 35.0 / 103.2 [98.7–110.8] | 15.9 / 36.2 / 103.5 |
| Assignments progress | 50 | 0 / 5 / 20 | 257 / 532 / 1 357 (8 listings) | same as cold | 5.1 / 7.7 / 19.8 | 5.3 / 9.4 / 19.4 |
| Assignments progress | 200 | 0 / 5 / 20 | 1 007 / 2 032 / 5 107 | same as cold | 18.2 / 30.8 / 66.2 | 17.7 / 33.0 / 69.1 |
| Assignments progress | 500 | 0 / 5 / 20 | 2 507 / 5 032 / 12 607 | same as cold | 48.1 / 78.2 / 202.4 [158.8–261.7] | 49.4 / 82.4 / 191.6 |

Load average during the teacher batch: 0.07–0.27. Bodies were identical across 0 / 5 / 20 other teachers and cold / warm.

**Measured formulas** (N = teacher A's class size, O = other teachers, each with N students and 4 assignments, as in this fixture;
index **migrating**: the `(5 + 4O)` assignment terms and the roster's warm `9 + 4O` hold only in that state):

| Route | Cold downloads | Warm downloads | Whole prefixes read |
|---|---|---|---|
| Roster | N·(1 + O) users + 4N own submissions + (5 + 4O) assignments + (2 + O) classes + 3 | 9 + 4O (every assignment, each request) | users, classes, assignments, the submission-name listing |
| Results of one assignment | N·(1 + O) users + N submissions + 2 | = cold (no document cache) | users |
| Assignments progress | N·(1 + O) users + 4N own submissions + (5 + 4O) assignments + (1 + O) classes + 1 | = cold (no document cache) | users, classes |

So the term that dominates all three is **every student document on the platform**: the roster avoids re-downloading it when warm
(ETag-verified cache), the results list and the assignments page download it again on **every** open, in either index state
(the whole user prefix is read at `assignment-results.js` line 101 and `assignment-progress.js` line 42). In the migrating index
state the roster also downloads every assignment document on every request, warm included.

**MODEL — what these counts cost with storage latency.** With 10 ms per call (reads run 8 at a time, `READ_CONCURRENCY`), measured
for N = 50 and 200 with O = 0 and 5: roster cold 452 / 797 / 1 415 / 2 743 ms, warm 99–145 ms; results 179 / 505 / 555 / 1 850 ms
cold and warm; progress 206 / 560 / 576 / 1 905 ms cold and warm. The measured time is between about 0.46× and 1.4× of
`downloads × 10 ms / 8` (the assignments page is the low end: it reads its submission folders 8 at a time, each folder's
documents 8 at a time). Extrapolated (not measured): at N = 500 with 20 other teachers, about 14 s for every open of the results
list and about 14 s for every open of the assignments page (its 10 500 user documents alone are about 13 s).

## 4. Client bundle (from the existing bundle guard, budget unchanged)

`npm run build` on `c8d91d91` (no client change in this phase; the client is that of `57f7303e`), `check:bundle` output:

| Measure | Value |
|---|---|
| Initial JS graph | 5 files, **124.9 KB gzip** (budget `INITIAL_JS_GZIP_BUDGET_KB = 125`), 417 547 bytes before compression |
| Initial CSS | 2 files, 53.0 KB gzip |
| Student portal chunk (lazy) | 268.4 kB, 73.4 kB gzip (+ 10.7 kB gzip CSS) |

The initial graph is **0.1 KB under its budget**: the next change that adds anything to the first load will fail the guard. That is a
budget decision for the owner (raise it, or move code out of the initial graph first); this phase changes neither.

**Update (Phase P2, `docs/performance-initial-bundle-p2.md`):** code moved out of the initial graph, budget unchanged. On `907658d6`
the initial graph was 127,871 B gzip (129 B of headroom); after P2 it is **121,765 B (118.9 KB), 6,235 B of headroom**: the teacher's
app shell is its own preloaded chunk and the Question Type Catalog no longer loads at startup. CSS is byte-identical. Every other
budget keeps its headroom within a few bytes; the Learning Reader's first load has 721 B left (739 B before), see that document.

## How to re-run

- Counts of the student exam path (deterministic, in CI): `npx vitest run api/tests/exam-path-storage-counts-d.test.js`.
- The timing and contention harness (latency and lease models, the teacher matrix, the two-tab runs) is **not** part of the
  repository: it is a set of local scripts over the same handlers and the same in-memory container, kept with the phase's evidence.
  Everything it does is described in "Method" above, so it can be rebuilt; the counts it reports are the ones pinned by the guard
  and the formulas in §3.
- Never point any of it at a real storage account or at production.

## Limits

- In-process, one Node event loop, no HTTP layer, no Functions host, no cold start, no network. Production runs several instances
  and real Blob latencies; the latency and lease figures are models, the counts are exact.
- The synthetic exam has 20 simple questions (assignment document 14 305 bytes). Exams with large snapshots, images or coding questions make every step
  that reads the assignment proportionally heavier; coding grading dispatch was not exercised (no coding question).
- Other teachers are given as many students as teacher A in §3 (PERF-1 used 10); the formulas give any other mix.
- Not measured: the student dashboard and teacher Today (12E-B, `read-cost-baseline-12e.md`), teacher analytics (PERF-1 / Phase A),
  pending grading, gradebook (PERF-1), browser rendering, and any reconnect behaviour (Phase B is not on main).

## Findings and recommended follow-ups (each its own reviewed phase; ranked by expected impact)

1. **Exam start at the bell (§2c).** Every start of a class's students (first starts, repeats and re-presses alike) takes the same
   per-assignment lease. Under an Azure-like lease many starts wait about 8 s, and for a large share of a 25–50 class the backoff
   budget runs out: the student gets a retryable 503 that reads «حدث تعارض مؤقت أثناء حفظ البيانات. حاول مرة أخرى.» — a message
   about saving, shown while starting, with no automatic retry. Before any change: measure the real `startAttempt` latency and 503
   rate in production telemetry (`student.submission.failed` with `errorClass: "conflict"` already exists). Options for a design
   phase: a longer or adaptive acquire budget; a client-side automatic retry of the idempotent start; an idempotent repeat on a live
   attempt answered without the lock; a first start that does not need the lock (the archive/start race is already handled for
   classes by the write-then-re-check pattern of QA2-8); a start-specific message. The lock's purpose (Roadmap #7) must be
   preserved; this is an owner decision.
2. **Results list and assignments page download every student on the platform on every open (§3), in either index state.** Same fix family as PERF-1
   recommendation 2 (a membership-safe class roster read) and the document cache that the roster already uses (#969 did it for
   analytics).
3. **In the migrating index state, the roster downloads every assignment on every request, warm included (§3, `9 + 4O`).**
   Activating the index (an owner action, `read-cost-baseline-12e.md`) already makes that term constant (11 warm, reviewer-measured);
   the recommendation applies only while the index is not authoritative.
4. **Read amplification of saves (§1):** the assignment document is read twice per save; a smaller "status only" re-check would cut
   a save's reads by about half for large exams. The re-check itself is a safety rule and stays.
5. Minor: `startAttempt` attempts to create the lock blob on every call (one refused write per start after the first).

No defect was found: no lost save, no duplicate attempt, no wrong attempt number, no answer changed, in any run.
