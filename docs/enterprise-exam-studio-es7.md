# ES7 — Exam Studio: sharing out the marks, and ready ways to start

Seventh phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es6.md`). Baseline: `origin/main`
`8f5a1492e067b8a129c43c26ed6779789124aaea`. No API, storage, grading or exam-format change. The new controls are in the Studio only.

## 1. «توزيع العلامات»

Beside the official total in the exam's outline, in the tools menu and in the command search. One window: what is shared out (the exam or one section), the total,
the smallest part of a mark (1, 0.5 or 0.25), and the way (equally, by section, by question type). Each question shows its marks before and after. Nothing changes
until «تطبيق»; one «تراجع» brings everything back.

- **The total** starts from what the exam or the section is worth now. 100 is never assumed.
- **By section or type:** the teacher writes a total for the groups they want; the others share what is left.
- **Pinned questions** keep their marks. The window shows what is fixed and what is left.
- **Rounding:** when the total does not divide, the first questions get one step more, and the window says how many and how much.

## 2. Sections with their own rule

| Section | In the whole exam | Chosen on its own |
|---|---|---|
| all questions are graded | its questions take part | any total |
| a maximum (`capScore`) | counts as its maximum; its questions are not touched | a total of at least the maximum; above it is allowed and explained |
| the first N answers (`firstNAnswered`) | counts as its maximum; its questions are not touched | each answer gets maximum ÷ N, because the student picks the questions; there is no free total |

When every question stands in sections with a maximum, the window opens on the first such section.

## 3. What is refused, in words

A total too small for one step per question, or that does not fit the step; groups that leave marks over or take too many; a total below the section's maximum;
too few questions for N; a maximum that does not divide by N; a pinned question that contradicts the above; a missing maximum. A refused plan shows no «بعد» and
cannot be applied. The result is also checked with the exam's own validator, and a plan that would add an error is refused.

## 4. Marks that come from parts

A composite question, or a compound one with marks on its parts, is worth the sum of its parts. The plan never changes it.

**Defect corrected:** the existing group action «تعيين العلامة» wrote a mark on such a question. For a composite question this contradicted its parts
(`COMPOSITE_MARKS_MISMATCH`) and blocked finalization. It now leaves it as it is and says so. This applies to the classic layout as well.

## 5. The existing selection, easier to find

«تحديد كل الأسئلة» beside the total selects every question and shows the existing group bar with «تعيين العلامة».

## 6. «بدايات جاهزة» on «امتحاناتي»

Four optional buttons: a short exam, networks 60 and 40, a C# exam, practice. Each opens an ordinary unsaved draft with named sections and no questions. The
networks exam takes the two existing 2026 section presets from `examBuilderState.ts` as they are. «امتحان فارغ» stays first and unchanged.

## 7. Evidence

- Fail-first: the group mark on a composite question, on the baseline: expected no marks error, received `COMPOSITE_MARKS_MISMATCH`; it passes here.
- `src/studio/studioMarksPlan.es7.test.tsx` (20): every size from 1 to 23 questions, three steps and four totals; pins, groups, maxima, optional questions; the
  window on the real builder with the real history.
- Planted defects: 43. 41 killed (five of them after the tests were strengthened). Two change nothing today and are kept as a second guard: the check before
  applying (the updater's own check is tested) and the validator's check (no question type has a rule that a positive mark breaks).
- Chromium, synthetic questions, 360 / 390 / 768 / 1024 / 1366 px: no page overflow, nothing outside the window, no page error.
- Visual gate: the changed pages are declared in `docs/ux-r/visual-changes.json`.

## 8. Left as it is

- The classic layout has no «توزيع العلامات».
- Marks inside a composite or compound question are still set in its card.
- If the exam changes in the very instant of «تطبيق», the plan is dropped and the window may close without a message. Nothing wrong is written.
- Nothing here claims that teachers find this faster: that needs their trial.
