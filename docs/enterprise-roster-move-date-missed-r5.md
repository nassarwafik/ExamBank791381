# Roster polish R5: the move date and the «فاتهم واجب» figure

The two decisions that R4 deferred (owner decisions 4 and 7, 2026-12-16, in the counting-rule proposal):

- **Decision 4:** a move of a student into another class records when it happened, and the «الواجبات» count uses that date.
- **Decision 7:** the roster's summary strip gains a «فاتهم واجب» figure that filters the roster.

The counting rule itself is unchanged (`docs/enterprise-roster-assignment-progress-r4.md`).

## Decision 4: `classJoinedAt`

### Writing it

The student document gains an optional field, `classJoinedAt` (ISO time). Two routes change a student's home class, and both write it in the same compare-and-set that changes `classId`, with the same instant as `updatedAt`:

- `moveStudent`: the bulk «نقل» (`bulkAction` / `move`);
- `updateStudentProfile`: the edit form with another class. It serves both the teacher's `update` and the owner's «تعديل الطالب».

An edit that keeps the class, and a move to the class the student is already in, write nothing. Creating a student writes nothing.

### Reading it

`listStudents` passes `classJoinedAt` as the student's `joinedAt` to `deriveStudentAssignmentProgress`, only for rows of the student's home class. A shared row keeps `sharedClasses[].addedAt`, as in R4.

The rule does not change: an assignment that fell due before the join and was not handed in is not asked. Work handed in before the join still counts as handed in.

The date never reaches the client. `publicStudent` lists its fields explicitly, and this one is not among them.

### No migration

A record without the date is treated as "unknown", and every assignment of the class counts, exactly as in R4. This covers students created in the class and students moved before R5.

An unreadable value is also treated as unknown, never as a reason to drop work.

Nothing is backfilled, and no stored document is rewritten except by a real move.

## Decision 7: «فاتهم واجب»

### The figure

The strip's sixth figure counts the current (not archived) students whose count says at least one assignment was missed (`missing > 0`). An assignment still in its late window counts as missed, as it does in the column.

- Tone: danger.
- Zero reads as a quiet zero.
- While the roster loads it reads «—», like the other figures.

### When it appears

The figure exists only where the server sent counts (`stats.missedAssignment` is then a number):

- A teacher without the assignment capability sees the five figures as before.
- A class whose counts were unavailable also sees five.

### The filter

Like the other figures, pressing it filters the roster (`statusFilter = "missedAssignment"`). The choice is remembered on the device. The chip names it («المعروض: فاتهم واجب»), and pressing it again shows everyone.

A remembered «فاتهم واجب» on a class without counts shows everyone. It never produces an empty list for a filter that counts nothing.

### Layout

| Width | Columns |
|---|---|
| Desktop | One row of six |
| Tablet (768–1023 px) | Three columns, two rows, no empty cell and no wrapped label |
| Phone | Two columns, as before |

## Evidence

**Tests**
- `api/tests/roster-move-date-r5.test.js`: the routes write and read the date (bulk move, the edit form, no-op cases), its effect on the count, an unknown or unreadable date, and the shared-class date kept apart.
- `src/students/rosterPolish.r5.test.tsx`: the figure, its tone, the zero, its absence and the filter callbacks.
- `src/TeacherPlatform.classesStudents.hardening.test.tsx`: the count and filter on the real page, and the remembered filter without counts.

**Browser check:** `scripts/check-classes-students-browser-u1.mjs` check 15, at four widths. It covers the figure against the seeded counts, the columns per width, no wrapped label, the filter and its chip, axe, and 44 px targets on touch.

**Visual gate:** `docs/ux-r/visual-changes.json` declares the strip's change on the students page and its focus / hover / menu scenes.
