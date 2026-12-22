# Assignment create — the class notification is delivered at least once, written at most once

A fix only; no new feature. It closes the limit recorded in `docs/data-integrity-assignment-create.md` («the class
notification is secondary: if the process stops after the write and before the notification, a repeat answers `duplicate` and
sends none»). Grading, routes, capabilities and access rules are unchanged.

## Defect

An assignment created as published notifies its class once («واجب جديد», `assignment_published`, class scope). The notification
was written by `recordEventSafely` **after** the assignment's create-only write, as a secondary step that never fails the create.
Two documents cannot be written in one transaction in Blob Storage, so:

- a process that stopped between the assignment write and the notification write (a host restart, a time-out) left an assignment
  that its class was never told about;
- a notification write that failed (storage busy) was logged and dropped;
- the retry of the same create (the wizard keeps its request key after a failure) found the assignment and answered
  `duplicate: true` **without writing anything** — the notification was lost for good.

Reproduced on `57f7303e`: `api/tests/assignment-notification-outbox.test.js` as first written (26 cases), 13 fail there; the first one stops
the process right after the assignment's create-only write, retries with the same key and finds
`expected [] to have a length of 1 but got +0` (no notification in the class's stream).

## Mechanism — an outbox that fits Blob Storage

A transactional outbox writes «the business change» and «the message owed» in one transaction. Here there is none, so the same
guarantee comes from **order** (the pattern of the published-assignment index pointer, `docs/data-storage-inventory.md` §5) and
from a **claim** (the pattern of the message send key, `api/src/lib/message-send-key.js`, and of the coding grading job's delivery
lease). Everything is in `api/src/lib/assignment-notification-outbox.js`.

### The record

`platform/assignment-notification-outbox/<classId>/<assignmentId>.json`

```json
{ "schemaVersion": 1, "kind": "assignment_published", "classId": "…", "assignmentId": "…",
  "classOwnerId": "…", "state": "pending", "recordedAt": "…", "attempts": 0 }
```

Identifiers only — no title, no exam content, no student. While a delivery holds it: `state: "delivering"`, `claimedAt`. It is
**removed** once the notification is written or is no longer owed, so the prefix holds only what is still owed.

### The create (`manage-assignments.js`, action `create`, published only)

1. the published-index pointer (unchanged, strict);
2. **the record, create-only**. A record that already exists (a concurrent or earlier request with the same key) is kept as it is;
   if it is older than half of `ORPHAN_AFTER_MS` its `recordedAt` is renewed by compare-and-set so that nobody takes it for an
   orphan while this request writes the assignment. If the record cannot be written, **the assignment is not created** (`503` for a
   storage conflict, else `500`; both retryable with the same key) — the same rule as the index pointer;
3. the assignment, create-only (with a key) or a plain write (without one), unchanged;
4. **delivery** (below), never failing the create.

A draft writes no record and notifies nothing (unchanged: it notifies when it is published, by `setstatus`).

### Delivery (`deliverAssignmentPublished`)

1. **Claim** the record with an ETag compare-and-set (`state: "delivering"`, `claimedAt`). A concurrent claim changes the ETag:
   the loser stops (`in_progress`). A claim younger than `CLAIM_TTL_MS` (30 s) is respected; an older one belongs to a process
   that stopped and is taken over.
2. **Check again, from storage, at delivery time**:

   | Condition | Otherwise |
   |---|---|
   | the assignment exists | a record younger than `ORPHAN_AFTER_MS` (10 min) is released (its request may still be writing it); an older one is removed |
   | the assignment is in the record's class | removed, nothing sent |
   | the assignment is published (not a draft, not archived) | removed, nothing sent |
   | the assignment is not older than `MAX_DELIVERY_AGE_MS` (7 days) | removed, nothing sent («a new assignment» is not announced a week late) |
   | the class exists and is not archived (`status` or the older `active: false`) | removed, nothing sent |
   | the class has the owner it had when the assignment was created (`classOwnerId`) | removed, nothing sent (the class moved to another teacher) |
   | the repairing teacher is allowed (`allow`, see «Who delivers») | released for someone who is |

3. **On a repair** (a retry, a list, or a claim taken over), **search the class's stream** for a notification already written —
   the same dedupe key, or any `assignment_published` of the same assignment (its own re-publication by `setstatus` included) —
   newest first, back to the assignment's creation time (less a 5-minute clock margin), at most `SCAN_LIMIT` (200) events. Found →
   the record is removed, nothing is written. More than 200 newer class notifications (it cannot be proven either way) → nothing
   is written (a second «واجب جديد» is judged the worse error) and the record is removed.
4. **Write** the event with `recordEvent` and the dedupe key the create always used, `published:create:<id>:<createdAt>` (from the
   stored assignment, so every deliverer of the same assignment writes the same key; `recordEvent`'s own check of the newest 20
   events still applies). A failure is logged as before (`notification.event.failed`, type and scope only) and the record is
   **released** (pending): it stays owed.
5. **Remove** the record (ETag-conditional on the claim). A failure leaves it `delivering`; the next repair after the claim expires
   finds the event (step 3) and removes it.
6. **Push** to the students' devices (unchanged: only for a newly written event, generic text, visibility re-checked, bounded in
   time). The push comes after the record is removed, so the claim covers only the event write. How long the request waits for it
   depends on the path (below, «Waiting for the device push»).

