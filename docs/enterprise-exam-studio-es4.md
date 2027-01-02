# ES4 — Exam Studio: the daily question card

Fourth phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es3.md`). Baseline: `origin/main`
`2608be004bb7e1bb3f4ed838de7d010fcf6fd52a`. No API, storage, grading or exam-format change. Live Challenge and the classic layout keep the order of
their question editor; they share the two corrections of §2 and §3.

## 1. One card

- Order: marks, type, text, «إضافة صورة» / «إرفاق كود», the options and the correct answer, «خيارات إضافية», then the next question.
- The two buttons open the media panel at the picture or at the code, and say what is attached («صورة مرفقة», «كود مرفق: C#», and when the picture is
  hidden from the student).
- «خيارات إضافية» holds the formatted content and «عرض السؤال», and leads to the classification, the displayed number and the interactive activity. Folded,
  it names what the question already has there. It is open from the start when the student reads formatted content instead of the text, or when a stored
  display setting has to be repaired.
- «سؤال جديد من نفس النوع» adds, in one click and one undo step, a question with a new id and the type's own defaults, right after this one, with the cursor
  in its text. Nothing is copied (`src/studio/sameType.ts`). One exception, on purpose: a coding question keeps the programming **language**, with that
  language's empty shell, so that a C# exam does not turn into Python. «نوع آخر…» opens every type for the same place. After a question of a scenario
  the place is after the scenario. «تكرار السؤال» stays apart: the intended copy.

## 2. A change of type says what it loses

- The message lists what this question loses (the written options, the key, the tests and so on), what stays, and that it can be undone in the builder
  (`src/questionTypes/typeChangeLoss.ts`).
- Defect corrected: a true / false key set to «خطأ», a chosen programming language and a chosen simulation were thrown away **without a question**.
- An untouched language shell is not authored content, so it neither asks nor counts as written.

## 3. Errors beside their fields

- A question opened with errors it already had shows each one beside its field. A new one shows them after the field is left, or from the review.
- Defect corrected: leaving an empty text by pressing a control below it showed the message between the press and the release. The control moved and the click
  was lost. The message now waits for the end of the press (`src/ui/afterPress.ts`, used by every `Field`).
- Adding an attached code puts the cursor in it; the focus used to fall to the page.

## 4. Evidence

- Fail-first on the baseline, the new test file as first written: 14 failed, 3 passed (duplicate, moving options, silent change of an empty question are pins).
  The three silent losses are defects; most of the others are new behaviour. The lost click was found and measured in Chromium (the click landed on the
  card instead of the button, 2 of 3 runs; after the correction 0 of 3); its unit test is killed by planted defect Q16.
- Planted defects: 22, all killed after one assertion was added for one survivor (a new question turning red while another field is written).
- Chromium, synthetic exam, 360 / 390 / 768 / 1024 / 1366 px, both views: no page overflow, nothing outside the card, no page error; the card's new controls are
  44 px high up to 768 px.

## 5. Left as it is

- Empty option texts are not reported by the existing validation (ES6).
- Uploading the picture itself still happens in the media panel, as before.
- Nothing here claims that teachers find this easier: that needs their trial.
