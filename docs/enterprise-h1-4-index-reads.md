# Phase H1-4: the teacher reads on the member index (shadow first, then authoritative, always with a fallback)

This is the design record for phase H1-4 of the master plan (`docs/development/master-execution-plan-97.md` §6.2, row H1-4; owner
decision ق8). It builds on the member index of H1-3 (`docs/enterprise-h1-3-membership-index.md`, which §12 binds this phase) and on the
H1-2 safety framework (`docs/enterprise-h1-2-index-safety-framework.md`). The cold cost it removes was measured by H1-1
(`docs/enterprise-h1-1-teacher-reads-cache.md`).

The rule of the phase is H1-3's: **never «fewer members». When in doubt, the full read.**

**What changes in production when this merges: nothing.** The reads use the index only when the server setting `MEMBER_INDEX_READS` is
exactly `shadow` or `on`, and it is absent by default. While it is off:

- every read makes exactly its original storage calls, in the same order, and answers the same (§3);
- every writer makes exactly its H1-3 call (nothing new is recorded);
- the only addition is read only: the owner route's `GET` shows the reads' status (§7).

Switching the setting is the owner's action (§10), never an agent's.

## 1. Scope

| Area | Files |
|---|---|
| The reads module (modes, trust gate, index lookups, shadow comparison, signal, owner status) | `api/src/lib/member-index-reads.js` |
| The index library: the reads setting, the unmaintained-write record, `lastRepair.scanStartedAt`, empty entries | `api/src/lib/member-index.js` |
| The seven reads, wired | `api/src/functions/assignment-results.js`, `assignment-progress.js`, `manage-students.js`, `assignment-item-analysis.js`, `manage-classrooms.js` |
| The owner route's `GET` (read only) | `api/src/functions/owner-member-index.js` |
| The protection inventory (DR1): the signal document | `scripts/lib/restore-verify/inventory.mjs`, `docs/enterprise-dr1-restore-verifier.md` |
| Tests | `api/tests/member-index-reads-h14.test.js`, `member-index-reads-off-h14.test.js`, `member-index-reads-owner-h14.test.js`, `read-cost-member-index-h14.test.js`, `api/tests/helpers/index-safety/h14-reads.js` |
| Mutation campaign | `scripts/mutate-h14.mjs`, `scripts/member-index-mutation-campaign.h14.test.mjs` |

No capability, no route-capability declaration and no tenancy check changed. No storage migration, no deletion, no new service.

## 2. The seven reads and their populations

The index stores, per class, every student whose document **references** the class (home class, shared classes, the class a transfer
left, a shared class left; archived included: H1-3 §7). That is a superset of every read population below, so an index answer is the
set of documents to READ, never the answer itself: **each read applies its own predicate and its own checks to the documents it is
given, exactly as on the full read.** The shadow proves each read under its own population (`READ_POPULATIONS`, H1-3 §7).

| # | Read (route, action) | Index lookups | Population the shadow proves | The read's own checks kept |
|---|---|---|---|---|
| 1 | `assignment-results` GET (gradebook) | the class entry of the assignment's class | `membership` + `movedOut` (the «منقول» archive) | `isStudentInClass`; the moved-out filter with its submission |
| 2 | `assignment-results` `remindStudents` | the class entry | `membership` | `isStudentInClass`, the requested ids |
| 3 | `assignment-progress` GET | the teacher's entry (+ `@unowned`, §5), then the entries of the classes with a published assignment | teacher classes; `membership` | `filterAccessible` on each class; `isStudentInClass` |
| 4 | `manage-students` GET **with `classId`** (roster) | the teacher's entry (+ `@unowned`) for the class check; the class entry | `membership`, or `rosterWithArchived` with `includeArchived=1`; teacher classes | `accessibleClassIds`, `canSee` per student, the archived filter |
| 5 | `assignment-item-analysis` GET | the class entry | `membership` | `isStudentInClass` |
| 6 | `manage-classrooms` archive (both pending-grading checks) | the class entry | `membership` | `canonicalMemberIds` |
| 7 | `manage-classrooms` `reconcileRoster` | the class entry | `membership` | `canonicalMemberIds` |