### Waiting for the device push

- **The teacher's list** waits for the pushes of all its deliveries `LIST_PUSH_BUDGET_MS` (2 s) **in total**. Every event is stored
  and every record removed before the list answers, exactly as before; only the wait for the push service is bounded. A push not
  finished by then goes on unawaited: Azure Functions does not guarantee work after the response, so it may be cut off — the
  notification is in the bell regardless, only the device alert may be missing. A bounded wait was chosen over not waiting at all
  for that reason (a push started and never awaited could be cut off every time). Before this, each delivery waited the push's
  own 8 s budget: three owed records and a push service that did not answer held the list 24 s
  (`assignment-notification-outbox.test.js`, «a push service that never answers…»: within the budget plus 1.5 s; it timed out at
  20 s on `c12f6b81`).
- **The create and a repeat of it** keep the push's own budget (8 s, `NOTIFY_TIME_BUDGET_MS`), as the create always had: they
  deliver one notification, and the teacher is already waiting for that request.

### Who delivers

| Path | Who | Extra check |
|---|---|---|
| the create itself, right after its write | the creating request | — (it was validated in the same request; the class and the assignment are still read again) |
| a repeat of the create with the same request key that finds its published assignment (`duplicate: true`) | the same teacher (the id is derived from the teacher, the class and the key) | the repeat passed the whole create validation first: capability, class access, class not archived — a repeat after the class was archived or moved is refused (`400`) and repairs nothing |
| the teacher's list of assignments (`GET /api/assignments`) | records of classes in the teacher's space only; at most `MAX_EXAMINED_PER_LIST` (10) of them read per list, starting at a random place among them; at most `MAX_REPAIRS_PER_LIST` (3) deliveries per list | only the teacher **who created** the assignment (in multi-user / managed mode); a managed session only while it may create assignments (`authorize` on the create capabilities: «would deny» and «could not decide» repair nothing — in the enforce mode and in the observe mode alike, where both still answer `allowed`; nothing is recorded as an observation, and the question is asked without a logger, so a list that was not refused writes no `access.denied` / `access.observe.would_deny` line) |

No route, capability or access rule changes: `GET` keeps `assignments.assignment.view`, `create` keeps its two capabilities.
The list's repair never changes or fails the list (an unreadable outbox is logged and skipped).

## Guarantees

- **Exactly once is not available**: the assignment, the record and the class's stream are separate documents with no
  transaction between them.
- **At least once** for every published create whose record was written (every create since this change: no record, no
  assignment), **as long as** a retry of that create or a list by its teacher comes within 7 days, and the facts in «Check again»
  still hold then.
