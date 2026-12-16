# Assignment type (assignments home P4)

Design record for the optional **assignment type** on teacher assignments. It follows assignments home P1–P3
(the home page, grouping, multi-select, reminders and the calendar). Status: implemented on
`feature/assignments-type-p4`, awaiting independent review.

## 1. Owner decisions (2026-12-16)

| # | Decision |
|---|---|
| T1 | **Four types**, one per assignment: `homework` «واجب بيتي», `quiz` «اختبار قصير», `exam` «اختبار», `practice` «تدريب». |
| T2 | **Optional.** An assignment may have no type. Every assignment created before this phase has none; **nothing in storage is migrated**. |
| T3 | **A label, a filter and suggestions.** The type shows beside the title (list and calendar), the toolbar filters by it, and choosing «اختبار» in the create form pre-fills suggested settings (one attempt, results after the due date) that the teacher can change before creating. |
| T4 | **Students see it**: on their assignment card and on the assignment's start screen. |
| T5 | **Editable at any time** from the details dialog, also after students started, like the title (it is presentation only). |

## 2. What the type is not

The type **never decides** a grade, an attempt, a timer, a results release, an access check or a reminder. Grading, the attempt
policy, `resultsRelease`, availability and the lifecycle read exactly the fields they read before. The «اختبار» suggestion
writes ordinary form values (`maxAttempts`, `resultsRelease`) **in the browser, before the create request**; the server stores
what the teacher submits and never derives a setting from the type.

It is also independent of `activityContext` (`training` / `exam`), which the server stamps from a library item and which does
govern the student tools and solution replays. The only link is in the create form (§4, owner request 2026-12-16): a library
item **pre-selects** a type there; the server still stores only what the teacher submits and never derives one.

## 3. Data and API

- Stored field: `assignmentType` on `platform/assignments/<id>.json`, **present only when set** (conditional spread, like
  `latePolicy`). Values are validated by `api/src/lib/assignment-type.js`:
  - `parseAssignmentTypeInput`: omitted / `null` / `""` → none; one of the four → that value; **anything else → 400
    «نوع الواجب غير صالح.»** (never coerced, like `attemptPolicy` and `resultsRelease`).
  - `assignmentTypeOf`: the stored value if it is one of the four, else `""` (an unknown stored value is never guessed).
- `manage-assignments.js`:
  - `create` accepts `assignmentType`.
  - `updatedetails` accepts it next to the title and instructions. **A request without the key leaves the type unchanged**
    (an older client); `""` / `null` removes it. When the key is sent, the audit record `assignment.updateDetails` adds
    `typeChanged` and `assignmentType`; without it the audit record keeps its earlier shape.
  - `summary()` returns `assignmentType` (`""` when none); `SUMMARY_VERSION` 4 → 5, so every cached summary is recomputed once.
- Students: `student-assignment.js` (before and after starting) and `student-dashboard.js` add `assignmentType` **only when the
  assignment has one**, so the responses for an untyped assignment are byte-for-byte what they were.
- No new route, action or capability. `updatedetails` keeps `assignments.content.edit`; `create` keeps its capability.

## 4. Teacher interface

- Create form, first step: «نوع الواجب» (`بدون نوع` + the four). Picking «اختبار» sets one attempt and «بعد الموعد النهائي» and
  shows a status line saying so; the other types suggest nothing. No type → the create request carries no `assignmentType` key.
- **Library items set the type** (owner request 2026-12-16, `src/assignments/libraryAssignmentType.ts`). Choosing a library item
  pre-selects the type it is delivered as, read through the platform's own rule `examActivityContext` (the library record's
  `activityType` first, else the exam's cover): «امتحان» → «اختبار» (with its suggested settings), «تدريب» → «تدريب», neither →
  no type (owner decision 2026-12-16: «اجعل عناصر المكتبة بلا نوع تبقى بلا نوع»). A status line says «حُدّد النوع «…» تلقائيًا لأن عنصر المكتبة …، ويمكنك تغييره.». The teacher's own choice always
  wins, also «بدون نوع»: an item never replaces it. Moving to «امتحاناتي» (or choosing one of the teacher's exams) clears a type the
  library set; coming back to the library restores the selected item's type. In the bundled library (64 items) 17 covers say
  «امتحان» and 47 have no type (they stay «بدون نوع», with no status line); imported items may carry the record's own `activityType`.
- Details dialog («تعديل العنوان والتعليمات»): a «نوع الواجب» select. The type is sent only when it changed, so a title-only edit
  sends the same request as before. The success notice is now «✓ تم تحديث بيانات الواجب.».
- List row: an outlined label with the type's name beside the title (its text names the type; colour is never the only signal).
- Calendar: the item's meta line starts with the type.
- Toolbar: «النوع» filter — كل الأنواع / the four / «بلا نوع». Like search, it narrows the list (and the calendar and the
  selection bar's visible set) but not the home figures or the time chips' counts.

## 5. Student interface

- Assignment card: «النوع: …» as the first item of its details list.
- Start screen: the eyebrow reads «اختبار · محاولة مؤقتة» (type first) when the assignment has a type.
- Structured exam cover (owner request 2026-12-16, shown instead of the start card when the exam has a cover page — the start
  gate and the legacy untimed cover): «النوع» is the first row of the cover's info panel, whatever rows the cover template turns
  on. It is passed as a runtime value (`CoverRuntime.typeLabel`), like the student's name; the teacher's cover preview never
  shows it.

## 6. Evidence

- API: `api/tests/assignment-type-p4.test.js` (real handlers on the in-memory store): value rules; create stores / omits /
  rejects; a typed and an untyped twin differ in nothing else; `updateDetails` sets, changes and removes the type after a student
  started, keeps it when the key is absent (audit unchanged), rejects unknown values without writing; students see the type, and
  an untyped assignment sends no field. `assignment-summary-cache-21g2` pins `summaryVersion: 5`.
- Front end: `src/assignments/assignmentType.p4.test.tsx` (rules, the composer's suggestion and create body, the student card)
  and `src/AssignmentsPanel.type.p4.test.tsx` (row label, filter, calendar, details dialog), and
  `src/StudentExamPage.type.p4.test.tsx` (the structured cover on both paths, the start card, untyped, the teacher's preview), and
  `src/assignments/libraryAssignmentType.p4.test.tsx` (the rule, an item's type and note, the teacher's choice wins, leaving and
  returning to the library). `AssignmentsPanel.ux5` pins the new
  success notice.
- Mutations: 25 planted (6 API, 6 teacher interface, 4 student cover, 9 library link), all KILLED; see the pull request.

## 7. Limits and follow-ups

- The type is not used by reports, the teacher's «اليوم» page or notifications.