**Not switched** (H1-3 §12 item 6): `manage-students` GET **without** `classId`, the teacher-wide listing. Its visibility is each
student's own owner (`canSee`), which no index population proves. Its trace is the same in every mode (test «the teacher-wide student
listing … is NEVER switched»).

The index path reads the named documents in **blob-name order**, the order an Azure listing returns, so a read that keeps its listing
order sees the same order.

## 3. The setting and its modes

`MEMBER_INDEX_READS`:

| Value | Mode | Behaviour |
|---|---|---|
| exactly `shadow` | shadow | the full read is **served**, exactly as before; the index answer is computed too and compared (§6) |
| exactly `on` | on | the index answer is served when every fallback condition is clear (§4); otherwise the full read, and the reason is counted |
| anything else (absent, `""`, `ON`, ` on`, `Shadow`, `true`, `1` …) | off | the full read, exactly as before |

**Off is proven identical in two ways:**

- **Within the head:** `member-index-reads-off-h14.test.js` traces every storage call (download, properties, upload, delete, listing,
  with its blob name, in order) of each read, on success and error paths (own class, another teacher's class, an unknown assignment, a
  failing user listing, a failing class listing), with maintenance on and off, for 15 values of the setting other than `shadow` / `on`:
  every trace and answer equals the trace and answer with no setting (1,200 comparisons). The reads module is never entered.
