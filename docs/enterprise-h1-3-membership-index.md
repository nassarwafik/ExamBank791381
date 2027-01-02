# Phase H1-3: the per-class member index and the per-teacher class index (maintenance off by default)

This is the design record for phase H1-3 of the master plan (`docs/development/master-execution-plan-97.md` §6.2, row H1-3; owner
decision ق8). It builds on the H1-2 safety framework (`docs/enterprise-h1-2-index-safety-framework.md`).

The phase builds two indexes:

- **class members**: for each class, the students whose documents point to it;
- **teacher classes**: for each teacher, the classes that teacher owns.

It also builds their maintenance, their repair and their verification. The invariant is **no false negatives**: the index never misses
a student or a class that the full scan finds. The proof is the H1-2 comparator, run after every storage step on 500 and 1000
synthetic users, across every failure and race scenario below.

**What changes in production when this merges: nothing.** Maintenance runs only when the server setting `MEMBER_INDEX_MAINTENANCE` is
exactly `on`, and it is off by default. While it is off:

- every wired writer makes exactly its original call;
- nothing is written under `platform/member-index/`;
- no read uses the index.

Wiring the reads is phase H1-4 (`docs/enterprise-h1-4-index-reads.md`). Turning maintenance on, building the index and verifying it are
actions for the owner (§13).

## 1. Scope

| In this phase | Not in this phase |
|---|---|
| The library `api/src/lib/member-index.js` (the population, maintained writers, repair and rebuild, verify) | Any read that uses the index (H1-4) |
| Maintenance wired into every production writer that can change what a student or class document points to (§4) | Turning maintenance on in production; building the production index |
| The owner route `owner-member-index` (status, verify, repair; dry run by default) | A new Azure service, a database, a storage migration, deleting any data |
| The H1-2 review recommendations on the comparator (§9) | Any change to how membership is decided (`class-membership.js` is unchanged) |
| Extensions to the scenario runner for H1-2 §13 (§8) | |

## 2. Data shape and key layout

All index documents sit under one new folder, `platform/member-index/`, in the existing `bank` container (DR1 inventory: regenerable,
and its state document is operational).

| Name | Content |
|---|---|
| `platform/member-index/classes/<classId>.json` | `{ schemaVersion: 1, kind: "class-members", classId, population: "class-references-v1", memberIds: [userId…], pending: [{ id, token, at }] }` |
| `platform/member-index/teachers/<teacherKey>.json` | `{ schemaVersion: 1, kind: "teacher-classes", teacherId, population: "class-owner-v1", classIds: [classId…], pending: [...] }` |
| `platform/member-index/state.json` | `{ schemaVersion: 1, kind: "member-index-state", quarantine: { <entry name>: { firstSeenAt, etag } }, lastRepair }` |

- **Ids and keys.** Entry ids and keys are the canonical ids the documents already use: `userId`, `classId`, the class's stamped
  `ownerId`, or the reserved key `@unowned`.
  - The national identity number is never a key or an id.
  - A non-canonical owner (for example padded, or containing a bidi mark) gets no key. It is reported by the repair (`nonCanonicalOwner`)
    and by the comparator as a truth issue, and is never indexed under a folded form.
- **Lists.** `memberIds` and `classIds` are sorted and unique.
  - `pending` holds the tokens of writers between their add and their commit (§5).
  - An entry of any other shape is malformed. It is never read as empty (§8).
- **The index is a list of pointers, not an authority.** A reader (H1-4) still reads each document it is pointed to and re-checks the
  predicate of its own read. An extra id therefore costs one read. A missing id hides a student, which is why it is the critical defect.

## 3. The switch and its default

- `MEMBER_INDEX_MAINTENANCE === "on"` turns maintenance on. **Any other value, or no value, is off.** This includes `true`, `ON`, `1` and
  ` on`.
- The test seam `deps.memberIndex = { enabled, now, token }` exists for tests only. Production code passes no `memberIndex`.
- **Off, every maintained writer returns its caller's own call:**
  - `mutateUser` and `mutateClass` return `opts.mutate(container, name, fn)`;
  - `createUser` and `createClass` return `write()`;
  - `deleteUser`, `deleteClass`, `writeClassConditional` and `writeUserConditional` return `remove()` or `write()`.

  Off means no extra read, no extra write and no index name. The test "OFF: each maintained writer is exactly the caller's own call"
  proves this, as does the real-writer test "no setting: … write nothing under platform/member-index/".
- **H1-4 addition:** while the reads setting `MEMBER_INDEX_READS` is exactly `shadow` or `on`, a writer that cannot maintain the index
  (maintenance off, or a source key the index never holds) first records `state.unmaintained` and commits within the writer deadline of
  that record, or refuses (`docs/enterprise-h1-4-index-reads.md` §5). With the reads off (the default) the writers are exactly as above.
- **The repair refuses to apply while maintenance is off** (`MAINTENANCE_OFF`). An index that nobody maintains would go stale at once.
  The dry run works in both states.

