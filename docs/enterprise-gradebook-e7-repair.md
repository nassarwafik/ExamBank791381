# E7 review fix 1 — duplicate category IDs

In the legacy read path a repeated category ID replaced a value used in the weighted total. The computation guard on
0b46fb81 stopped the wrong mark but surfaced a temporary storage failure to the teacher. No production records were
inspected. The existence or frequency of damaged documents is unknown.

## Teacher workflow

1. The class gradebook returns 409 GRADEBOOK_CATEGORY_DUPLICATE on a repeated ID. The warning log records the reason
   without names, IDs or marks. Approval and cell edits are refused for the ambiguous scheme.
2. Choose «معاينة إصلاح المعرّفات». The existing class-gradebook GET with resource=scheme-repair requires a teacher
   session, view access, class ownership under the current tenancy policy, grading rights and an active class.
   A project source also needs project access. This request never writes. The first occurrence keeps its ID and
   subsequent occurrences receive fresh IDs distinct from every existing category. The normal save validator checks
   the proposed categories and their sources. The preview contains the normalized proposal, changed positions and
   the scheme ETag. No student marks, roster or author metadata are included.
3. Compare the listed positions, labels and weights. Cancel leaves storage untouched. «حفظ إصلاح المعرّفات» submits
   the reviewed proposal through the existing scheme.save action and its normal capability, validation, approval,
   conditional write and audit checks. A stale version requires another preview. Inspect the new calculation before
   approval. Item IDs and the entries document are unchanged.
4. Existing approvals require separate manual review. Do not guess which duplicate was originally approved. The
   repair cannot alter a frozen snapshot or revoke it. Already released records may still be visible to students.
   Other faults, missing sources, archived classes or unreadable approvals require separate investigation.
   There is no automatic scan, migration, or rollback of stored records. Reverting the code does not undo a save.

## Synthetic verification

Run the gradebook-repair-e7 and gradebook-stored-categories-e7 API tests and SchemeRepair.e7 component tests.
Weights 30/50/10/10 with marks 80/90/100/90 give 88 after explicit confirmation. Test the stale version, a
second teacher, an intervening approval, refused edits, cancel and an unavailable storage backend. Inherited object
keys are rejected as category IDs at validation and computation because they can be mistaken for existing approvals.
The in-memory tests do not simulate a distributed transaction across the scheme and approvals blobs.

## Approved marks and the release decision (E7 review fix 3, RF2-960-3)

The independent review held this PR for one release risk: a class whose stored scheme repeats a category ID **and** already has
approved marks. This section records what happens to such a class, on synthetic documents only
(`api/tests/gradebook-approved-duplicates-e7.test.js`, through the real teacher and student routes and one in-memory store). No real
record was read, counted or changed; whether any such class exists is unknown.

### What the merge changes

On the current `main` code (10ff08a7) the same stored scheme (marks 80/90/100/90, weights 30/50/10/10) is computed as **91** instead of
88, and the teacher can approve every part and the final mark: 91 is frozen and shown to the student. With this PR the computation is
refused, so no part or final can be approved while the IDs repeat: **no new wrong mark can be frozen**. Holding the PR keeps that path
open; merging it changes no approval that already exists.

### A class with a partial or a final approval

| Who | What they see after the merge |
|---|---|
| Teacher, gradebook | 409 `GRADEBOOK_CATEGORY_DUPLICATE`: «تكرّر معرّف قسم في مخطط العلامات. أوقفنا الحساب حتى يراجع المعلّم المخطط.» No table, no computed value. |
| Teacher, «معاينة إصلاح المعرّفات» | 409 `SCHEME_REPAIR_LOCKED`: «توجد علامات معتمدة. يلزم فحصها يدويًا قبل أي إصلاح. لم تتغير العلامات.» No proposal. |
| Teacher, a hand-made scheme save | 409 `SCHEME_REPAIR_LOCKED` (partial approval) or `FINAL_APPROVED` (final approval). Nothing written. |
| Teacher, cell edits, part or final approval | 409 `GRADEBOOK_CATEGORY_DUPLICATE`. Nothing written. |
| Student, «علاماتي» | Exactly the frozen approved snapshot, unchanged (it may hold a value computed under the defect). |

No route writes the approvals document in these cases and no audit event is recorded: the frozen marks stay as stored.

### Stale preview and intervening approval

- A save after another save of the scheme is refused with `STALE_SCHEME`; a new preview carries the new version.
- An approval that appears after the preview (for example written by an instance still running the old code during a deployment) makes
  the save refuse with `SCHEME_REPAIR_LOCKED` before any write; the approval is untouched.

### Limit: separate documents, no transaction

The scheme and the approvals are separate blobs. The save reads the approvals for its lock check and then writes the scheme with a
conditional (ETag) upload; an approval written by another writer between those two steps is not seen by that save, which then succeeds.
The test shows it and shows that the approval is still not rewritten or dropped. With this PR deployed, the route itself cannot create
that approval (approval refuses a scheme with repeated IDs), so the window concerns other writers only, such as an old instance during
the swap.

### Escalation and the gaps that remain

- The teacher reports the class to the owner. There is no in-app path in this state: the approvals panel is not shown while the
  gradebook is refused, and the repair preview is locked.
- `part.reopen` / `final.reopen` (with a written reason, audited) exist in the API, but reopening **removes the frozen snapshot** from
  the approvals document: the history keeps the action, time, actor and reason, and the audit event keeps only the previous approval
  time and scheme revision. Reopening is therefore the owner's explicit decision per class, never automatic, and only after the frozen
  values have been recorded outside the application.
- Not provided by this PR, by decision: an inventory of real records, a migration, an automatic reopen, a teacher view or an export of
  the frozen snapshot in this state, and a transaction across the two documents.
