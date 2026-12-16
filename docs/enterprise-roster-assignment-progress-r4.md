# Roster polish R4: «سلّم س من م» in the roster's «الواجبات» column

Status: implemented on `feature/roster-polish-r4`. The counting rule comes from the owner's decisions of 2026-12-16: all seven recommended options of the counting proposal were accepted.

## Question the column answers

How many of the assignments this student owes in this class have they handed in? The teacher sorts by the answer, so the students who need follow-up come first.

Before R4, the cell said «الواجبات (N)». N counted every assignment with a completed attempt, in **any** class and of any status, and had no denominator.

## The rule

The rule lives in `api/src/lib/student-assignment-progress.js` (pure, read-only).

### Which assignments are counted

An assignment of the listed class is counted only when all four conditions hold:

1. **Published now.** Drafts and archived assignments never count (decision 1).
2. **Open.** It has no `openAt`, or its `openAt` is in the past. A scheduled assignment never counts.
3. **Not «تدريب».** Its activity context is not `training` (decision 6).
4. **Not excused.** The class gradebook does not mark this student «معفى» for it (decision 5).

### Due (`due`)

The effective due date has passed. That date is the later of the class date and the student's own extension (`effectiveDueAt`).

An assignment the student handed in early is also due. An assignment with no due date is due only once it is handed in (decision 2).

The due instant itself is not yet due.

### Handed in (`submitted`)

A due assignment with at least one completed attempt. Late attempts, timed-out attempts and attempts awaiting teacher review all count. The rule looks at handing in, never at the mark.

### Missed (`missing`)

`missing` = `due − submitted`.

- `inLateWindow` counts the missed assignments the student can still hand in (decision 3).
- `lateUntil` is the earliest of their late-window deadlines.

### Open (`openNow`)

Counted assignments that are not handed in and not yet due. They appear in the tooltip only, never in the ratio.

### Students who joined late

A **shared** student (P11-A) is not asked for work that fell due before `sharedClasses[].addedAt`.

A home student moved into the class was asked for every assignment of the class, because no move date was recorded. Recording one was decision 4, deferred to a later phase. **R5** now records it (`classJoinedAt`; `docs/enterprise-roster-move-date-missed-r5.md`), and a record without it still counts every assignment.

### Fail closed

A submission document that is listed but unreadable leaves that assignment out of every count and sets `incomplete`.

If the class's assignments or gradebook cannot be read, every row gets `{ unavailable: true }` and the cell says «تعذّر الحساب». A storage fault never shows as «فاتَه».

## Where it runs

`GET /api/students?classId=…` (`listStudents` in `api/src/functions/manage-students.js`) adds `assignmentProgress` to each non-archived row. It does so only for a viewer with `assignments.assignment.view`; without it, the field is absent.

The reads are:

- The class's published assignments, through `loadPublishedAssignmentsForClasses`. This is the same per-class index «متابعة الواجبات» uses.
- The roster's submission documents. The route already read these for the history count, so they cost nothing extra.
- The class gradebook's `scheme.json` and `entries.json` (one read each).

Nothing is written and nothing is migrated. `submittedAssignmentsCount` and the history link are unchanged.

## Display

The display is in `src/students/RosterPane.tsx` and `src/students/assignmentProgress.ts`.

- The cell shows «س / م» left to right (`<bdi dir="ltr">`) and a 56 px bar.
- The tone follows what was missed, not the ratio:

  | Missed | Tone |
  |---|---|
  | 0 | calm |
  | 1 | attention |
  | 2 or more | danger |

  The 2+ threshold is the reports' own «يحتاج متابعة» threshold.
- One sentence serves as both the tooltip and the screen-reader text, for example «سلّم 2 من 4 واجبات، فاتَه واجبان، منها واحد يمكنه تسليمه حتى … وواجب مفتوح الآن». The visual figure is hidden from screen readers.
- With handed-in work, the cell is the history button.
- When nothing is due, it reads «لا مستحقّ بعد».
- **Sort:** «الواجبات» sorts when the server sent counts, and the device remembers the choice.
  - Ascending puts the lowest share first; ties put more missed first.
  - «لا مستحقّ بعد» comes after 100 %.
  - Rows without counts stay last in both directions.
- **Phone:**
  - The card names the cell «الواجبات».
  - The link keeps a 44 px target without growing the card.
  - The sort buttons wrap instead of widening the page.

## Out of scope (owner decisions)

- Recording a move date when a teacher moves a student between classes (decision 4).
- A «فاتهم واجب» figure in the summary strip (decision 7).
- No change to grading, the gradebook, `reviewRequired`, the Runner or any file under `src/assignments/`.

## Evidence

The evidence is in the pull request: focused tests, the mutation table G1–G14, and the real-Chromium U.1 check 14.