## 4. Maintenance points: the writer inventory and its static guard (H1-2 §13 item 7)

Every write that can change what a document points to goes through a maintained writer:

| Writer | Maintained call | Why |
|---|---|---|
| `functions/manage-students.js` | `createUser` (create), `mutateUser` (bulk/single move, edit-form move), `deleteUser` (delete) | home class |
| `lib/shared-enrollment.js` | `mutateUser` ×3 (enrol, unenrol, the unenrol's put-back) | `sharedClasses`, `sharedHistory` |
| `lib/teacher-transfer.js` | `mutateClass` (class owner), `mutateUser` ×2 (student transfer and its withdrawal) | `ownerId`, home class, `transferHistory` |
| `functions/manage-classrooms.js` | `createClass` ×2 (create-only and plain create) | the new class's owner |
| `functions/owner-classes.js` | `createClass` (the owner creates a teacher's class) | the new class's owner |
| `functions/bagrut-build.js` | `createClass` (homeroom, create-only), `deleteClass` (its rollback) | the owner, a class deleted |
| `lib/migrations/legacy-ownership.js` | `mutateClass` (assign), `writeClassConditional` (undo) | a class's owner decided / undone |

**Writes that keep every reference are deliberately not maintained.** They are listed and counted in the guard:

- student archive and unarchive, active on/off, password reset;
- a class's labels, lifecycle, type, lab mode, assistant, materials, tools and columns;
- the roster index;
- a homeroom's «being built» marker (bagrut-build, owner-bagrut);
- the student loop of a class transfer and of a legacy assign (these change the students' `ownerId`, which no entry depends on);
- the login, QR login and device-session stamps, the student's avatar and achievement-sharing choice.

**The static guard** `api/tests/member-index-writers-h13.test.js` reads the **whole** API source, through the write census of
`api/tests/helpers/index-safety/writer-census.js`, and fails CI when any of these happens:

1. A file sets a reference field (a student's `classId`, `sharedClasses`, `sharedHistory` or `transferHistory`, or a class's
   `ownerId`) in any written form: a property or bracket assignment, a key next to a spread (`{ ...cur, classId: x }`),
   `Object.assign`, or `delete`. The file must be a maintained writer or a listed in-memory view.
2. A maintained writer stops requiring the library, or makes a different number of maintained calls than the inventory pins.
3. A class document is built (`buildNewClassroomDocument`) outside `memberIndex.createClass`.
4. A student document is created or deleted outside a maintained call.
5. **Any** file names a student or class document location and writes anything, and is not classified. The location can be named by
   the literal, by a name bound to it, by a shared constant such as `memberIndex.USER_PREFIX`, or by a helper built from one. A file is
   classified as a maintained writer, a file of listed reference-keeping raw writes, or a file whose writes are other documents.
6. **Any** file's raw writes of a student or class document (outside a maintained call) differ from the listed reference-keeping
   sites. Files not listed must have none.
7. Inside a **maintained writer**, its write calls of any kind (whatever the blob-name argument, so a write whose name arrives as a
   parameter counts too), or its lines that set a reference field outside a `memberIndex.*` call, differ from the pinned lists
   (`PINNED_WRITES`). Added by follow-up FU1 for the re-review's census gap E: a reference change added to an existing raw write's
   mutator inside a maintained file, which rules 1–6 let through (rule 1 exempts maintained files; the raw-site count does not change).
   Shown fail-first: such a plant, and a new write with a parameter name, pass the earlier guard and fail rule 7. The test file numbers
   its rules 1–6 (it groups rules 3 and 4 above as one), so this rule 7 is its rule 6.
   **Every new or changed `[raw]` entry is reviewed before it is pinned:** read it for each reference field it can set; a write that
   changes one belongs inside a `memberIndex.*` call, never in the list. The lists are a tripwire beside the behavioural proof, not a
   proof.

Rules 5 and 6 were added in Review Fix 1. The independent review showed that the first guard missed four forms in a new file. Each of
the four (a spread copy, a bracket assignment, `Object.assign`, a class-owner spread) now has a test, as a new file and as a new site
in existing files.

The guard is heuristic (it reads source text). A blob name that only arrives as a parameter, or is computed from pieces, is not seen.
For example, the profile photo stamp passes its document name into a generic library writer. It is the tripwire for a new site. The proof is in the behavioural tests (§8) and in the
real-writer tests (`api/tests/member-index-handlers-h13.test.js`), which drive the real production functions with maintenance on and
check `verifyMemberIndex` after each write.

## 5. Concurrency: strict add, writer token, deadline, verified remove (H1-2 §13 items 2, 3, 5)

**Decided by default: no lease.** H1-2 §13 item 2 showed the reference index's failure: a lease can expire, two holders then exist, and
a best-effort removal computed from the first read can delete a membership that a later operation restored. That is a false negative.
The H1-2 reference index has exactly that defect under `leaseExpired`, and the test "lease faults" now demonstrates it.

H1-3 therefore holds no lock at all. It orders its writes so that every interleaving is safe:

1. **Strict add before the commit.** For every class the new document gains, the writer adds its id to the entry with a pending token
   `{ id, token, at }`. This is an ETag compare-and-set with retry, and it **always writes**, so every add changes the entry's ETag. A
   failed add stops the writer before its commit. Nothing is written to the source document.
2. **Deadline.** The source document is committed (its own ETag compare-and-set) only if the adds of that attempt finished within
   `WRITER_DEADLINE_MS` (2 min). A stalled writer fails with `INDEX_WRITER_DEADLINE` and commits nothing.
3. **Token cleared.** After the step, whether it succeeded or failed, the writer clears its own tokens. This is best effort: an
   uncleared token simply expires.
4. **Verified remove after the commit.** This applies to the classes the committed document lost, and to the adds of an attempt that did
   not commit. The remove:
   1. reads the entry;
   2. refuses (`deferred`) while a live token names the id. A token is live for `PENDING_TTL_MS` (15 min). One stamped in the future,
      from a skewed clock, stays live, so the check fails closed;
   3. then reads the current source document, **after** the entry. If the document still points to the key, the id is kept;
   4. otherwise removes the id, conditional on the entry's ETag.

   An unreadable document, a malformed entry or a storage error is `deferred`: an extra id stays for the repair. The remove never throws.

**Why no interleaving loses a member.** Take a writer W whose committed document points to class C.

- W's add happened before W's commit, and W's token is live from the add until W's deadline plus the clear.
- Suppose a remover R deletes W's id from C. Then R read the entry, saw no live token for the id, and **then** read a source document
  that did not point to C.
- If R read the entry after W's add, it saw W's live token, unless W had finished. If W had finished, the document R read afterwards
  already points to C.
- If R read the entry before W's add, then W's add changed the ETag, and R's conditional removal fails and retries.
- So R can remove the id only when the current document no longer points to C.

The scenarios in §8 check this after every storage step, including crashes in both positions, a stalled writer past the deadline, and
two writers of the same student racing with no lock.

**Duplicate or late events (H1-2 §13 item 5).** A removal replayed after a re-add reads the current document and keeps the id
(`kept`). A client retry after a lost response on a create meets the create-only refusal (409), and the student exists once and is
indexed. H1-3 has no outbox, queue or sweep, so there is no redelivery to order.

**Create-only race (H1-2 §13 item 6).** The first add to a class that has no entry yet is a create-only write. A concurrent creator gives
409 `BlobAlreadyExists`, which is a conflict, so the add retries on the new ETag. In the scenario runner, `etagConflict` on a blob that
does not exist now answers 409, as real storage does.

## 6. Repair, rebuild and verify; the owner route

`repairMemberIndex(container, { apply, deps })` is **the repair and also the rebuild from empty**.

**Dry run is the default.** It reads and reports counts and keys only: missing ids, extra ids, malformed entries, and quarantine
waiting or replaceable.

**With `apply: true`** (refused while maintenance is off):

- **Scan first.** A complete scan of `platform/users/` and `platform/classes/` follows every continuation token. A failing page, a
  failing read or a repeated token stops the repair **before any write**.
- **Missing ids are added** (a union: never a replacement, so a writer's fresh add is never lost). Expired tokens are pruned. If ids
  were added, the report gives `recheckAfterMs` (§14 item 2).
- **Extra ids go through the verified remove.** The current document decides, so the repair is safe to run next to the writers.
- **A malformed entry is quarantined.** The first run records it in the state document (`firstSeenAt` = when it was observed, with its
  ETag). A later run whose scan began at least `QUARANTINE_MS` (writer deadline + 60 s) later replaces it with the scan's ids,
  conditional on the same ETag. By then every writer that added before the damage has committed or given up. Every writer since was
  refused by the malformed entry (§8). An entry that becomes readable again leaves the quarantine.
- **The state document records `lastRepair`.** It is `complete` only when nothing was deferred, waiting or unreadable. Since H1-4 it also
  records `scanStartedAt`, the time its scan began (the reads compare it with the last unmaintained write).
- **Since H1-4 the repair creates an EMPTY entry** for every class it scans and for `@unowned`, when none exists (`created` in the
  report). The reads treat a missing entry as unknown (a fallback), so a class nobody joined and a school with no unowned class would
  otherwise always fall back.
- **`complete` is not enough: the index must be `settled`** (Review Fix 1, independent review L4). A repair that added ids owes a
  re-check. `recheckNotBefore` is its time plus `recheckAfterMs`. That debt is carried forward by every later repair whose scan began
  earlier. Only a complete repair whose scan began at or after that time, and that added nothing, sets `settled: true`. So a repair can
  be `complete` while `recheckAfterMs > 0`, and H1-4 must wait for `settled` (§12).

`verifyMemberIndex(container)` is read only. It is the H1-2 comparator with `requireCompleteListing: true`:

- the index population must be EQUIVALENT, or SAFE_WITH_EXTRAS while extra ids wait for a repair;
- **each read population** (§7) must be `ok`.

**The owner route** `api/src/functions/owner-member-index.js` (`/api/owner-member-index/{action?}`) requires an owner session. A
teacher or student token is refused. Every POST needs a recent step-up.

| Request | Effect |
|---|---|
| `GET` | the setting's state, `lastRepair`, `settled`, `recheckNotBefore` (ISO time or null), the quarantined names (read only) |
| `POST verify` | `verifyMemberIndex` summary (counts, verdicts, truth issues); writes nothing |
| `POST repair` | **dry run** unless `apply === true` **and** `confirm === "REPAIR_MEMBER_INDEX"` **and** a reason is given; apply is refused (409) while maintenance is off; an applied repair is **recorded before it runs** (strict owner audit, P10-L `recordOwnerChange`): a record that cannot be written is answered 503 `AUDIT_UNAVAILABLE` and nothing under `platform/member-index/` is written; a repair that fails after its record gets `owner.memberIndex.repaired.not-applied` with the same operation id |

**Decided by default: route capability.** `route-capabilities.js` maps **teacher** routes to teacher capabilities. Its test forbids an
owner-only capability there, and the P3-B and P9-B1 checks enumerate files that call `requireTeacherSession`. So the owner route follows
the existing owner-route pattern instead (`requireOwnerSession` + `stepUpDenial` + `recordOwnerChange`, the P10-L strict record before
the change). It was added to both owner-route lists of `api/tests/owner-identity-p1a.test.js`, which check that owner routes never
accept a teacher session. It was also added to `STRICT_ROUTES` of the P10-L guard (`api/tests/strict-owner-audit-p10l.test.js`).

**Corrected in Review Fix 1 (independent review M1).** The first version applied the repair and then wrote the audit record. A failed
record therefore answered 503 with the index already changed, which breaks P10-L. The route now records first. The test that shows it
failed on the first head (`MEMBER_INDEX_UNAVAILABLE` instead of `AUDIT_UNAVAILABLE`) and passes now.

## 7. Populations chosen (H1-2 §13 items 1 and 9)

The class index stores the population **`class-references-v1`**: every class a student document **points to**. That is:

- the home class `String(classId || "")`;
- the shared classes;
- `transferHistory[].fromClassId`;
- `sharedHistory[].classId`.

Only canonical strings count. A null, a number or a padded id is never turned into a key.

Archive and unarchive change no references, so an archived student stays in its home class's entry.

This population is a superset of each read H1-4 may switch, and each read is proven with its own predicate:

| Read population | Predicate (as the read decides today) |
|---|---|
| `membership` | `isStudentInClass` (home, not archived, or shared) |
| `rosterWithArchived` (`manage-students.js`, `includeArchived=1`) | student and (home class or shared in), archived included |
| `movedOut` (`assignment-results.js`) | not a member and (transferred from the class, or `sharedHistory` "removed" for it) |

The test "the WIDER read populations" proves each read `ok` after an archive, a transfer and an unshare. It also proves that an index of
canonical membership only would lose both wider populations: the comparator finds false negatives with their predicates.

**Decided by default: no expiry of history references.** `sharedHistory` is capped at 50 entries by the shared-enrollment writer. When an
old entry drops off, the reference disappears from the document, the verified remove drops it from the index, and the `movedOut` truth
drops it too. They agree.

**Legacy owner (item 9).** The teacher index keys a class by its **stamped** `ownerId`, or by `@unowned`. It never resolves
`LEGACY_DATA_OWNER` at write time. H1-4 must resolve `@unowned` at read time (`ownerOfDocument` in `teacher-tenancy.js`).

## 8. Fail-closed rules and the evidence

**The rules:**

- An entry that cannot be parsed, has the wrong shape, an unknown `schemaVersion`, another `kind`, another key or another population,
  or non-canonical ids is **malformed**:
  - a writer facing it fails and writes nothing;
  - the verified remove defers;
  - the repair quarantines it;
  - the comparator reports `unreadable` or `malformed`, never "empty".
- A listing or read failure fails the scan (never "fewer members"). The repair stops before writing; verify throws, and the route
  answers 503, never a partial "ok". This is H1-2 §13 item 11 for this phase: the comparator does not throw on input from `JSON.parse`.
  H1-4's shadow mode must count any throw as a violation.
- Storage errors on the commit propagate unchanged to the caller, which keeps its own handling. Errors after the commit (token clear,
  verified remove) never change the result. An extra id is left for the repair.
- Unknown state (`state.json` malformed) makes the repair fail (`INDEX_STATE_MALFORMED`). Nothing is written.

**Scenario runner extensions** (`api/tests/helpers/index-safety/scenario-runner.js`; H1-2's 71 tests still pass unchanged):

- a fake clock (`createClock`, the `advanceClock` event, and the `slow:<ms>` fault: the clock moves during a call);
- `crash` and `crashAfter` (item 3): the operation stops for ever, before or after the call, with no handler and no `finally`;
- `leaseRefused` (409 `LeaseAlreadyPresent`) and `leaseExpired` (two holders) on lock steps (item 2);
- `etagConflict` on a missing blob answers 409 (item 6);
- the external events `externalDelete` and `externalWrite` (well-formed JSON of the wrong shape) (item 8);
- Review Fix 1: a phase's `until` may omit `name`, ending the phase after the operation's first step of that kind, whatever blob it
  names.

**Scenarios** (`api/tests/member-index-h13.test.js`). The checker runs after **every** storage step. "Safe" means no false negative
after any step. Each scenario ends EQUIVALENT after a repair, for the index population and every read population.

| Scenario | Users | Result |
|---|---|---|
| Rebuild from empty | 500, 1000 | EQUIVALENT; every read population `ok`; `verifyMemberIndex` ok |
| Seeded history of every writer (create, move, transfer, withdraw, archive, unarchive, delete, re-add, share, unshare, class create/transfer, bulk import/move), sequential | 500 | safe after every step; EQUIVALENT |
| Same with four writers at a time (seeded interleaving) | 1000 | safe; EQUIVALENT |
| Class writers: create, rename, archive, transfer, no owner, delete | 500 | safe; EQUIVALENT |
| A 503, a 412/409, a lost response and a crash on **each** storage step of 8 writers (move, transfer, share, unshare, delete, create, class create, class transfer) | 500 | ≥ 200 runs, each safe, each EQUIVALENT after the repair |
| Two writers of the same student race, with no lock (3 forced interleavings) | 500 | safe |
| Lease refused / expired: the H1-2 reference index loses a member; H1-3 on the same race is safe | 500 | demonstrated / safe |
| Crash after the add, after the commit, after the old class's removal | 500 | safe; protected until the token TTL; EQUIVALENT after |
| Writer deadline (a stalled writer never commits); token TTL (a live token defers, an expired one does not) | 500 | as stated |
| Repair and rebuild from empty **among** writers (seeded interleaving) | 1000 | built index: safe throughout; from empty: a detected violation until rebuilt, then safe |
| Repair forced between a writer's add and commit, and between commit and removal | 500 | safe |
| Repair that adds a missing id to an entry holding a writer's fresh add (add done, commit pending) | 500 | the add survives (a union); safe after the repair |
| Repair whose listing fails, or whose read of one user fails (503) | 500 | nothing written, nothing deleted |
| Damaged entry (unparseable, wrong shape, deleted from outside) | 500 | detected at once; writers fail closed; quarantine → wait → replace; EQUIVALENT |
| Late removal after a re-add; client retry after a lost response | 500 | `kept`; one student, indexed |
| Review Fix 1: a remover's first read, then a writer's whole add → commit → clear, then the remover's second read | 500 | `kept`; the move's member stays (kills RV-4 / H13-M21) |
| Review Fix 1: two repairs replace the same quarantined entry, a writer adds between them | 1 class | the second replace refuses (ETag) and waits; the writer's add survives (kills RV-5 / H13-M22) |
| Review Fix 1: settled only after the owed re-check (a too-early repair, a timely one, a later loss) | 1 class | `settled` false, false, true, false |
| Create-only race on a new class's first entry | 500 | 409 → retry; nobody lost |
| Wider read populations (archive, transfer, unshare) | 1000 | every read `ok` |

**Real writers with maintenance on** (`api/tests/member-index-handlers-h13.test.js`). `verifyMemberIndex` is checked after each write:

- `manage-students` create, bulk move, edit-form move, archive, delete;
- `manage-classrooms` create;
- `shared-enrollment` enrol, unenrol and put-back;
- `teacher-transfer` student and class transfer;
- `legacy-ownership` assign and undo;
- `owner-classes` create;
- a create-only class repeat and its rollback delete;
- Review Fix 1: `bagrut-build`'s homeroom create, its repeat, and its take-back after a full layer, through the real handler with the
  coordinator's session (`api/tests/member-index-bagrut-h13.test.js`);
- Review Fix 1: the owner route refused with real teacher-session and student tokens in every header; a failed audit record refuses
  with nothing written; a repair failing after its record is marked «not applied».

With maintenance off, the same writes leave no `platform/member-index/` name. With `LEGACY_DATA_OWNER` set, an unowned class is still
indexed under `@unowned`.

**A defect found by these tests during development.** The library first computed a document's "references before" after calling the
caller's function. `manage-students` changes `current` in place, so a move added nothing. The real-writer test caught it (a false
negative after a bulk move). The library now reads the references before the function runs, and mutant H13-M17 keeps it that way.

## 9. Comparator recommendations closed (H1-2 review and re-review)

`api/tests/membership-comparator-recs-h13.test.js` was run first against the baseline comparator, at commit `9ee48eb5` (the merge of
PR #1078), in a detached worktree:

| Recommendation | Change | Baseline outcome |
|---|---|---|
| 1. A truth whose map values are not sets | `scanMalformed` ("the value of … is not a set"); never read | **failed**: `TypeError: truthSet.has is not a function` |
| 2. Unknown option; non-function `memberPredicate` / `candidateClassIds`; non-boolean `requireCompleteListing` | `optionMalformed` (a truth issue: the verdict fails) | **failed**: an unknown option gave `EQUIVALENT` |
| 3. A truncated but well-formed listing | Cannot be seen by anyone (pinned in the test as a limitation). The caller must prove the listing complete: `requireCompleteListing: true` without `scan.complete === true` is `scanMalformed`. The index's own scan follows every token (`listAllNames`) | **failed**: an unproven listing gave `SAFE_WITH_EXTRAS` |
| 4. The surviving count-only mutant (delete `for (const key of untrusted) usable.delete(key)`) | The untrusted-key exclusion is now that one loop, the single exclusion point (the inline guard that made it redundant is gone) | the test passes on the baseline (a **pin**: on the baseline the mutant was equivalent); mutant H13-C5 is KILLED on the head |
| Re-review rec 3. `null` became `"null"` in candidates | A non-string candidate is `nonCanonicalClassId`; never coerced | **failed**: the truth had the key `"null"` |

The H1-2 campaign's anchors for H12-C13 and H12-C35 moved from `options.` to `opts.`. They plant the same defects.

## 10. Mutation campaign

`scripts/mutate-h13.mjs` follows the same rules as `mutate-h12.mjs`. Its validity test is
`scripts/member-index-mutation-campaign.h13.test.mjs`.

- A unique anchor per edit, otherwise the mutant is INVALID.
- A mutant counts as KILLED only when a test failed. TIMEOUT and ERROR are not kills.
- Each file is restored byte for byte and its SHA-256 verified.
- A crash backup is keyed by the checkout, and `git status` is compared before and after the run.

The mutants:

| Family | Mutants |
|---|---|
| Library (`H13-M1`…`M20`) | a dropped member update; a skipped ETag condition (entry, commit, verified remove); a swallowed error (strict add, scan read); an inverted fallback (the switch, a malformed entry read as empty, an unreadable document read as "points to nothing"); the token ignored; a future token expiring; the deadline ignored; the quarantine wait ignored; an archived student / a moved-out student (transfer, shared history) dropped; the in-place mutator; the repair replacing instead of adding; the repair removing without verification; no cleanup after a failed commit |
| Library, Review Fix 1 (`H13-M21`…`M23`) | the verified remove reading the document before the entry (review RV-4); a quarantined entry replaced without its ETag condition (review RV-5); a re-check owed by an earlier repair forgotten by the next one (L4) |
| Writers (`H13-W1`…`W5`) | manage-students move, shared-enrollment enrol, teacher-transfer class transfer, bagrut-build homeroom create (review RV-11) and its take-back: unwired |
| Owner route (`H13-R1`) | the repair applied before its strict record (review M1) |
| Comparator (`H13-C1`…`C6`) | the recommendations of §9 undone one by one |

The first full run killed 28 of 29. The survivor, H13-M18 (the repair replacing an entry with its scan), is not equivalent: it loses
a writer's add that sits in an entry the repair is adding to. The test "a repair that ADDS missing ids to an entry while a writer's fresh
add sits in it" was added for it and kills it. H13-M3 (the commit without its ETag) is killed by the in-place test, which observes the
commit through the conditional-write hook. The index invariant alone does not depend on that ETag: a blind commit can only leave extra
ids, which the verified remove cleans. The ETag protects the source document from lost updates, as `mutateJsonWithRetry` does. The
per-mutant results for the final head are in the phase report.

**Review Fix 1.** The independent review planted its own mutants. Two survived behaviourally and were not equivalent:

- **RV-4 (verified remove, document read first).** A writer that completes its add, commit and token clear between the remover's two
  reads loses its member. The scenario test "the VERIFIED REMOVE reads the ENTRY before the DOCUMENT" forces exactly that interleaving
  with the scenario runner's phases. A phase's `until` may now omit the name, to mean "this operation's first step of that kind",
  whatever blob the mutant reads first. It is campaign mutant H13-M21.
- **RV-5 (quarantine replace without its ETag).** Two repairs replace the same quarantined entry and a writer adds between them. The test
  "two repairs replace the SAME quarantined entry…" holds the second repair at its replace. It is H13-M22.

RV-11 (bagrut-build's homeroom create unwired) was killed only by the static count. It is now killed through the real handler
(`api/tests/member-index-bagrut-h13.test.js`, H13-W4), and so is its take-back (H13-W5).

## 11. Performance note (counted, not timed)

These counts are blob calls on the synthetic world (`H1-3 D` in `member-index-h13.test.js`). Real storage lists up to 5000 names per
page, and the in-memory store lists all of them in one page.

**One class's members:**

| Users | Index lookup | Full scan |
|---|---|---|
| 500 | 1 entry + 31 member documents = **32 reads** | 1 listing page + **501 reads** |
| 1000 | 1 entry + 34 member documents = **35 reads** | 1 listing page + **1001 reads** |

**Write amplification per change (maintenance on):**

| Change | Reads | Writes | Compared with the plain write (1 read + 1 write) |
|---|---|---|---|
| No reference changed (archive, active, password) | 1 | 1 | no index call at all |
| Move (one class gained, one lost) | 5 | 4 | + add (read+write), + token clear (read+write), + verified remove (entry read + document read + write) |
| Share in (one class gained) | 3 | 3 | + add, + token clear |
| Create | 2 | 3 | + add and clear; the create itself |
| Delete | 3 | 1 (+1 delete) | document read, delete, then verified remove of each reference |
| Class owner transfer | 5 | 4 | as a move, on the teacher index |

A move therefore costs about 4× the storage calls of today's single write. Writes that change no reference cost nothing extra.

**Whole requests (independent review I3).** Measured on the storage-call trace of whole requests, main against this branch with
maintenance on, a request that changes a reference costs about **1.6–1.9×** its storage calls. Examples: a student create goes from 3/3
to 5/5 reads/writes, a bulk move of one student from 5/3 to 9/6, an edit-form move from 9/5 to 13/8, an enrol from 3/2 to 5/4. Every
added call is sequential. **Before activation, time a 250-row import and a 250-student bulk move with maintenance on** (in a preview
or staging environment, never production) against the request time limit (§13 step 0).

## 12. What H1-4 must do

1. **Read one population, proven with its own predicate.** For each read it switches, it uses that read's predicate from
   `READ_POPULATIONS`, keeps the read's own check on each document, and proves the read with the comparator (shadow mode first). Any
   throw counts as a violation, and a comparison is never skipped.
2. **Fall back to the full scan** whenever an entry is missing, malformed or quarantined, or `lastRepair` is not **`settled`**
   (Review Fix 1, independent review L4). `complete` is not enough. A repair that added ids is `complete` with `recheckAfterMs > 0`
   and owes a re-check; only a later complete repair, begun at or after `recheckNotBefore` and adding nothing, sets `settled` (§6).
   A live
   pending token needs no fallback: it marks an id added before its commit, which can only be an extra. It also falls back if maintenance is off, or was off at any time
   after the last complete repair. H1-4 must record maintenance-off periods, or require a repair after every switch-on. **Never "fewer
   members".**
3. **Resolve `@unowned`** at read time with `LEGACY_DATA_OWNER` (§7).
4. **Keep the static guard green.** A new writer of `platform/users/` or `platform/classes/` is classified in
   `member-index-writers-h13.test.js` before it merges.
5. **Re-verify after any restore from backup.** A restore bypasses every write protocol, so it needs a repair, a second repair after
   `recheckNotBefore`, and then a verify (§14).
6. **Do not switch the teacher-wide student listing** (independent review I5). `listStudents` with no `classId` decides visibility by
   each student's own owner (`canSee`). That is none of the three read populations, and teacher → classes → members is not its
   predicate. It keeps the full scan unless a later phase defines and proves a population for it.

**Done in H1-4** (`docs/enterprise-h1-4-index-reads.md`): item 1 (§2, §6 there), item 2 with maintenance-off periods recorded as
unmaintained writes (§4, §5 there), item 3 (§2 there), item 4 (the reads module is classified in the writer guard: it writes only its
signal), item 5 (the owner rule, §10 and §12 there), item 6 (not switched, tested).

## 13. Owner activation steps (the owner's action, never an agent's)

0. **Before step 1** (independent review I3): in a preview or staging environment, never production, time a 250-row import and a
   250-student bulk move with maintenance on, against the request time limit (§11).
1. Set the application setting `MEMBER_INDEX_MAINTENANCE=on` on the Static Web App's API. From then on, every writer maintains the
   index. Nothing reads it yet.
2. In the owner console session (with a recent step-up), `POST /api/owner-member-index/repair` with no body. This is the dry run: read
   the counts.
3. `POST /api/owner-member-index/repair` with `{ "apply": true, "confirm": "REPAIR_MEMBER_INDEX", "reason": "…" }`. This builds the
   index and records the owner audit.
4. Wait until `recheckNotBefore` (about 3 minutes; `GET /api/owner-member-index` shows it) and repeat step 3. This covers a writer
   that was in flight during the first build, and replaces any quarantined entry after its wait. Repeat until `GET` answers
   `settled: true`.
5. `POST /api/owner-member-index/verify`. The result must be `ok: true`, with the index EQUIVALENT (or SAFE_WITH_EXTRAS) and every read
   population `ok`.
6. To stop: **one setting per save** (H1-4 Review Fix 1, L3). While `MEMBER_INDEX_READS` is `shadow` or `on`, first set the reads off
   and wait until no instance reads through the index (`docs/enterprise-h1-4-index-reads.md` §10); only then remove this setting.
   Removing both in one save is not safe: during the restart overlap an old instance can still read through the index while a new one
   already writes with both settings off, which records nothing. The reads fall back after maintenance comes off only while they are
   still `shadow` / `on` (they then record the unmaintained writes, §12 item 2); with the reads off, a period with maintenance off is the
   H1-4 owner rule's case (repair until settled and verify before the reads come back). The documents stay (they are regenerable).
   Deleting them is not needed, and is not done automatically.
7. Switching the teacher reads onto the index is H1-4's owner steps (`docs/enterprise-h1-4-index-reads.md` §10).

## 14. Known limitations

1. **A truncated but well-formed listing cannot be detected** (a service that ends a listing early with no continuation token). The
   index's scan proves completeness the only way available, by token exhaustion. The comparator refuses an unproven listing when asked.
2. **An entry deleted from outside, or a restore from backup, needs the repair.** A writer may be between its add and its commit when
   the entry disappears; its id could then be missing until it commits. The repair adds the scan's ids and reports `recheckAfterMs`. A
   second repair after that interval closes the gap.
3. **Clock skew and call latency.** The writer deadline (2 min) and the token TTL (15 min) assume two things: clock skew between
   instances well under 13 minutes, and a single storage call (the commit after the deadline check) far shorter than that. A token
   stamped in the future stays live (fail closed), but that covers only a writer whose clock is **ahead**. A writer whose clock is
   **behind** relies on clock synchronisation. The independent review measured it (I4): a remover facing a token from a writer 14
   minutes behind defers (no loss); at 16 minutes behind it removes, and the member is lost until the writer's commit is followed by a
   repair. Operations note: the API's instances rely on the platform's clock synchronisation; no index read may be switched on (H1-4)
   where that cannot be assumed.
4. **Availability with maintenance on.** A writer facing a malformed entry fails (fail closed) until the repair quarantines and
   replaces it, which takes two repairs `QUARANTINE_MS` apart. A storage failure on an add fails the user's write. This is the price of
   "no false negatives".
5. **Write amplification** of about 4× storage calls per reference change, about 1.6–1.9× per whole request, all sequential (§11). A
   250-row import or bulk move has not been timed against the request limit (§13 step 0).
6. **The static guard is heuristic.** It reads source text over the whole API (§4). A blob name that only arrives as a parameter, or is
   computed from pieces, is not seen. The behavioural tests are the proof, and the guard is a tripwire. Since follow-up FU1, every write
   call of a maintained writer is pinned whatever its name argument (rule 7); a file of listed reference-keeping raw writes, or of other
   documents' writes, is still pinned only by its visible raw sites; a reference change written through a helper defined in another
   file is not seen; nor is a write through a computed method name (`storage["upload" + "Json"](…)`), which the FU1 independent review
   confirmed survives rule 7.
7. **`bagrut-build`** is now tested through its real handler (Review Fix 1): the homeroom create, its repeat, and its take-back after a
   full layer, each checked against the full scan.
8. **What a teacher sees when the index fails** (independent review I2). With maintenance on, a move, an edit-form move or a create that
   meets a malformed entry or a 503 on an index write answers the generic error («تعذر تنفيذ إجراء الطالب حاليًا.», or the bulk row
   error). The user document is unchanged, and a failed create leaves no orphan. Writes that change no reference still work, and an
   enrol reports its rows in `errors`. The failure is logged (`student.manage.error`), but its cause is not shown to the teacher.
9. **Test seams bypassed with maintenance on.** A test that injects `deps.mutateJsonWithRetry` into a maintained writer has that
   function used only while maintenance is off. With maintenance on, the library's own compare-and-set is used.

## 15. Decisions taken by default (for the owner to confirm or change)

| Decision | Default taken |
|---|---|
| Exclusion between writers and removers | ETag compare-and-set + writer tokens with a TTL + writer deadline; **no lease** (§5) |
| Setting name and value | `MEMBER_INDEX_MAINTENANCE`, on only for exactly `on` |
| Owner tool | An owner route (owner session + step-up + strict audit), not an entry in `route-capabilities.js`, which holds teacher routes only (§6); not a CLI script, which cannot reach production storage |
| Population | Every class a student document points to (home, shared, transfer-from, shared-history), archived included (§7) |
| Teacher key for a class without an owner | `@unowned`, resolved at read time (§7) |
| Repair apply while maintenance is off | Refused (`MAINTENANCE_OFF`) |
| Malformed entry | Quarantined, then replaced by a later repair after `QUARANTINE_MS`, if unchanged |
| Timings | `WRITER_DEADLINE_MS` 2 min, `PENDING_TTL_MS` 15 min, `QUARANTINE_MS` = deadline + 60 s |
