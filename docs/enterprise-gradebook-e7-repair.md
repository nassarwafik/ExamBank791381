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
