# Phase PN1 — Project notices: reminders, the hand-in and the congratulation

## Problem

A student following a project had no prompt from the platform. Nothing told them:

- that their mark stays hidden until they hand in the project's exam form (owner decision 2026-12-18, `marks-release.js`);
- how far along the form they are, or that the teacher returned it for an edit;
- which stages of the book (or of the other track) are still missing.

Finishing the project brought no word from the platform either. The teacher's only ways to remind a class were a manual
message to each student or a class announcement with no per-student facts.

## Owner decisions (2026-12-18)

| Question | Decision |
|---|---|
| When is a reminder sent? | **Automatically once a week**, and from a teacher's **«ذكّر»** button (one student, or the students shown). |
| Where does it reach the student? | **The bell** (with the device push) **and the conversation with the teacher**: an automatic message, marked as one, with a button to the form / the project. |
| When is the congratulation sent, with which mark? | **When the teacher approves the form**, with the form's mark and the project's mark. Handing the form in sends «سلّمت استمارتك» (bell only). |

## What ships

### 1. The reminder («تذكير بمشروعك»)

The reminder covers one student in one project, and it carries **no mark**. It contains:

- the project's overall progress;
- for each track (the book first): its progress and the stages still to do. Up to five titles are named, then «وغيرها»;
- the exam form:
  - «لم تبدأ تعبئتها بعد (فيها N سؤالًا). علامتك في المشروع لا تظهر لك قبل أن تعبّئ الاستمارة وتسلّمها.»
  - «أجبت عن A من N (P%). أكمل الإجابة وسلّم الاستمارة لتظهر لك علامتك.»
  - «أعادها المعلم إليك للتعديل.»
  - «أغلقها المعلم حاليًا.»
  - «سلّمتها. أحسنت!»
- a link: **«افتح الاستمارة»** while the form needs the student's work, else **«افتح المشروع»**.

Nothing is sent to a student who has nothing left: every required stage approved, and the form handed in (or no form).

- **Weekly:** the hourly reminder sweep (`assignment-reminder-sweep` route, the existing signed workflow; no new key,
  route or workflow) runs the project pass after the assignment and lesson reminders, within the same per-run budget.
  - It reads nothing outside **16:00–20:00 Asia/Jerusalem**.
  - Inside that window it reminds each member (not login-disabled) of each open class whose project form is **open**,
    once per week (the week starts on Sunday). In practice this is Sunday afternoon.
  - A class whose teacher never opened the form, or closed it, gets no automatic reminder.
- **Teacher's «ذكّر»:** on «تقدّم الطلاب», the toolbar has «ذكّر الطلاب», and one student's profile has «ذكّر بالمشروع» in its
  head (the cards and table rows keep their one action, «فتح ملف الطالب», as UX-6a requires).
  - «ذكّر الطلاب» covers the students shown, or the whole class when nothing is filtered, after a confirmation.
  - «ذكّر بالمشروع» sends that student's reminder and says whether it was sent, already sent this hour, or not needed.
  - Neither button is shown for a read-only (archived) class.
  - The action is `POST /api/project-tracker { action: "students.remind", classId, studentIds? }` (at most 200 ids). It
    uses the route's existing capability (`projects.tracker.manage`), tenancy, class and project checks; an archived
    class is refused, as for every write.
  - A student gets at most one teacher reminder an hour.
  - The answer gives counts only: `sent`, `nothing`, `alreadySent`, `notMember`, `failed`, `messages`.
  - It is audited once per click (`project.reminder.send`, with counts).

### 2. The hand-in («سلّمت استمارة المشروع»)

After a committed submit, a bell notice (with push) is sent. It carries the project's mark, which is released at the
hand-in, and only when the teacher has marked at least one stage; otherwise no number is shown. It also says how many
stages are left. There is no conversation message: the student just acted.

### 3. The congratulation («مبارك! أنهيت مشروعك»)

After a committed **approval** of the form, two things are sent:

- a bell notice with the form's mark (`result.mark / result.outOf`) and the project's mark (when any stage is marked);
- an automatic conversation message with «افتح المشروع».

If stages are still left, both say so. An approve that changes nothing sends nothing. If the teacher takes the approval
back, the bell hides the congratulation. A new approval is a new congratulation.

- **One congratulation per standing approval** (fixed after the mutation campaign below). Each congratulation records the
  approval it belongs to (`approvedAt`). The bell shows it only while the form is approved **and** that approval still
  stands. Before the fix, a take-back followed by a new approval showed two congratulations; the older one could carry
  stale marks.
  - A congratulation stored before the fix has no `approvedAt`. It keeps the earlier rule: shown while the form is approved.
  - The conversation keeps both automatic messages, because messages are history.

### 4. The automatic message

The message is written to the conversation the student already has with the class's teacher:

- for the home class: the home conversation;
- for a class the owner added the student to (P11-B): that class's conversation.

