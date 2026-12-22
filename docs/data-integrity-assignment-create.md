# Assignment create — one submission, one assignment per class

A fix only; no new feature. The same request-key pattern as class creation (`docs/data-integrity-b4.md`, D3) and tutoring
lessons.

## Defect

«إنشاء الواجب» sent no request key and the server gave every create a random id. When the request reached the server but its
response was lost, the wizard reported the class as failed and kept it chosen; the teacher's retry created a **second assignment
in the same class** (students saw it twice). A second request for the same submission that reached the server (a resent request)
did the same.

Reproduced on `a37fd35b`: the same create sent twice → `200` both times, two different assignment ids, two assignment documents
and two «واجب جديد» class notifications.

## Fix

- **Client** (`src/assignments/useAssignmentsController.ts`, `create`):
  - one `requestKey` per wizard submission, from the existing `newRequestKey()`, sent with every chosen class's create;
  - kept for a retry while the wizard stays open after a failure; renewed after every class succeeded, and whenever the wizard is
    left (a wizard opened again is a new submission);
  - a `REQUEST_KEY_CONFLICT` answer is shown for its class and the list is read again.
- **Server** (`api/src/functions/manage-assignments.js` create, `api/src/lib/assignment-create-key.js`):
  - with a key matching `^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$`, the assignment id is derived from
    `sha256(tenant + "\u0000" + classId + "\u0000" + key)`, written in the shape of every other assignment id (8-4-4-4-12 hex). The
    class is in the scope because one submission makes one copy per class with the same key;
  - the request is validated exactly as before (capability, class access, content, every field) — a repeat is never answered for a
    request that would now be refused;
  - the digest of the request's validated values (class, title, instructions, dates, attempts, duration, attempt policy, results
    release, late policy, type, publish, and the content it names: the library item id, or the exam snapshot sent) is stored on the
    assignment as `createRequestDigest`;
  - the assignment is written **create-only**. A repeat (sequential or concurrent) with the same values answers `200` with
    `duplicate: true` and the original assignment, and writes, indexes and notifies nothing more;
  - the same key with **other values** → `409 REQUEST_KEY_CONFLICT`: nothing is created or changed (the bank create's rule);
  - a malformed key → `400 REQUEST_KEY_INVALID`.

## Backward compatibility

- **Without a key** (an older client): a random id and a plain write, exactly as before; the stored document has no
  `createRequestDigest`.
- Stored documents: one additive field, only on assignments created with a key. `summary()` (the teacher list and every response)
  and the student projections do not include it, so no response shape changes besides the optional `duplicate: true`.
- No route, capability or access rule changes: `create` keeps its capability declaration in `api/src/lib/access/route-capabilities.js`.

## Limits

- A repeat that arrives after its assignment was **purged** (archived and deleted with no student work) finds nothing and creates it
  again. A retry is sent seconds after the failure, so this needs a purge in between.
- A repeat after the class was archived or moved to another teacher, or after the teacher lost the capability, is refused like any
  create (nothing of the assignment is returned), although the first request succeeded: the teacher sees the refusal, and the
  assignment already made is in the list (while the class is still theirs).
- ~~The class notification is secondary: if the process stops after the write and before the notification, a repeat answers
  `duplicate` and sends none.~~ Fixed by Phase F2: the notification a published create owes is recorded in an outbox record before the
  assignment is written, and a repeat (or the teacher's next list) delivers it at least once and writes it at most once
  (`docs/data-integrity-assignment-notifications.md`, with its remaining cases).

## Tests

| File | What |
|---|---|
| `api/tests/assignment-create-idempotent.test.js` (25) | A sequential repeat, a concurrent repeat, a forced race where both requests read before either writes, and the same race with two different creation times: one assignment, one notification; the same key in another class and another teacher's identical key in a shared class are other assignments; each value of the request digest changed alone → 409 that returns nothing of the assignment (12 cases); a snapshot with reordered keys is the same request (pin); a library item by reference; a true replay after the class was archived or moved to another teacher → 400 with nothing returned; malformed keys → 400; no key → a new assignment each time (pin); another teacher's class stays refused (pin) |
| `src/AssignmentsPanel.createKey.test.tsx` (4, real `AssignmentsPanel`) | One key for every class of a submission; a retry after a lost response sends the same key; a new submission and a wizard opened again get new keys; a `409` reads the list again; a second click while a create is in flight sends nothing (pin: the existing `busy` guard) |

**Updated deliberately:** `src/AssignmentsPanel.ux5.test.tsx` — the exact create body now includes `requestKey`.