- **One visible notification per assignment**, except in the remaining cases below. A repair writes nothing when the class's
  stream already holds this assignment's publication; concurrent deliverers are serialized by the claim.
- **Never an invalid one**: every condition is read from storage at delivery time, after the claim.
- **Idempotency of create unchanged**: the same key with the same values answers `duplicate: true` with the original assignment
  (and may now also deliver what it still owes); other values → `409 REQUEST_KEY_CONFLICT`, nothing written.

## A stop at each step (tests: `api/tests/assignment-notification-outbox.test.js`)

A stop is simulated by the storage itself: after the chosen write commits, every later storage call of that request fails.

| Stopped after | Stored state | Repaired by | Result |
|---|---|---|---|
| the index pointer, before the record | a stale pointer (ignored by readers) | the retry creates everything | one assignment, one notification |
| the record, before the assignment | a pending record, no assignment | the retry creates the assignment and delivers; without a retry, a list after 10 minutes removes the record | one notification, or none (no assignment) |
| the assignment, before the claim (the original defect) | assignment + pending record | the retry (`duplicate`) or the next list | one notification |
| the claim, before the event | assignment + record `delivering` | a retry or list **after the 30 s claim** (a retry within it answers `duplicate` and waits) | one notification |
| the event, before the record's removal | assignment + event + record `delivering` | a retry or list after the claim: the search finds the event and removes the record | still one notification (also when 30 newer class events came after it) |
| the event write reported a failure but committed (a lost response) | assignment + event + record released | the next retry or list: the search finds it | still one notification |
| the event write failed | assignment + pending record | the next retry or list | one notification |
| the record's removal failed | assignment + event + record `delivering` | the next list after the claim | still one notification |

Concurrency: two simultaneous retries, a retry and two lists, and two simultaneous first requests (a double click) each give one
notification; the earlier forced races of `assignment-create-idempotent.test.js` still give one.

## Remaining cases (stated, not hidden)

1. **No retry and no list.** An owed notification waits for its teacher's next retry or list. A teacher who neither retries nor
   opens the assignments page within 7 days leaves it undelivered (the record is removed by that teacher's first list after that,
   and stays while there is none — case 6).
2. **A deliverer that stalls longer than the 30 s claim** while another one takes over: a second notification needs more than the
   stall. `recordEvent` itself checks the newest 20 class events for the same dedupe key just before it writes, so the stalled
   deliverer writes again only if it had **already passed that check** (it stalled between the check and its write) when the other
   one wrote; a deliverer stalled earlier finds the other's event and answers «already delivered». Writing one event takes
   milliseconds; the push is outside the claim.
3. **More than 200 newer class notifications** before the repair: nothing is sent (cannot be proven unsent).
4. **A request that stalls more than 10 minutes between its record and its assignment write**, while a list removes the record as
   an orphan in that window: the record is gone when the assignment appears, and the create's own delivery finds nothing to
   deliver. The renewal in step 2 of the create covers a request that *starts* after the record became old; this one does not.
5. **The class moved to another teacher, the class was archived, the assignment was unpublished, archived or deleted** before the
   repair: by design nothing is sent. An unpublished assignment that is published again notifies through `setstatus` (its own
   path); the repair then finds that notification and adds nothing.
6. **A record nobody may repair stays for ever.** A managed teacher who lost the right to create assignments repairs nothing from
   the list, and the list leaves the record before reaching the 7-day check, so passing 7 days removes nothing: the record stays
   until that teacher may again (then a list removes it as too late, or delivers it within the 7 days). The same holds for the
   records of a teacher who never opens the list again, and of another teacher's assignment in a class no one else may repair. They
   cost nothing beyond the listing (and at most 10 reads per list of a teacher whose classes hold them). Removing them needs the
   sweep below — an owner decision.
7. **Other notifications keep the previous best-effort behaviour**: `setstatus` draft → published, a deadline extension and the
   other producers of `recordEventSafely` are unchanged (a stop between their write and their notification still loses it). Only
   the create-as-published path goes through the outbox.
8. **Assignments created before this change** have no record: nothing is ever re-sent for them (backward compatible: no retroactive
   notifications).

