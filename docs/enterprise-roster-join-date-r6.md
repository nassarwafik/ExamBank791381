# Roster polish R6: a student created mid-year is not charged for earlier work

Owner decision 2026-12-16 (phase 6, «ابدأ المرحلة السادسة», option «Join date for new students»). This closes the gap noted in R5: decision 4 dated moves only, so a student created directly in a class mid-year was asked for every assignment that fell due before their account existed.

The counting rule is unchanged (`docs/enterprise-roster-assignment-progress-r4.md`). Only the join date of a **home** row changes.

## The rule

A home student's join date is the **later** of:

- `classJoinedAt`: their last move into the class (R5, `docs/enterprise-roster-move-date-missed-r5.md`);
- `createdAt`: their account's creation, written by `createStudentRecord`, the only creator of a student document (single add and bulk import).

As before, an assignment that fell due before the join date and was not handed in is not asked. **Work handed in always counts**, whatever its date, so a date only ever spares a student and never removes work.

A missing or unreadable date is unknown and ignored. With neither date, every assignment of the class counts, exactly as in R4.

A shared row keeps `sharedClasses[].addedAt` (R4). The student's home-class dates are never used for a class they are only shared into.

## Why the creation date is safe

A student cannot have been asked for work that fell due before their account existed. Using it can therefore only remove a «فاتَه» that could not be true.

The only case it treats generously is an account re-created after the fact (for example a deleted and re-added student). There, work that fell due before the new account and was not handed in on it is not asked. This is the fail-safe direction: the column never manufactures «فاتَه».

## No migration

No document is written or backfilled. `createdAt` already exists on every student created by the platform. Records without it read as "unknown".

## Where it runs

`listStudents` (`api/src/functions/manage-students.js`) computes the join date for each home row with `laterIso(classJoinedAt, createdAt)` and passes it to `deriveStudentAssignmentProgress` unchanged. There is no new read: both fields are on the user document already loaded. There is no client change.

## Evidence

- `api/tests/roster-join-date-r6.test.js` covers:
  - creation before and after the assignments;
  - work handed in before creation;
  - both orders of creation and move;
  - no dates, and an unreadable date;
  - a shared row;
  - end to end through the create route.
- The real-Chromium U.1 harness:
  - its seeded students are dated to the start of the year, as a class's own students are;
  - check 16 creates a student after the class's assignments fell due and sees «لا مستحقّ بعد», while a student of the class from the start still shows «س / 4».
