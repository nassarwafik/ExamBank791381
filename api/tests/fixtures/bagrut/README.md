# Synthetic class workbook for «بجروتي+» tests

**Everything in this directory is synthetic.** No real student, teacher, identity number or grade appears here, and none may ever
be added: the repository is public (design record `docs/enterprise-bagrut-bgr-plan.md` §11; the owner's brief, hard rule 1).
`api/tests/bagrut-fixture-bgr1.test.js` enforces it: every text of every file must be a column header, a word of the fixed
vocabulary, a student named `תלמיד בדיקה NNN`, a teacher named `מורה לדוגמה X` or an identity number `000000NNN`; any other text
fails the root test suite. Real workbooks never enter the repository or an agent session.

| File | What it is |
|---|---|
| `workbook-model.json` | **The source.** Every cell of every sheet: text, number, or a formula with the value Excel shows for it; merged ranges; sheet names. One cell per line, so a change reads as a change of cells. |
| `sample-class-workbook.xlsx` | Built from the model by `node scripts/build-bagrut-fixture.mjs` (inline strings, stored ZIP, fixed timestamp, no personal metadata). The test rebuilds it in memory and fails on the first differing byte. Never edit it by hand. |
| `sample-class-workbook.saved.xlsx` | The same workbook opened and saved by a spreadsheet application (LibreOffice 24.2, headless `--convert-to xlsx`): deflated parts, `sharedStrings.xml`, rich-text runs inside one string. Real workbooks look like this one, not like the built one. Pinned by hash; regenerate it only together with the model. |
| `workbook-columns.json` | What each column is — a questionnaire, a subject's computed final, an entered final, an empty «required grade» column — written by hand from the header texts. The importer of BGR4 must find the same mapping from the workbook alone. |
| `expected.json` | The correct results under the seed rule set, and the list of planted defects with their places. |

## Where it comes from

The owner supplied a synthetic workbook that copies the layout of the school's workbook (a merged title cell with class and teacher, a
weights row above the header row, a different header row and column order per sheet, one sheet with a class column, computed «final»
columns) with random grades (seed 791381) and planted defects. BGR1 turned it into the model (owner decision 10 of the design record)
and added:

- **the missing planted defect** — the first student of sheet `יב 01` also appears as the last row of sheet `יב 03`, with one different
  grade;
- **two fully graded students** at the end of sheet `יב 01` (138 and 139), because the random data has almost no subject with every
  component graded. They hold the brief's worked example (42 with 85 → 55, 41 with 85 → 54), a sum that is exactly 54.5, and a History
  row where only the weights differ (the workbook says 55, the correct final is 50).

## The seven planted defects

| # | Defect | Where |
|---|---|---|
| 1 | A final formula reads a column of another subject | sheet `יב 02`: the Hebrew final takes its 50 % part from the Arabic grammar column |
| 2 | A formula with a broken reference | sheet `יב 02`: the Arabic final (`#REF!`), and Arabic 5 units, which depends on it |
| 3 | Formula weights that disagree with the weights row | sheets `יב 01` and `יב 03`: History uses 70 % + 30 % and skips the first exam; the row says 35 % + 35 % + 30 % |
| 4 | Blank component cells treated as zero | all sheets (463 final cells) |
| 5 | Text in a grade cell | sheet `יב 02`: `חסם` once (`AP8`), `חשד` twice (`U11`, `U15`) |
| 6 | The same student in two sheets | identity `000000101`: `יב 01` row 7 and `יב 03` row 19 |
| 7 | A title cell naming another class than the sheet tab | sheet `יב 03`: the title says `יב 02` |

## The expected results

`expected.json` was computed **independently of the engine**: a separate script outside the repository, exact fractions, the weights
typed from the table of the owner's brief (not read from `src/bagrut/seedRuleSet.ts`). The same script re-evaluated every formula of
the owner's workbook with Excel's rules (a blank is 0, text is `#VALUE!`, `ROUND` half away from zero) and reproduced every value the
workbook shows, which is how the «Excel shows» values of the added rows were obtained.

For each student it lists the raw grades and statuses, and for each subject with a recorded grade or a workbook final: the state, the
final, pass / fail, what is missing, the weighted points so far, and the minimum required grade. `differences` lists every workbook
final that is not the correct one, with the reason (`blankTreatedAsZero`, `weightsDiffer`, `crossSubjectReference`, `brokenReference`,
`dependsOnError`, `textInGradeCell`).

`src/bagrut/engine/fixture.bgr1.test.ts` holds the TypeScript engine to these results, and `api/tests/bagrut-engine-shared-bgr1.test.js`
the compiled engine the API uses. The hand-worked cases are in `src/bagrut/engine/engine.bgr1.test.ts`.

## Changing the fixture

1. Edit `workbook-model.json` (and `workbook-columns.json` if a column changes). Synthetic values only.
2. `node scripts/build-bagrut-fixture.mjs`, then save a copy through a spreadsheet application as `sample-class-workbook.saved.xlsx`.
3. Recompute `expected.json` independently of the engine, and update the two pinned hashes in the guard test.