## Timer sweep — designed, not built

A timer would remove case 1 but needs owner approval (no new trigger type, no new infrastructure in this phase). The cheapest
design reuses what exists: the hourly signed sweep route already run by `.github/workflows/assignment-reminders.yml`
(`api/src/functions/assignment-reminder-sweep.js`) would, after its reminders, list `platform/assignment-notification-outbox/`
and call `deliverAssignmentPublished(…, { repair: true })` for a bounded number of records **older than the claim**, with no
teacher `allow` (the checks of «Check again» decide: class active and with the same owner, assignment published, not too old).
Trade-off: it delivers without a teacher's request (the authority is the stored facts, not a session), and it changes a workflow
and a production route — a governance change, so it is left to the owner.

## Cost

- A published create: one record write before the assignment; the delivery reads the record, claims it (one write), reads the
  assignment and the class, writes the event (as before), removes the record (one delete). A repeat that finds its assignment:
  one record read (nothing more when it was already delivered).
- A teacher's list: one listing of `platform/assignment-notification-outbox/` (normally empty or nearly), then, only for records in
  the teacher's classes:
  - one read of the assignment for each record examined, **at most `MAX_EXAMINED_PER_LIST` (10) per list**, whoever may repair
    them. Before Review Fix 1 this was unbounded: the reviewer measured 10 reads per list for 10 records of another teacher in a
    shared class, and 50 for 50, on every list. Bounded now (`assignment-notification-outbox-lib.test.js`: 50 such records → 10
    reads); the place a list starts moves at random, so a teacher's own record behind many others is still reached by a later list;
  - for at most three of them, a delivery: record read, claim (one write), assignment and class reads, the event (when sent), the
    record's removal (one delete) — or, for a record younger than 10 minutes whose assignment does not exist yet, a claim and a
    release (two writes) on every list until it is 10 minutes old;
  - the wait for device pushes: at most 2 s in total.

## Backward compatibility

- No change to the assignment document, the event document (same fields, same dedupe key), the student bell, or any response.
- A new prefix only (`docs/data-storage-inventory.md` §4); nothing to migrate. Old assignments and notifications are read as before.

## Tests

| File | What |
|---|---|
| `api/tests/assignment-notification-outbox.test.js` (33) | fail-first (3); a stop at each step (9); the checks at delivery time: class archived, assignment unpublished then republished, draft, archived, deleted, class moved, another teacher in a shared class, too late (8); concurrency and compatibility: concurrent retries, a retry with lists, a double click, the dedupe key after a delivery and a repair, a draft (pin), a create without a key, an assignment from before the outbox (pin), an unreadable outbox (8); Review Fix 1 (5): a record that cannot be written refuses the create (500 with its Arabic message, nothing written; the retry creates and notifies once), a contended record (503 with its Arabic message), a shared class given to another teacher by the legacy owner setting (neither list sends), three deliveries per list, a push service that never answers (the list answers within its 2 s budget, the events stored) |
| `api/tests/assignment-notification-outbox-lib.test.js` (23) | the record holds identifiers only; deliver once; owner changed; archived class (both flags); missing class; class mismatch; a teacher not allowed keeps it owed; a fresh claim respected, an expired one taken over; an invalid record left alone; more than 200 newer events; a failed write keeps it owed; an existing record never reset; a managed teacher with and without the create capability (enforce mode); Review Fix 1 (9): observe mode — «would deny» and «could not decide» repair nothing, allowed repairs, no access warning from the repair's question; exactly 200 newer events still sends once; renewal of a record older than 5 minutes (a younger one untouched); no device push for an event already written; at most 10 reads per list; the moving start reaches a teacher's record behind 30 others |

**Updated deliberately:** four tests that drive the create through stubbed storage (`attempt-lifecycle-b2a`, `manage-assignments-total-marks`,
`student-tools-t1`, `scenario-19g`) get a stub for the new record step (`recordAssignmentNotificationOwed: async () => {}`), exactly as they
stub the index pointer step; their assertions are unchanged.
