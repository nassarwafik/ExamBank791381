# ES2 — Exam Studio: a simple view and a professional view

Second phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es1.md`). Baseline: `origin/main`
`fb27cb4699bb2c914e5e7c9d29efc87dbb4f3677`. Presentation only, inside `src/studio/`: one editor, one exam model, no API, storage or grading
change. The classic layout is untouched and stays one click away in both views.

## 1. What each view shows

| | Simple | Professional (as before) |
|---|---|---|
| Around the sheet | nothing; the sheet takes the page | outline and properties beside it (width permitting) |
| Bar | official total, save state, outline, undo, «إضافة سؤال», «المزيد», preview, save, next | as before |
| Under the menu | the professional view, redo, commands, properties, and every tool the professional menu has (on a phone, the preview too) | every tool in its place, then the simple view |
| Open card | as before, plus «خصائص السؤال», which opens the same properties panel as a drawer | as before |

«إضافة سؤال» opens the insert bar that already stood between cards, where the question will go: after the open question; else at the end of
the section being set up; else at the end of the exam. Focus moves to its first choice.

## 2. Who starts where

The choice is kept per browser (`tadris.studio.view`), like the layout, and never in the exam.

- **New teacher → simple.** Their list of saved exams *arrived* empty and this browser holds no Studio choice. A failed load is not an empty list.
- **Everyone else → unchanged,** with a one-line offer above the sheet until they answer it, either way, once.
- An earlier choice (layout, experimental tools, view) is never overwritten.

Limits of a per-browser choice: two teachers on one browser share it; a new teacher who creates an exam before the list has arrived gets the
professional view with the offer. Binding the choice to the account would need the API and is not part of this phase.

## 3. What a switch keeps

The canvas keeps its place in the component tree, so the open card, its live field and text, the selection and undo / redo stay as they
are, and the card in view keeps its place on the screen. The exam object is not touched: no history step, nothing to save. A question
with settings the simple view does not show on the card (display number, shared material, classification, attached code, activity, and fields
this version does not know) is edited without losing any of them.

## 4. Evidence

- `src/studio/studioSimpleView.es2.test.tsx`, 17 cases on the real builder and history hook. A new feature, so no fail-first claim. No existing
  Studio test changed.
- 17 planted defects: 16 killed at once. N16 (no fallback where the browser refuses to store) survived because the test's refusal did not
  reach the storage; the test was corrected and the defect is killed.
- Chromium, synthetic data, 360 / 390 / 768 / 1024 / 1366: no page overflow and no overlapping bar controls. The first run found the title field under
  the bar's buttons at 360–768; fixed before the commit. The open card's top edge moved by 0 px on a switch at all five widths.

Counted by script on the same exam with one question open (visible controls, not an opinion about ease):

| | Professional | Simple |
|---|---|---|
| Controls on the screen, 1366 px | 53 | 35 |
| Of them in the bar, 1366 px | 14 | 13 |
| Width of the sheet, 1366 px | 694 px | 760 px (its maximum) |
| Controls on the screen, 390 px | 35 | 34 |
| «اختيار من متعدد» one click after the bar's add button | no (bank and AI only) | yes |

On a phone the two views differ little: the outline and the properties were already drawers there.

## 5. Left for later phases

The steps' names and the first field's focus (ES3); the bank's target section, unchanged here (ES3); the daily question card (ES4). Whether
teachers find the simple view easier needs their trial: nothing here claims it.
