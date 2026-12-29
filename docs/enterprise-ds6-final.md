# DS6 — final validation of 899271d and 9899271

Books: **899271d** «مبنى المعطيات» and **9899271** (shown as exam 899271, «حلول امتحانات بجروت»). Phase DS6 of the DS-EXCELLENCE
mission, stacked after DS0, DS2, DS1, DS3, DS4 and DS5. No id changed against DS5: 0 blocks lost, moved or of another kind; what is added has ids of its own (`-kNN`, `-dNN`).

## 1. Two independent reviews

Each book was read, run and scored by a reviewer that had not written it and was not given the authors' own scores. Head reviewed:
`435404da` (DS5).

| Axis (weight) | 899271d | 9899271 |
|---|---|---|
| Scientific accuracy (20) | 9.3 | 9.7 |
| Pedagogy (15) | 8.8 | 9.2 |
| Examples and explanations (15) | 9.2 | 9.4 |
| Exercises and feedback (15) | 8.7 | 9.2 |
| Visuals and simulation (10) | 9.1 | 8.8 |
| Bagrut readiness (10) | 8.8 | 9.3 |
| UI/UX and accessibility (10) | 8.5 | 8.8 |
| Performance and reliability (5) | 8.5 | 9.2 |
| **Weighted** | **8.9** | **9.3** |

The same reviewers then read the fixes on `8c9687c1`: **9.0** and **9.3**, no blocker, and one serious fault of the fixes themselves:
the new check program called helpers and classes the learner never sees (16 of 79 in 899271d, 10 of 32 in 9899271). A wrapped line of
a trace could also vanish on a phone. Both were fixed and read a third time on `0f0eb918`: **9.1** and **9.3** (9.08 and 9.32). Every
check program compiled and printed what it promises, from the page's text alone. The one fault left, code levels drawn at one
indentation, is fixed after that reading, with three missing check programs and one warning moved before its code; that last step has
tests and a browser check, and no fourth score.

Baseline (DS0, main `1e16c0bb`, scored by the author): 7.9 and 7.3. Neither review found a blocker. Neither book is claimed to be at the target of 9.7:
no teacher, no student and no real device has tested them (section 5).

## 2. What the reviews found, and what was done

| Finding | Done |
|---|---|
| 9899271: a tree cut on a phone, with no sign | A drawing wider than its frame opens on its root and says «الرسم أعرض من الشاشة: اسحبه لترى باقيه» (`DsDraw.tsx`) |
| 899271d: the right option is the second one in more than half the questions | `placeAnswer` in the generator: 57 / 66 / 74 / 55. An option keeps its own id, so no answer key changed. Numbers in order and options that speak of the others stay |
| 899271d: nothing checks the program a learner WROTE | Before the solution, a complete program with a place for the operation, every helper and class it needs, and the exercise's own example, then up to three edge cases, with what each prints: all 82 exercises and 28 similar questions of 9899271. What is proven is the text as the learner gets it, with the operation written at its place and nothing hidden beside it. A question that only asks to trace gets none |
| 899271d: two rules for equal values in a search tree | One rule, said where the condition is first read: equal goes right; the in-order method says what it cannot see |
| 899271d: a complete tree defined too strictly | The exact definition stands right after the book's sentence |
| 899271d: a misprint of the book is corrected only after its code | The warning now stands before the code, on both pages. The book's text itself is kept, as the owner asked |
| 899271d: a trace's long line is cut | The line wraps after a dot or a bracket, and the levels of a narrow panel share a third of its width, so a deeper line always starts further in |
| 899271d: the graph's program uses a method taught a page later; `**` seen in two descriptions; «سلسلة» for a run of values; the odd line «يعود كما كان» | Reworded |
| 9899271: `? :` in worked programs, «1-» in comments (two were left, corrected after the review of this phase), a third level «صعب», a clumsy statement, a production note, no second way in three questions | Fixed; three alternatives added, run in C# |

### Not changed, on purpose
- **The bank stands before «أسئلة وتمارين».** The reviewer asked for the opposite order. «تدريبات الوحدة» is the unit's last page by a
  contract older than this mission (`course899271d.test.ts`), so the order stays and the bank's first page says where to begin.
- **The chip «إثراء تعليمي» on every added block** comes from the shared reader, which other books use.
- **An option of question 3 of exam 2026** keeps its words in brackets: without them the option would be wrong for a node with one child (DS0).
- **Notes about the book's misprints** stay in the pages: they say why our text differs from the printed one.
- **«مكدّس الاستدعاءات»** is the name the site's simulators and the C# lab use; the book says «راصّة» for its own class.
- **Still open, small:** the reason column of a wide table is reached by a swipe on a phone; two buttons are 34 px high on a desktop
  (44 px on touch); question `m01-l02-p02` of 9899271 (a method inside a given class) has no check program; an added program makes a phone page longer, and the similar question stands under its own heading; the book's misprinted code in
  `m03-l04-p01` is copied as printed (the warning stands before it); two pairs of similar questions in 9899271 resemble each other;
  one trace has 112 steps.

