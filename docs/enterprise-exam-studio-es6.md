# ES6 — Exam Studio: a group of questions pasted as text

Sixth phase of the Exam Studio simplification (after `docs/enterprise-exam-studio-es5.md`). Baseline: `origin/main`
`ebaf6acc8ceb0672d4d7aeebef30ab03251adcda`. No API, storage, grading or exam-format change. The Studio only; the classic layout is as before.

## 1. «لصق أسئلة من نص»

In «إضافة», in «+» between two questions, on the empty exam and in the command search. Three steps in one window:

1. The teacher pastes the text. A short help («طريقة الكتابة») shows the format with an example.
2. An editable preview: text, attached code, options, key and marks of each question. A question can be left out.
3. «إضافة» puts the chosen questions, in order, at the section and place shown. The last one opens. One «تراجع» removes the whole group.

Closing adds nothing; once the preview was edited, closing or going back asks first. The pasted text stays when going back.

## 2. The format

| Written | Read as |
|---|---|
| `- ` or `•` at the start of a line | an option |
| `* ` at the start of a line | the correct option |
| `العلامة: 5` (also `٥`, `2.5`) | the marks; without it, the general marks chosen in the preview |
| an empty line, `---`, a number after the options, or a line after the marks | the next question |
| a text between two lines of three backticks | taken as written: a star or a dash in it is not an option |
| three backticks followed by `csharp`, `python`, `java` or `pseudocode` | the code attached to the question (the existing `codeStimulus`) |
| `\*` or `\-` at the start of a line | the sign itself |

With options it is a multiple-choice question; without, a short answer corrected by hand. No other type is read.

## 3. What is never guessed

- No star, or more than one: the key stays unset and the question cannot be added until the teacher chooses. Removing the correct option unsets it too.
- A line that fits nowhere (after the options, a second marks line, a code block that is not closed…) is shown with its number, its words and what to do. It
  holds the question until the teacher moves it or drops it.
- A line that was read but may be meant otherwise (`-Xmx512`, options lettered «أ)») gets a note that does not hold the question.
- Held back as well: no text, an empty option, two identical options, a single option, marks that are not a number above zero. Identical means the same words:
  `Show` and `show` are two options.
- Limits: 50 questions and 100,000 characters at a time.

## 4. What is reused

The insertion is the question bank's (`StructuredExamBuilder.tsx`): one updater, the place re-checked against the latest exam, all or nothing. The place is ES3's
`insertPlace.ts`. The existing file import (`structuredExamImport.ts`) builds whole exams from JSON or HTML and the AI import reads files on the server, so neither
fits a pasted text. The reader (`src/studio/pastedQuestions.ts`) is pure and runs in the browser; the test asserts that no request is made.

## 5. Evidence

- New behaviour: there is no fail-first run. The reader's and the builder's tests are in `src/studio/studioPaste.es6.test.tsx` (18). One ES3 test lists the ways to
  start an empty exam; the new entry was added to its list.
- Planted defects: 38, all killed, in separate worktrees, each file restored byte for byte.
- Chromium, synthetic text, 360 / 390 / 768 / 1024 / 1366 px: no page overflow, nothing outside the window, no page error; up to 1023 px the window's own
  fields and buttons are at least 44 px high.
- Visual gate: three pages declared in `docs/ux-r/visual-changes.json` (the empty exam gains the entry; on a phone it shows behind the publishing dialog).

## 6. Left as it is

- Device output pasted without the backticks can still hold a line that starts with a star and a space. It is then read as an option; the preview shows it, and a second star unsets the key.
- Empty or identical options written by hand in a card are not flagged by the exam's validator. Changing that would affect saved exams: its own decision.
- Nothing here claims that teachers find this faster: that needs their trial.
