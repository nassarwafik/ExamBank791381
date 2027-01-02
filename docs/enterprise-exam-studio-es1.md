# ES1 — Exam Studio: one official total, an honest readiness (with the ES0 baseline check)

First phase of the Exam Studio simplification (ES0–ES10). Presentation only, inside `src/studio/`. Baseline: `origin/main`
`7de568eb65e9c351e74eb70c5410f11b0e96072d`. Nothing in the grading rules, the finalization decision, saved exams, the API, the bank or
the classic layout changes.

## 1. ES0 — what was checked, and how

The production build of the baseline was driven in Chromium (1366 × 768) against a local stub API with synthetic data. No student, no
deployment, no assignment. Clicks are counted by the script. **Not measured:** human time, hesitation and satisfaction; an automated run
says nothing about them, so no time or usability score is claimed. Typing is not counted as navigation.

| Step (baseline) | Clicks | Note |
|---|---|---|
| «امتحاناتي» → caret in the first question's text | 3 | «امتحان فارغ», open the collapsed card, click the text |
| One multiple-choice question: text, 4 options, key, mark | 9 | 2 of them only add options 3 and 4 |
| Next question of the same type | 2 | opens the palette dialog, then one more click to reach the text |
| One question from the bank | 4 | menu, bank, tick, insert |
| To the review / save draft | 1 / 1 | |
| Finalize | 2 | publish step, then «اعتماد نهائي» |
| Hand-off to assignments | 1 | lands on «الواجبات»; the exam's title is not on the page, so the teacher looks for it again |
| Open a saved exam | 1 | |

Confirmed in the browser:

1. A blank exam starts with one **collapsed** question, already marked «خطأ يمنع الاعتماد»; focus is on the overlay, not a field.
2. The top «إضافة» menu holds the bank and the AI tools only; manual question types are not in it.
3. The insert «+» between cards has opacity 0 until hover or focus (on a coarse pointer it is always shown).
4. The type palette lists the programming patterns before the common types.
5. With question 3 of **section 2** open, the bank's target is **section 1**, and the question is appended to that section's end.

Read in the code, not exercised in the browser: a new exam is not autosaved before its first manual save. Continuing an unclosed draft,
presets, import and the AI author were not driven.

Proposed order, by effect on an ordinary exam: start on a writable field and a manual «إضافة سؤال» (1, 2, 3); the bank's place (5); the
next question of the same type in one click; common types first (4); the exam carried to assignments. These belong to ES2–ES8.

## 2. The two defects

- **Total.** The outline added the raw `question.marks`. For 7 × 10 capped at 60 plus 4 × 10 it said **110** where the grader, the review
  and the student's cover say **100**. It was also wrong for «أول عدد محدد» sections (50 for 30) and for part marks (16 for 20).
- **Readiness.** The share of questions without errors stood for the exam's readiness: «100%» beside a refused finalization when the
  blocker is not in a question. An exam with no questions read «جاهز للاعتماد» in the outline.

## 3. What changed

- `studioMarks.ts` calls the existing authority (`computeTotalMarks`, `sectionMaxMarks`, `questionMaxMarks`). The outline and the review
  show «المجموع المعتمد». Only when a section rule makes them differ do they add «مجموع علامات الأسئلة قبل تطبيق سقف القسم» and why.
- «حالة الأسئلة» and «جاهزية الامتحان للاعتماد» are separate, in the outline and in the review. The second states the number of blockers;
  warnings are called warnings.
- «إصلاح أول مشكلة» leads to the first blocker that has a target: the card, the section, or, for an exam-level issue, the tool that owns it
  (presentation, student tools, cover, quality policy). While fixing, the top bar's next-step button is «العودة إلى المراجعة».
- The publish step states the first three blockers beside «اعتماد نهائي», and both finalize buttons are described by them for a screen reader.

`evaluateExamFinalization` is read, never changed: a blocked exam is refused exactly as before, and an exam without questions, which the
decision allows, is still allowed; the Studio only says that it has no questions.

## 4. Evidence

- `src/studio/studioMarksReadiness.es1.test.tsx`: run on the baseline before the fix, 16 of the first 19 cases failed (for example
  «expected '…110 علامة' to contain '100 علامة'»). One of the 16, the preview case, failed through the outline behind the preview and is now
  scoped to the preview; the preview was already right, so that case is a **pin**. The last case added is a pin for the return button.
- Two expectations in `studioReviewStep.21f6.test.tsx` changed their label only («الأسئلة السليمة» → «أسئلة بلا أخطاء مانعة»): the old
  name covered questions with warnings too. The figures are the same.
- 13 planted defects; the first run left two alive (M2 part marks in the second number, M13 the return offer outliving the review). Both
  tests were strengthened and the two re-run. The pull request holds the table.
- Widths 360, 390, 768, 1024 and 1366: no horizontal page scroll on the outline, review and publish views.

## 5. Limits

- The cards still show each question's own `marks` field; a compound question whose field disagrees with its parts already has its warning.
- An issue whose code the Studio does not know how to place keeps its line in the list without a button, as before.
- The usability target (9.7/10) needs teachers' trials; nothing here claims it.

## 6. Two failures that are not of this phase

On 2 January 2027 two tests of the root suite fail on the baseline itself, without this change: a case of
`src/AssignmentsPanel.timing5a.test.tsx` (a «future» date written as 2027-01-01) and a case of
`src/bagrutScreens/bagrut.tasks.bgr52.test.tsx`. Both pass on the same source with the clock set to 31 December 2026. They were left
alone here (`AGENTS.md` §12: an unrelated failure is not patched inside the pull request); #1107 fixed them on `main`, and this branch
takes that fix by a normal merge.