## 2b. Points of the independent reviews of PRs 1058, 1060, 1061, 1067 and 1068

Each of those heads was approved; the small points are settled here, so that the approved heads stay as they were.

| Point | Done |
|---|---|
| `m06-l06-p90-b09`: on the page's tree a forgotten `next = 0;` lost only the last newline | a tree with a fourth level, with its own program in real C# (`1 4 6` on one line) |
| `m07-l07-p90-b14`: "two traversals" in the stem, single traversals in the options | the stem no longer says two |
| `m08-l01-p02-b04`: another queue can reverse a queue by rotation | one move out and one move back is asked for |
| `m04-l94-p92-b07`: `copy` not declared; `m04-l04-p90`: `n` waiting calls, not `n + 1` | corrected |
| `m05-l95-p93-b06`: like a unit 8 exercise | the text says what differs: both queues stay |
| three DS0 records without a reason; the DS3 record on solution windows | completed, corrected |
| exam m07: a mistake that reads like the page's own correct code, and one that cannot fail with that solution | reworded |
| the DS4 record's count of checks with changed text; a loss of marks stated as a fact | corrected, removed |
| no test pinned the published text of the exams | `exam-text.sha256.json`: one hash per page, taken from `main` (`09d5b6fe`) and equal to this head's |
| a number that belongs to code inside an Arabic comment (`x = -1`) shown reversed after the DS5 fix | only a number after an Arabic word is isolated |
| lab drawings: place values of 7 digits or more, the type beside the index of a small grid, three names under one tree cell | the drawing makes room; short ones are as before |
| the size test did not cover the call tree | covered |

Not changed, on purpose:

- `InsertLoop` (`m07-l95-p91-b13`) stays under «مبتدئ»: the pages are ordered by level, so moving it would move published ids. The level is an estimate.
- «لا يجب الحفاظ على» and «وبنفس المقدار» in the transcribed exams stay as transcribed (section 5).
- A multiple-choice key that no program output decides is held by the generated-data test only: the authored source is the one place that says which option is right. The reviewers derived these keys by hand.

## 2c. The independent review of this phase

Reviewed at `11962961`: one major point. The PR body holds the verdict on the final head.

| Point | Done |
|---|---|
| 9899271 `m01-l02-p04-k02`: the question lets the chain stand in any order, the check program expected one, so a correct solution was called wrong | the values are printed from the smallest to the largest |
| check programs held edge cases only, so an operation that does nothing could pass | the exercise's example comes first; the generator now refuses a check program that a fixed answer (`true`, `0`, `null` …) or a parameter given back passes. Without the example it refuses five exercises |
| the wrap, the margin and the resize were tested only in their helper | tested where they are drawn |
| a copied trace lost its indentation; a tab counted as one blank | the blanks stay in the text, without width; a tab counts as four |
| the scroll note appeared for a few pixels | from 10 pixels over |
| the similar questions were said to be "at the level" of the exam | «على نمط أسئلة البجروت» |

A check program still does not catch every wrong solution: the page says to compare what was printed, not that the solution is proven.
A label that mixes Arabic with braces and names can read in a shuffled order in the reader's code block, which all books share.

## 3. Checks

| Check | Result |
|---|---|
| `npm run prove:ds-course` | 1,157 programs in real C#, and 407 in their editor form |
| `node scripts/bagrut-course/9899271/check.mjs` | 427 statements, 395 programs, all agree |
| `node scripts/prove-bagrut-csharp.mjs 9899271` | 32 worked programs, 0 failed |
| `build-ds-course.mjs --check`, `build-bagrut-course.mjs 9899271 --check` | up to date |
| Assistant index | 2,819 passages, 2,323,720 text bytes of 2,325,000, with `main` at `36ae4739`; the budget is not raised and other books' passages are the same |
| Lint, types, build, full suite, browser | in the pull request, for its exact head |

Fail-first: the tree test of `dsWide.ds6.test.tsx` and the place test of `final.ds6.test.ts` fail on DS5 (`435404da`).

## 4. Shared files

`DsDraw.tsx`, `DsTraceView.tsx`, `codeLine.tsx` and `activities.css` also serve the C# visual lab. `scripts/build-bagrut-course.mjs` serves every
Bagrut book: it learns the id kind `-kNN`, which no other book uses.

## 5. What is still open

- No teacher of the subject has reviewed the two books, no student has worked through them, and no phone or screen reader was used:
  the browser checks are an emulated screen. The level «مستوى البجروت» is the book's own estimate.
- The assistant's index is one budget for all books and has little room left. Raising it is the owner's decision.
- Points of 9899271 that only the exam's PDF can settle: wording in `m02-l02-p02-b01`, `m03-l02-p02-b01`, `m03-l02-p02-b12` and
  `m10-l02-p03`, the arrows of `m10-l01-p01-b08`, «لا يجب الحفاظ على» (kept as transcribed), and a doubled «(1)» in question 2 of
  mock exams 1 and 3.