- **Against main:** the same kind of trace, collected on the baseline `6fd2f4f6` and on the head for 10 reads × 8 cases (own class,
  another teacher's class, unknown, an unowned class seen by a non-console teacher, single mode, three failing listings) × 6 setting
  values × maintenance on and off: 960 runs and 86,772 storage calls, identical, answers included.

The call sites make this easy to review: each one is `isOff(deps) ? <its original expression> : <the index lookup, given that expression
as its fallback>`.

## 4. The fallback conditions (the trust gate)

Any one of these, and the read uses its full read (in on mode the reason is counted; in shadow the comparison is counted as untrusted):

| Reason | When |
|---|---|
| `maintenanceOff` | maintenance (`MEMBER_INDEX_MAINTENANCE`) is not on in this request |
| `stateUnavailable` | the state document cannot be read (a storage error) |
| `stateMalformed` | the state document is unparseable or of the wrong shape, or its `unmaintained` record is |
| `notSettled` | `lastRepair` is missing, not `complete`, or not **`settled`** (`complete` is never enough: H1-3 §6, §12 item 2) |
| `repairPredatesReads` | the settled repair has no `scanStartedAt` (it ran before this phase) |
| `maintenanceWasOff` | an unmaintained write was recorded after the settled repair's scan began, minus the margin (§5) |
| `nonCanonicalKey` | a class key that is not a canonical id |
| `quarantined` | an entry the state has in quarantine |
| `entryMissing` | an entry that does not exist (never read as empty) |
| `entryMalformed` | an entry that is unparseable or of the wrong shape (never read as empty) |
| `storageError` | a storage error on an entry or on a document the index names |
| `singleTenant` | no tenant (single mode: every class is visible; the teacher index has no key for «everything») |
| `nonCanonicalTenant` | a tenant id the teacher index cannot name |

A live pending token needs no fallback: it marks an id added before its commit, which can only be an extra (H1-3 §12 item 2).

**Empty entries.** A missing entry stays a fallback (a deleted entry cannot be told from a class nobody joined). So the repair now
creates an **empty** entry for every class it scans and for `@unowned` (H1-3 §6 updated). Without this, every teacher whose tenant can
see unowned classes, but whose school has none, would always fall back. A class created after the repair has no member entry until its
first student joins (the writer's strict add creates it) or the next repair: reads of that class fall back until then (§12 item 4).

## 5. Maintenance-off periods: the unmaintained-write record

H1-3 §12 item 2: the reads must fall back «if maintenance is off, or was off at any time after the last complete repair», by recording
maintenance-off periods or by requiring a repair after every switch-on. **Decided by default: record the writes that the index missed.**

- While the reads are `shadow` or `on`, a writer that cannot maintain the index — maintenance off, or a source key the index never holds
  — first records `state.unmaintained = { lastAt }` (a compare-and-set of the state document; the latest time, never moved back). **If
  the record cannot be written, the source write is refused** (fail closed). One process records at most once per 30 s
  (`UNMAINTAINED_MARK_THROTTLE_MS`); a write within that interval is covered by its process's last record.
- The write then gets a **guard**: it refuses to commit once `WRITER_DEADLINE_MS` (2 min) has passed since the record that covers it.
  So every unmaintained commit lands within `QUARANTINE_MS` of a recorded time (the bound H1-3 already assumes for one commit's flight).
- An unmaintained **delete** records nothing: a deleted document can leave only an extra id, never a missing one.
- A reader that sees maintenance off also records (best effort).
- The repair now records `lastRepair.scanStartedAt`. The reads trust a settled repair only when
  `scanStartedAt ≥ unmaintained.lastAt + UNMAINTAINED_MARGIN_MS` (`QUARANTINE_MS` + the throttle, 3.5 min). So after maintenance was
  off with the reads on, the owner repairs again (until settled) and the reads come back. The margin is measured from the scan's
  **start**, not from the repair's end: a long repair whose scan began inside the margin can have missed a late commit, whatever time it
  ended (test «the margin is measured from the repair's SCAN START», mutant H14-F16).
- The mark never moves back: a record carrying an earlier time than the stored one (another process, a slow retry) keeps the latest
  (test «the unmaintained mark never moves BACK», mutant H14-U4).
- **Clock tolerance.** An unmaintained commit lands at most `WRITER_DEADLINE_MS` (2 min) plus the commit's own flight after the record
  that covers it, by the writer's clock. The margin (3.5 min) leaves about **90 s minus that flight** for a writer whose clock is behind
  the repair's. Beyond that, a repair can be trusted although a late commit missed it, and on would serve fewer members until a write
  touches that student or the next repair (§12 item 2). The platform's clock synchronisation is far inside this; the owner also runs a
  periodic `verify` while the reads are on (§10).

**Why this design** (the alternatives considered):

| Alternative | Why not |
|---|---|
| Require a repair after every process start | Instances start and stop by themselves (scale to zero): «on» would almost never serve, and a cold open would not be flat |
| Record maintenance switch-on and switch-off as owner settings or epochs | A switch is a server setting, not a request: no code runs at the switch, and a restarted instance cannot tell a switch from a restart |
| Record the off period itself from any instance | Same: an instance that never runs while the setting is off records nothing, and writes from such a period still happen elsewhere |
| Record unmaintained writes while the reads are OFF too | Every student write in production would gain a state write while everything is at its default (maintenance off); H1-3's «off is exactly the caller's call» would no longer hold |

What the record cannot see is stated in §12 item 1, with the owner rule that closes it.

## 6. Shadow: the comparison and the signal

In shadow mode the full read runs and is served. After it, inside a wrapper that catches everything:

1. the index view is loaded without stopping at the first fallback reason (state, entries, the named documents);
2. for each population the read uses, the H1-2 comparator (`computeMembershipTruth` with the read's predicate, restricted to the read's
   classes, against the loaded entries) and, separately, the read's predicate applied to the documents of both sides;
3. a difference while the gate is clear is re-checked: each differing document is read once more, and when **every** one now differs
   from the copy one side saw **in a field its membership depends on** (students: `userId`, `role`, `archived`, `classId`,
   `sharedClasses`, `transferHistory`, `sharedHistory`; classes: `classId`, `ownerId`), the comparison is counted as **raced** (a writer
   changed it between the two reads), not as a violation. A document unchanged in those fields on both sides keeps it a difference: a
   sign-in stamp or a name change on a student the index lacks is a violation, never a race (Review Fix 1, L1; tests «a race is decided on
   the fields membership depends on» and «a race needs EVERY differing document changed», mutants H14-S4, H14-S5; follow-up FU1: one
   case per race field, «each race field alone makes a race, and an unrelated field does not», mutants H14-R1..R9). A persistent fault
   shows on the next read of the class, when nothing is being written;
4. counters are bumped and, on a trusted difference or any throw, a recent violation is recorded and a warning logged.

**Nothing the shadow does can change the answer, its status or the request's success.** Tested with a comparator that throws, every
read of `platform/member-index/` failing, a synchronous throw from the storage client, a signal that cannot be written (test group D).

**The shadow's time budget** (`SHADOW_BUDGET_MS`, 5 s): the index view, the comparison and the race re-check together. Past it the
response goes out at once with the full read already computed, a `timeouts` count is kept, and the abandoned work's answer is never
counted or recorded (test «the shadow has a TIME BUDGET», mutant H14-S6). Follow-up FU1 (re-review I-a, I-b):
- **The abandoned work is not stopped.** It runs on in the background and can still write the reader's maintenance-off record
  (`state.unmaintained`, §5) when it finds maintenance off; the independent re-review observed that write about 300 ms after a response
  that had timed out at 50 ms.
  It only ever makes the trust check more cautious (a later mark means a repair must begin later to be trusted), never less.
- **The budget is per index lookup, not per request.** Each shadowed lookup has its own 5 s. Progress and the roster make two lookups
  (the teacher's classes, then the class's members), so their shadow can add up to about 10 s to a request. The signal's flush after
  the shadow is outside the budget (best effort, §6: three compare-and-set attempts).

**Counters** per read and per storage location: on {served, fallback by reason}; shadow {trusted equal / different / raced, untrusted
equal / different by reason, throws, timeouts}. **Instances:** each flush also writes this process's line in `instances` — a random id
drawn at the process's start (never the host, a user or a key), its mode (`shadow` / `on`) and the time of the flush — keeping the 20
most recent lines. A process whose reads are off runs none of this code, so it writes nothing: the lines show the processes that still
read through the index. **Instance reporting is best effort** (follow-up FU1, re-review I-c): a process in `shadow` or `on` appears only
when one of its flushes succeeds, and it flushes only after a read. A process whose signal writes fail, or that serves no read, is
invisible in `instances` and in `lastShadowOrOnSeenAt`. That is why the 10-minute wait of the Stop procedure (§10) is a firm rule, not
advice: the signal can show that a process still reads through the index, never that none does. **The signal document** `platform/member-index/reads-signal.json` is flushed best effort (ETag
compare-and-set, three attempts), at most once a minute per process, with at most 20 recent violations. A violation writes it at once,
but at most once a minute per process **for the same class** (or, for a throw, the same read): a persistent fault on a busy class does not
make every shadow read pay a signal write; its counts and its recent line go out with the next flush (test «a persistent fault forces a
signal write at most once a minute per class», mutant H14-S7).
A flush takes its batch first: a count or a violation recorded while a flush is in flight goes to the next flush, and a batch that
could not be written goes back, so nothing is lost or counted twice.

**Privacy.** Counts and opaque keys only: a recent violation holds its time, the read's name, its kind, counts (false negatives,
structural issues, missing, extra), and the first differing class as the first 12 hex characters of its SHA-256. Never a name, an
identity number, a user id, a teacher id or an error message (an error code only). The test «the signal: counts and hashed keys only»
searches the stored document for every id and name of the world.

## 7. The owner route: read-only status

`GET /api/owner-member-index` (owner session, as in H1-3) adds `reads`:

```
{ setting: "MEMBER_INDEX_READS", mode, trusted, reason, unmaintainedLastAt, trustedRepairNotBefore,
  instance: { id, since, reads: { <read>: counters } },
  signal: { since, updatedAt, reads, recent, instances: { <id>: { mode, lastSeenAt } }, lastShadowOrOnSeenAt } | null }
```

`mode` is the mode of the instance that answered. `signal.lastShadowOrOnSeenAt` is the latest time any instance reported reading
through the index (an instance that serves or shadows a read reports within a minute of it).

It writes nothing (test: the store's names and ETags are unchanged by the GET). There is no action that changes the mode: the mode is a
server setting (tests: `POST` / `GET` of `reads`, `mode`, `shadow`, `on` answer 404 and change nothing). The existing POSTs keep the
owner session, the step-up and `recordOwnerChange`.

## 8. Evidence

**Equivalence and shadow (test group B), 500 users (sequential) and 1000 users (four writers at a time, seeded):** a settled index,
then H1-3's writers with injected faults (a 503, a lost response, an ETag conflict, a crash before and after a call, a 503 on an
entry read, a lost entry write, a 503 on a delete), the tokens expired, a repair until settled, coursework added. Then every read on
four classes (a legacy class with capitals, an unowned class seen by a non-console teacher, the class with most shared students, the
class with most moved-out students), each in off, shadow and on on its own copy of the storage: **the three answers are identical; the
shadow has zero trusted differences, zero throws and no untrusted comparison; on serves every read from the index with no fallback.**
A race variant (six writers at a time, no repair after them) keeps the shadow trusted-equal.

**Fallbacks (test group C), at 500 and 1000 users:** not settled (complete with a re-check owed), a repair from before this phase,
maintenance off now, maintenance once off (a student moved into the class while maintenance was off and the reads on: the index lacks
them, on falls back and the roster lists them; a repair inside the margin is still not trusted; a settled repair past the margin is),
a quarantined entry, a malformed entry (shape and bytes), a missing entry, a storage error on the state, on an entry and on a member
document, a malformed state (bytes and shape), no tenant, a tenant the index cannot name, a non-canonical key, one missing entry among
several. In each: **on answers exactly as the full read, serves nothing from the index, and counts the expected reason.**

**Each read proves its own population:** a moved-out student removed from the class entry (an index fault, still «settled») is a
trusted difference for the gradebook and not for the item analysis; an archived student removed is a difference for the roster with
archived students and not for the plain roster.

**Fail-first:** the phase adds a feature, so no defect of `main` is fixed; the tests that pin `main`'s behaviour (the off traces) are
pins. One defect of the phase's own first version was found in self-review and fixed fail-first: a flush of the signal reset the
pending counters after its upload, so a count recorded while the upload was in flight was lost. The test «the signal loses nothing»
failed on that version (`expected { equal: 1, … } to deeply equal { equal: 2, … }`) and passes now.

**Mutation (§9)**, and **cold cost (§11).**

## 9. Mutation campaign

`node scripts/mutate-h14.mjs` plants one defect per mutant in the reads module, the library, or a wired read, and runs the four H1-4
suites. Every fallback condition is removed by its own mutant (15), plus: `complete` accepted for `settled`, the margin dropped,
`@unowned` not resolved, the item analysis' and the gradebook's per-document check skipped on the index path, the moved-out and the
archived population dropped from a read's proof, a shadow failure leaking into the response, a difference not recorded, every
difference taken for a race, the teacher-wide listing wired with no `classId`, the mode parse inverted, an unmaintained write not
recorded, its failed record swallowed, its deadline ignored. The campaign restores every file byte for byte (SHA-256 verified) and
compares `git status` before and after. Review Fix 1 added six mutants: the margin measured from the repair's end (H14-F16), a race when
only some differing documents changed (H14-S4), a race decided on the whole document (H14-S5), the time budget ignored (H14-S6), a
persistent fault's signal writes not throttled (H14-S7), the unmaintained mark moved back (H14-U4). Follow-up FU1 added nine: each race
field dropped on its own (H14-R1..R9, killed by «each race field alone makes a race, and an unrelated field does not»). The run on the final head and the
tests that killed each mutant are in the phase report.

`scripts/member-index-mutation-campaign.h14.test.mjs` keeps the campaign valid (required classes, unique ids, one anchor per file).

## 10. Owner steps (the owner's action, never an agent's)

**Change one setting per save** (Review Fix 1, L3). Changing `MEMBER_INDEX_MAINTENANCE` and `MEMBER_INDEX_READS` in one save is not
safe: while instances restart, an old one can still read through the index while a new one already writes with both settings off,
which records nothing — and that reader then serves fewer members.

**Start:**

1. `MEMBER_INDEX_MAINTENANCE=on` alone (H1-3 §13 step 1). Wait for the restart (a few minutes).
2. Repair until `settled` and verify (H1-3 §13 steps 2–5). This also covers any period with both settings off before, and a restore from
   backup (§12 item 1): **always repair after maintenance comes on, before the reads.**
3. `MEMBER_INDEX_READS=shadow` alone. Nothing changes for teachers.
4. Watch `GET /api/owner-member-index` → `reads` for a representative period (a school week is suggested): `trusted: true`; in
   `signal.reads`, `shadow.trusted.different`, `shadow.throws` and `shadow.timeouts` stay **0**, `recent` stays empty. A few `raced` are
   expected under writes. Any trusted difference or throw: stop (below) and report it; `POST verify` shows whether the index itself is
   EQUIVALENT.
5. `MEMBER_INDEX_READS=on` alone. Watch `instance.reads.<read>.served` grow and `fallback` stay explained (for example `entryMissing` for
   a class created since the last repair).
6. While on: `POST verify` periodically (weekly is suggested) — the check that catches what the gate assumes away (clock skew beyond the
   tolerance of §5, a restore).
7. After maintenance was off for any time with the reads on, `reason` is `maintenanceWasOff`: repair (H1-3 §13 steps 3–5) after
   `trustedRepairNotBefore` until `settled`.

**Stop (rollback):**

1. Remove `MEMBER_INDEX_READS` alone (or set anything other than `shadow` / `on`). Every instance that restarts reads the full read again,
   with no storage step.
2. **Wait until no instance reads through the index:** `GET` answers `mode: "off"`, at least 10 minutes have passed since the save, and
   `signal.lastShadowOrOnSeenAt` is older than the save while teachers are using the app (an instance that still serves or shadows reads
   reports within a minute). **All three are required; the 10 minutes are never shortened**, even when the signal already looks quiet: an
   instance whose signal writes fail, or that served no read, does not report at all (§6, instance reporting is best effort).
3. Only then, if maintenance is to stop too, remove `MEMBER_INDEX_MAINTENANCE` alone (H1-3 §13 step 6). From then on it is a period
   with both settings off: before the reads come back, start again at step 1 of **Start** (repair until settled).

The index and the signal stay (regenerable / operational); nothing is deleted.

## 11. Cold cost (counted on the storage calls, not timed)

Teacher A (a class of 10 students, a moved-out student, a published assignment) among other teachers sharing 500 or 1000 other
students (`read-cost-member-index-h14.test.js`). Downloads of one cold open (an empty H1-1 cache); in brackets the user documents.

| Read | off, 10 teachers / 500 | off, 200 / 1000 | on, 10 / 500 | on, 200 / 1000 | warm off | warm on |
|---|---|---|---|---|---|---|
| gradebook | 524 (511) | 1024 (1011) | 27 (11) | 27 (11) | 13 | 26 |
| reminders | 524 (511) | 1024 (1011) | 27 (11) | 27 (11) | 14 | 27 |
| progress | 545 (511) | 1425 (1011) | 41 (11) | 231 (11) | 11 | 29 |
| roster | 547 (511) | 1427 (1011) | 43 (11) | 233 (11) | 5 | 22 |
| item analysis | 523 (511) | 1023 (1011) | 26 (11) | 26 (11) | 12 | 25 |
| archive | 533 (511) | 1223 (1011) | 49 (22) | 239 (22) | 2 | 28 |
| reconcileRoster | 514 (511) | 1014 (1011) | 17 (11) | 17 (11) | 3 | 16 |

- **On, the user and class documents read are the same at every size** (11 users; the archive checks twice), and no user or class
  prefix is listed. The index adds 3 to 6 reads of its own (the state and an entry per lookup, the teacher entries, the signal's first
  read), the same at every size.
- **Progress and the roster still grow with the other teachers' assignments**: the class-assignment index (phase 12E-B) is not
  authoritative by default and scans every assignment. With it authoritative, progress is 34 and the roster 35 downloads at both sizes
  (flat). **The archive** grows through its pending-grading check (`api/src/lib/pending-grading.js` reads every assignment), outside
  this phase.
- **Warm (the H1-1 cache):** off, a warm open downloads only what changed, but still lists every user (and class) document: one listing
  call whose result grows with the school (one page per 5,000 blobs on Azure). On, a warm open costs about the same as a cold one (the
  index path downloads the named documents directly; it does not list, so the ETag cache cannot be used without a properties read per
  document, which is the same round trip). On a small school a warm off open makes fewer calls; on is flat and lists nothing.

## 12. Known limitations

1. **Writes made with BOTH settings off are not recorded.** With the reads off, every writer is exactly H1-3's (byte for byte), so a
   write with maintenance off and the reads off leaves no trace. If the setting is then switched on without a fresh repair, the index
   may lack those students. **Owner rule (§10):** after any period with maintenance off and the reads off, or a restore from backup,
   repair until `settled` and verify before `shadow` or `on`. The limitation test «LIMITATION … both settings off» shows the gap and
   that the rule closes it.
2. **Clock skew.** The margin tolerates a writer clock about 90 s (minus its commit's flight) behind the repair's (§5), on top of H1-3's
   assumptions (H1-3 §14 item 3). Beyond it, a repair can be trusted although a late unmaintained commit missed it, and on serves fewer
   members for that student until a write touches them or the next repair; nothing in on corrects it by itself. The periodic owner
   `verify` (§10 Start step 6) is the check.
3. **Race classification** is decided on the membership fields only, and only when every differing document changed in them. A real
   index fault whose student is moved (a membership change) between the two reads of the same shadow is still counted as raced: it
   shows again on the next quiet read of that class. A document changed twice, back to the first copy, is counted as a difference: a
   false alarm, never a wrong answer.
3a. **Settings changed in one save** (§10): the restart overlap can serve fewer members. The owner procedure is one setting per save,
   reads off before maintenance off; it is a procedure, not enforced by code (an instance whose reads are off writes nothing, so it cannot
   take part).
4. **A class created after the last repair** has no member entry until its first student joins or the next repair: its reads fall back.
   A teacher with no class has no teacher entry: progress and the roster's class check fall back.
5. **Single mode** (no tenant) always uses the full read for the teacher-classes lookups.
6. **The signal is best effort.** A flush that fails keeps its counts for the next one; the instance counters are lost on restart.
   Counters are per process; the stored signal sums the processes that flushed.
7. **The remaining growth** of progress, the roster and the archive (§11) is the assignment scans', not the members'.
8. **Shadow costs more than off.** A shadow read makes its full read and then the index lookups of on (and, on a difference, one more
   read of each differing document), inside the same request, bounded by the 5 s budget **per index lookup** (two for progress and the
   roster, so up to about 10 s; the signal flush is outside it, §6). Shadow is for a bounded observation period, not a resting state.

## 13. Decisions taken by default (for the owner to confirm or change)

| Decision | Default taken |
|---|---|
| Setting name and values | `MEMBER_INDEX_READS`, exactly `shadow` or `on`; anything else is off |
| Maintenance-off detection | record unmaintained writes while the reads are shadow/on (fail closed), trust a repair only after them plus a 3.5-min margin (§5) |
| Missing entry | always a fallback; the repair creates empty entries for every class and for `@unowned` |
| Shadow difference vs race | a difference whose every document changed between the two reads is counted as raced, not as a violation |
| Signal | `platform/member-index/reads-signal.json`, flushed at most once a minute per process and at once after a violation, 20 recent violations, hashed keys |
| Reads switched | the seven of the H1-1 inventory; the teacher-wide listing is not |
| Single mode | full read for the teacher-classes lookups |
| Shadow period before on | not enforced by code; a school week of zero trusted differences suggested (§10) |
| Race fields | students: `userId`, `role`, `archived`, `classId`, `sharedClasses`, `transferHistory`, `sharedHistory`; classes: `classId`, `ownerId` |
| Shadow budget | 5 s per index lookup for the index view, the comparison and the re-check; past it a `timeouts` count; the abandoned work is not stopped |
| Forced signal writes | at most one a minute per class (per read for a throw) per process; counts never lost |
| Instance reports | a random id per process, its mode, last flush time; 20 most recent in the signal |
| Owner procedure | one setting per save; reads off and confirmed before maintenance off; repair after maintenance on, before the reads; periodic verify while on |
