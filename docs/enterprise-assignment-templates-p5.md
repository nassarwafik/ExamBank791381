# Assignment templates (assignments home P5)

Design record for **«ابدأ من قالب»**: ready-made assignment settings, per type, in the teacher's create form. It follows assignments
home P1–P4 (the home page, grouping, multi-select, reminders, the calendar and the assignment type). Status: implemented on
`feature/assignments-templates-p5`, awaiting independent review.

## 1. Owner decisions (2026-12-16)

| # | Decision |
|---|---|
| R1 | **Built-in templates and the teacher's own.** Four ready-made templates come with the platform (one per type); a teacher can also save the settings of a form as a template of their own, stored on the server and reused later. |
| R2 | **Settings and instructions.** A template sets the type, the length of the window until the deadline, the attempts, the attempt duration, the attempt policy, when results are shown, the late policy and the instructions text. It never sets the content (the exam), the title or the classes. |
| R3 | **The proposed values** for the four built-in templates (table below). |
| R4 | **A separate bar.** «ابدأ من قالب» is its own bar at the top of the form's first step. Choosing a type on its own is unchanged (P4: «اختبار» suggests one attempt and results after the deadline). |

### The built-in templates

| Template | Type | Deadline | Attempts | Timer | Attempt policy | Results | Late |
|---|---|---|---|---|---|---|---|
| واجب بيتي | `homework` | after 3 days | 2 | none | حفظ مؤقت واستكمال | فور التصحيح | up to 1 day, 10 % off |
| اختبار قصير | `quiz` | after 1 day | 1 | 15 min | عادي | فور التصحيح | none |
| اختبار | `exam` | after 1 day | 1 | 45 min | صارم | بعد الموعد النهائي | none |
| تدريب | `practice` | after 7 days | 5 | none | حفظ مؤقت واستكمال | فور التصحيح | none |

Each also has an instructions text that says the same in the student's words (for example the exam's: one attempt of 45 minutes,
leaving the page ends it, results after the deadline). They live in `src/assignments/assignmentTemplates.ts` and are never stored.

## 2. What a template is not

- **Not an assignment and not a grade.** Applying a template only fills the form. The create request is the same request as before,
  validated by `manage-assignments.js` as before; nothing about grading, attempts or results changes.
- **Not dates.** A template stores the *length* of the window (`dueAfterHours`, 0 = no deadline). Applying it opens the assignment
  now and sets the deadline that many hours later; the teacher can change both in «المواعيد».
- **Not linked.** An assignment made from a template keeps no reference to it; deleting or replacing a template changes no assignment.
- **Not shared.** A teacher's templates are theirs only (no sharing between teachers or with the owner in this phase).

## 3. Data and API

- New route `POST /api/assignment-templates` (`api/src/functions/assignment-templates.js`), actions:
  - `list` → `{ ok, items, max }` (the caller's templates, newest first);
  - `create { template }` → `{ ok, item }` (the server mints `templateId`, owner and time);
  - `delete { templateId }` → `{ ok, deleted }`.
  Anything else is 400. Students and anonymous callers are 401.
- **Capability:** every action asks `["assignments.assignment.create", "assignments.ready.assign"]`, the same pair as creating an
  assignment (`route-capabilities.js`). No new capability, so no teacher gains or loses anything. The behavioural sweep
  (`certification-route-sweep-p9b1`) covers the route automatically; the tenancy registry lists it as `teacherOwned`.
- **Storage** (`api/src/lib/assignment-templates.js`), modelled on the personal assessment presets (15A):
  `assignment-templates/<ownerKey>/<templateId>.json`, `ownerKey = sha256("assignment-template:" + session subject)[0..32]`.
  The owner is only the session subject; an owner, id or time in a body is never read. Create is create-only (`If-None-Match: *`);
  delete is ETag-conditional. Another teacher's template, a malformed record or an unsafe id is the same plain 404.
- **Validation**, field by field, with the create request's own rules: name 1–60 characters; type one of the four or none;
  `dueAfterHours` integer 0–2160; attempts 1–10; duration 0–1440 minutes; attempt policy and results mode from their fixed sets;
  late policy through `parseLatePolicyInput`, and refused without a deadline; instructions up to 5000 characters. Unknown keys are
  dropped, never stored (a template can never carry an exam, classes or a title).
- **Bounded:** 30 templates per teacher. The count is read before the write, so two simultaneous saves at 29 may both pass (at most
  one over); that is accepted, as nothing depends on the bound beyond the list's size.
- No migration: nothing existing is read or rewritten.

## 4. Teacher interface

- **«ابدأ من قالب»** (`src/assignments/AssignmentTemplateBar.tsx`), at the top of the form's first step: the four built-in templates,
  then «قوالبي». Each template is a card (a button with `aria-pressed`) showing its name, its type and one line of what it sets
  («آخر موعد بعد يوم · محاولة واحدة · 45 دقيقة · صارم · النتائج بعد الموعد النهائي · لا تأخير»).
- **Applying** (`useAssignmentComposer.applyTemplate`) sets the type, the opening (now) and the deadline, the attempts, the timer,
  the attempt policy, the results mode, the late policy (only with a deadline) and the instructions. A status line says what was set.
  The template's type counts as the teacher's own choice: a library item chosen afterwards never replaces it (P4's rule).
- **The teacher's templates** are read once, when the form first opens. If they cannot be read, the bar says so and the built-in
  templates still work. Deleting one needs a confirmation in place («حذف القالب «…»؟ لا يتأثر أي واجب أُنشئ منه.»).
- **«احفظ هذه الإعدادات كقالب»** in the review step: a name and «حفظ كقالب». It saves exactly the form's settings (the window as a
  length in whole hours). At the limit, the button is off and the reason is shown.

## 5. Evidence

- API: `api/tests/assignment-templates-p5.test.js` (create / list / delete, ownership, unknown keys dropped, the limit, every
  validation rule, 401 / 400, malformed and foreign records).
- Interface: `src/assignments/assignmentTemplates.p5.test.tsx`, through the real `AssignmentsPanel`. Covered: the built-in values;
  the summary line; the form → template conversion; refusing a malformed stored template; applying, and the create request it
  produces; late submissions on and off; the teacher's own templates (apply and delete with confirmation); saving from the review
  step; a library item after a template; reading failure; the limit.
- Mutations and validation counts: see the pull request.

## 6. Limits and follow-ups

- No editing or renaming of a saved template in this phase: delete it and save a new one.
- No sharing of templates between teachers, and no owner-provided templates beyond the four built-in ones.
- The built-in values are fixed in the app; changing them is a code change (owner decision R3).