It is sent in the class teacher's name, as a teacher message, with `automated: true` and `projectLink: { projectCode,
target }`.

- It is written **only** where that teacher offers messaging (`student-services.js`; when this cannot be decided, no
  message is written) and the class is open. Otherwise the bell carries the notice alone.
- It takes no rate-limit token: the once-only marker bounds it.
- Both sides show «رسالة تلقائية». The student's page shows the button.
- The teacher can delete it but never edit it: the edit is not offered and the server refuses it with `AUTOMATED_MESSAGE`.

## Safety

- **Secondary.** Every notice runs after the authoritative write has committed and never throws. A storage failure is
  logged with the error class only, and never fails or rolls back the submit, the approval or the sweep. This is
  certified with a failing store.
- **Exactly once.** A create-only marker under `platform/reminders/projects/` reserves each notice **before** anything is
  sent. Its name is a SHA-256 of the key, so it holds no ids. The keys are:
  - the week, for the weekly reminder;
  - the UTC hour, for the teacher's reminder;
  - `approvedAt`, for the congratulation.

  The bell event carries the same key as its `dedupeKey`. A retried request or a replayed sweep sends nothing.
- **No mark before the hand-in.** A reminder carries no mark at all. Marks appear only on the two notices sent after the
  hand-in, which is the rule the project page already follows.
- **Own data only.** Each notice is a personal event of the student's own stream, with their own progress, their class's
  stage titles and their own marks.
  - The bell re-checks at read time that the class is still one of the student's open classes and still runs the project.
  - The push re-checks membership and that the class is not archived. Its text is fixed and generic: no number, stage or
    title on a lock screen.
- **Served class only.** A student in two classes that run the same project is reminded only by the class that serves it
  to them (`student-project-classes.js`).

## Files

| Layer | File |
|---|---|
| Notices (content, texts, markers, weekly pass, teacher batch, hand-in, approval) | `api/src/lib/project-tracker/project-notices.js` |
| Event types and fields | `api/src/lib/notification-events.js` |
| Bell projection (visibility at read time) | `api/src/lib/notification-center.js` |
| Push (fixed texts, re-check) | `api/src/lib/push-notify.js`, `api/src/lib/event-push.js` |
| Automatic message view / no edit | `api/src/lib/message-store.js`, `api/src/lib/message-edit.js` |
| Hooks | `api/src/functions/student-project-exam-form.js` (submit), `api/src/functions/project-tracker.js` (approve, `students.remind`), `api/src/functions/assignment-reminder-sweep.js` (weekly pass) |
| Bell (client) | `src/notifications/notificationsClient.ts`, `src/notifications/notificationPresentation.ts`, `src/StudentPortal.tsx` |
| Message tag and button | `src/messages/messagesClient.ts`, `src/messages/MessageParts.tsx`, `src/messages/StudentMessagesPage.tsx` |
| Open the form from a link | `src/projects/studentProjectDrill.ts`, `src/projects/StudentProjectPanel.tsx` |
| Teacher «ذكّر» | `src/projects/ProjectStudentCards.tsx`, `src/projects/studentCardsView.ts`, `src/projects/ProjectStudentDetail.tsx` |

## Tests

- `api/tests/project-notices-pn1.test.js`, using the real handlers on one in-memory store, covers:
  - the texts;
  - the weekly window and keys;
  - the teacher's «ذكّر» for the class, for one student and for a non-member, with and without messaging, and for a
    shared class's conversation;
  - nothing sent to a student with nothing left;
  - the weekly pass: outside the window, once a week, open forms only;
  - submit and approve notices, with no repeat and hidden after the approval is taken back;
  - a failing store never failing the approval;
  - no edit of an automatic message.
- `api/tests/assignment-push-d4.test.js`: the pinned list of pushable types gains the three project types, and the
  generic-text rules apply to them.
- `src/projects/projectNotices.pn1.test.tsx` covers the bell's parsing, wording and target, the message tag and button,
  and the teacher's «ذكّر» (the whole class after a confirmation, none on a read-only class, no «ذكّر» on a card, the
  summary line; the profile's «ذكّر بالمشروع» through the real handler: that student only, then "already sent this hour").
- `src/projects/StudentProjectPanel.drill.12d.test.tsx` (PN1 block): a link with the target «form» opens that project's
  form, and the student's own navigation afterwards never reopens it.
- `api/tests/project-notices-pn1.test.js`, block "PN1 rules proven by mutation": one test per rule that the first campaign
  let through (see below).
- The interface's rules proven by mutation (see "Mutation proof — the interface"):
  - `src/projects/projectNotices.pn1.test.tsx`, blocks "PN1 interface rules proven by mutation" and "the teacher's
    «ذكّر الطلاب» proven by mutation", plus one test in the profile block (a failed send says so);
  - `src/notifications/projectNoticeRouting.pn1.test.tsx`: the real portal, from the bell and from the message's
    «افتح الاستمارة» to the form or the project;
  - `src/projects/StudentProjectPanel.drill.12d.test.tsx`: from the form back to the list and into the same card, the
    project opens, never the form.

## Mutation proof

`node scripts/mutate-pn1.mjs` plants 32 defects, one at a time, and runs the PN1 suites (`api/tests/project-notices-pn1.test.js`,
`src/projects/projectNotices.pn1.test.tsx`, `api/tests/assignment-push-d4.test.js`). It follows `AGENTS.md` §9:
- every mutated file is restored byte-for-byte, verified by sha256;
- a timeout is not a kill;
- the verdict is read from vitest's JSON report.

| Group | Mutants | What is planted |
|---|---|---|
| Once only | R1–R7, F1–F3 | a taken marker counted as free; a reminder or congratulation that ignores its marker; the teacher's key per minute; the weekly key per day; no dedupe key; every approval's congratulation shown; the approval time not recorded or not stored |
| The weekly window | W1–W7 | any hour; the end hour included; the start hour excluded; UTC instead of the school's zone; a closed form; login-disabled students; archived classes |
| No mark before the hand-in | P1–P4 | a mark in the reminder event, in the stored event or in the message; the congratulation kept after a take-back |
| Authority | A1–A7 | a class that does not serve the project; an id outside the class; messaging that is not offered; any number of ids; the bell, the push or the message for a class that is archived or no longer runs the project |
| Content and secondary | P5, N1, N2, S1 | no hand-in notice; a reminder with nothing left; the wrong link; a failed congratulation failing the approval |

**First campaign** on `f4833598`: 15 of 29 killed. The 14 survivors also survived the wider suites (`api/tests`,
`src/projects`, `src/notifications`, `src/messages`: 627 files, 8,204 tests). Each survivor received a test in the block
"PN1 rules proven by mutation".

One of those tests found a real defect, the double congratulation after a re-approval. It failed first on `f4833598` at
`api/tests/project-notices-pn1.test.js:311` (`expected [ …, … ] to have a length of 1 but got 2`), and passes after the fix.
The fix added mutants F1–F3. P4 then needed one more test, for a congratulation stored before the fix.

**Final campaign:** 32 of 32 killed; no survivor, timeout or invalid mutant.

## Mutation proof — the interface

`node scripts/mutate-pn1-ui.mjs` plants defects in the student's and the teacher's screens, one at a time, with the same
engine and rules as the server campaign. It runs 29 test files (293 tests at the start): the PN1 interface tests, the
bell, the messages, the project panel's links, the portal's routing and the teacher's student cards and profile.

| Group | Mutants | What is planted |
|---|---|---|
| Bell: reading and target | B1–B11 | a malformed code or form state kept; an unknown source read as the teacher's; a mark not validated or negative; a bad track kept; a returned or unstarted form leading to the project; the congratulation not a project notice |
| Wording | W1–W10 | a finished track listed; the titles swapped; answered and total swapped; an empty line for a returned or unstarted form; «2 مراحل»; a missing mark shown; the congratulation losing the form's mark, what is left or its mark badge |
| Message | M1–M8 | every link reading «افتح المشروع»; a malformed code or an unknown target making a button; a button with no handler; a deleted message keeping its button or tag; no «رسالة تلقائية» tag; the messages page dropping the link handler |
| Routing | R1–R4 | a notice ignoring where it leads; a message's form link opening the project; the drill dropping its target; the messages page left open |
| Project panel | N1, N2, N34 | every link opening the form; the form never opening from a link; the form opened again after the student left it |
| Teacher | T1–T13 | the whole class sent as a list; a filtered list reminding everyone; a cancelled confirmation sending; batches over 200; «ذكّر» on a read-only class; a failure read as success; the summary losing a count; the profile's button on a read-only class, reminding the whole class, saying «sent» whatever happened or «nothing left» after a failure; the request always carrying a list |

**First campaign** on `1c5b6383`: 19 of 51 killed. No survivor was a defect in the product: every one was a rule no test
checked. Each received a test, listed under "Tests" above; all of them passed on the unchanged code, so they are **pins**,
not fail-first evidence.

Four mutants are **equivalent** and are listed in the script's `EQUIVALENT`, not run:
- B10: only a reminder carries a form state, so a hand-in or a congratulation leads to the project with or without the type
  check.
- N3 and N4: both ways out of a project («العودة إلى المشاريع» and a card's «افتح») clear the landing on the form, so
  dropping one alone changes nothing. Dropping both is mutant N34, which is run and killed.
- N5: the landing's code always equals the opened project's code while the landing is on the form, so the comparison adds
  no reachable case; it stays as a guard.

**Final campaign:** 48 of 48 killed (the 47 that are not equivalent, plus N34); no survivor, timeout or invalid mutant.
Every mutated file was restored byte-for-byte, and `git status` showed only this phase's own files.
