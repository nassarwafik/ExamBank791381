# ES3 — Exam Studio: a direct start and one way to add

Third phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es2.md`). Baseline: `origin/main`
`06b071084ea2a48c7f0d0408d04267faf5e96c56`. No API, storage, grading or exam-format change. The classic layout behaves as before.

## 1. The defect: a bank question asked for in section 2 landed in section 1

The «+» between two questions offered the bank and the AI, but told them nothing: the picker opened on the first section and appended to its end.

- The place is now said when the dialog opens, as the question it follows (`src/studio/insertPlace.ts`), not as an index, so it stays right while the
  dialog is open. The same place is used from every entry: «+», «إضافة سؤال», the professional «إضافة» menu, the command palette.
- The dialog always shows the destination («سيُضاف السؤال بعد السؤال 3 في القسم 2»). Another section chosen there means its end, and the line says so.
- The place is checked again against the latest exam, before and inside the one update. If the question it followed is gone, nothing is added, the
  selection stays, and the new destination is shown. The duplicate check is unchanged.
- Inside a scenario the place is after the scenario's last question, so the scenario is not split. An AI scenario goes to the end of the section.
- The last question added opens, so the next one follows it.

## 2. Starting

- «امتحاناتي» comes first on the page, with «امتحان فارغ» as the main choice, then «متابعة آخر مسودة» (the draft saved last; not a finalized or
  old-format exam). The free-words request panel follows; it used to fill the first screen. Template, import and the AI author stay where they were.
- A new Studio exam has one section and **no placeholder question**. Its title is selected for typing, and the section offers the first question: the
  three common types, every type, the bank, the AI. On a phone the title is not focused, because the keyboard would cover these choices.
- Without the placeholder, nothing kept an untouched exam from being finalized (an empty section is only a warning). The builder now refuses to finalize
  an exam with no question and says so (`src/draftFinalization.ts`); it is still saved as a draft. The shared decision used by the API is unchanged.
- A question just added takes the cursor in its text. While nothing is written in it, its open card lists no errors. They appear once anything is written,
  once the card is closed, or when it is opened from the review; the outline, the review and the finalization count them throughout.
- «+» between two questions is visible without moving a pointer.

## 3. Steps

The simple view names three: «بيانات الامتحان»، «الأسئلة»، «المراجعة والاعتماد». The last one holds the same two pages as before (review, then finalization).
The professional view keeps its four.

## 4. Evidence

- Fail-first on the baseline (`06b07108`), new tests run there: 20 failed, 11 passed. The defect above: `expected ['a1','a2','K1','K2'] to deeply
  equal ['a1','a2']`. The AI dialog defaulted to the first section, and a blank exam kept a placeholder question. The other failures are new behaviour.
- Planted defects: 23, all killed after two tests were added for two survivors (a place kept after a cancelled picker, a place used in another section).
- Chromium, synthetic exams, 360 / 390 / 768 / 1024 / 1366 px, both views: no page overflow, no page error, the question at position 4 of section 2.
- Visual gate: ten pages declared in `docs/ux-r/visual-changes.json`.

## 5. Left as it is

- The API, as before, accepts the finalization of a structured exam without questions if it is called directly. Closing that is an API change for its own step.
- Adding a question **by hand** between two questions of a scenario still puts it exactly there, as before; the exam then reports the split scenario.
- At 768 px the professional bar's title field is overlapped by the outline button. Measured identical on the baseline; it belongs to ES9.
- The daily question card, its menu of settings and «سؤال جديد من نفس النوع» are ES4. Nothing here claims that teachers find this easier: that needs their trial.
