# ES8 — Exam Studio: saving, review and the hand-off to the assignments

Eighth phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es7.md`). Baseline: `origin/main`
`cd84c969c88a565c40273af600a7db24a829b5c4`. No API, storage, recovery-policy, grading, permission or exam-format change. The new messages are in the Studio only.

## 1. What the save status says

| Status | When |
|---|---|
| «لم يُحفظ بعد» | the server has never held this exam |
| «جارٍ الحفظ…» | a save is running |
| «محفوظ» | the server holds what is on the screen |
| «تعذّر الحفظ» | the last save failed: no answer from the server, or a refusal with its reason |
| «تعارض نسخ» | the server's copy changed since it was opened, and the teacher has not chosen yet |
| «تغييرات غير محفوظة», «نسخة مسترجعة» | as before |

The stored states (`examHistory.ts`) are unchanged. The three new ones are read from facts the controller already had (`src/studio/saveFacts.ts`).

## 2. One alert, on every step

A failure or a conflict is shown above the page on all four steps, with one action: «إعادة المحاولة» (the same kind of save) or «حل التعارض». It says that the
changes are still in this page. Other messages are still shown beside it.

**Defects corrected:**
- a failed save or finalization pressed on «الإعداد», «المراجعة» or «النشر» showed no message there; it was drawn on «المحتوى» only;
- a failed autosave was written in the success colour, and the message stayed after the next autosave succeeded;
- closing «تعارض في الحفظ» forgot the conflict: no way back was offered, and the next autosave asked the server again and was refused again. Now the conflict
  stays until the teacher chooses, and autosave waits.

## 3. Work before the first save

Autosave keeps its rule: it only updates a draft the server already holds, so it can never create an empty or a duplicate exam. Instead, once the exam has a
question, the Studio says that it was never saved and offers «احفظ المسودة الآن» until the first save. After that the draft is saved automatically. An empty exam gets no reminder.

## 4. Review

Blockers come first, then warnings, in two lists with their own headings, counts and meaning. The analysis (marks by section, types, levels, difficulty) is behind
one line in the simple view. The professional view shows it as before.

## 5. After finalizing

- **«تم الاعتماد، لم يُعيَّن للطلاب بعد»** only when it is known: the exam was created in this session (or saved as a copy), it is final and saved, and the
  assignments workspace was not opened since.
- **Otherwise** «تم الاعتماد», and that finalizing alone does not assign it to a class. The server's list does not say, for an ordinary exam, whether an
  assignment was made from it, so nothing is claimed.

## 6. «الانتقال إلى الواجبات»

A finalized and saved exam goes along: the existing wizard opens with that exam chosen and **no class chosen**. The teacher chooses the class and the dates and
reviews before creating. Nothing is created, assigned or published by the move. It is consumed once, never stored, and dropped by any other navigation. If another
exam is open by then, the workspace says so. The server's permission checks are untouched.

Shared files touched for this: `src/App.tsx`, `src/TeacherPlatform.tsx`, `src/assignments/useAssignmentsController.ts` (small additions beside the same mechanism for a lesson).

## 7. Proposed separately, not done here

**Recovering an exam that was never saved.** The browser already writes a local backup of it, scoped to the teacher, but a new exam gets a new id at every start,
so after closing the page the backup is never offered. Offering it changes the recovery policy and needs its own scope and review. Suggested scope: list on
«امتحاناتي» the local backups of the signed-in teacher only, never another teacher's; with a date; opening and deleting are explicit; an expiry; no automatic
upload. Until then the message for a failed save tells the teacher to keep the page open.

## 8. Evidence

- Fail-first on the baseline, three cases: no message for a save error on the publish step; the message of a failed autosave still there after the next one
  succeeded; a second refused request after the conflict was closed. All pass here.
- `src/studio/studioSave.es8.test.tsx` (18): the facts, the alerts on the four steps, the review in both views, the publish sentence, the wizard, and two
  journeys through the real `App`.
- Planted defects: 36. 34 killed (five after the tests were strengthened). Two change nothing from the interface, because «الانتقال إلى الواجبات» is shown only for
  a finalized and saved exam; they stay as a second guard.
- Chromium, synthetic data, 360 / 390 / 768 / 1024 / 1366 px: never saved, lost connection, conflict, saved, finalized, wizard. No page overflow, no alert outside
  the window, no page error.
- Visual gate: eight Studio pages change, all declared in `docs/ux-r/visual-changes.json`. No other page changes.

## 9. Limits

- «لم يُعيَّن بعد» cannot know about an assignment made from the same exam in another tab during the same session.
- A lost connection is recognised only when a save is attempted; there is no connection monitor.
- The classic layout keeps its own messages.
- No teacher trial; no claim about ease of use.
