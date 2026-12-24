# B7 — a student's code in the book's editors belongs to the student

B6 (`docs/enterprise-student-book-drafts-b6.md` §7) reported a finding outside its scope: the other drafts of the course book's tool bar
are still kept per device. These are «محرر C#» (`eb.csharpEditor.draft.v1:<courseId>` and its «أمثلتي»), «محرّر SQL», «محرّر XML»,
«محرّر HTML و CSS», «محرّر Regex», «محرّر زمن التشغيل» and the C# visual run's trace-table columns (`labTraceTables`). On a shared
device the next student sees the previous student's code in those editors.

The owner decided on **2026-12-24** («مرحلة B7 صغيرة لاحقًا») to bind these drafts to the student in the way of B4–B6:

- an opaque owner;
- fail closed when no owner can be read;
- never another student's data;
- removed at the student's own sign-out;
- the teacher's book unchanged;
- exams hold none of these drafts.

Nothing else changes. No API route, server data, grading rule, coding question, coding version semantics, Runner, C# lab grading path,
Monaco engine or completion gate is touched, and neither are the service worker, the offline lab page or any budget. Every draft stays
on the device, presentation only (AGENTS.md §10).

## 1. Inventory (baseline `da0715a4`, B6 merged)

The question for each item: does it hold what the learner wrote (content, so it is bound to the student) or only how the page looks
(a preference, so it stays per device)?

| Data | Name before B7 | Writer / reader | Holds | B7 |
|---|---|---|---|---|
| «محرر C#» program of a book (with its open files and input) | `eb.csharpEditor.draft.v1:<courseId>` | `CSharpEditorTool` via `csharpDrafts.ts`; 0.4 s after a change and again when the editor closes | the learner's program | **content**: per student and book (§2) |
| «محرر C#» «أمثلتي» | the same name + `:examples` | the same | up to 10 named programs | **content**: follows the program's name |
| «محرّر SQL» / «محرّر XML» | `eb.sqlEditor.draft.v1`, `eb.xmlEditor.draft.v1` | `SqlEditorTool`, `XmlEditorTool` via `webLabDrafts.ts`; at every change | the learner's text | **content**: per student |
| «محرّر HTML و CSS» | `eb.webEditor.draft.v1` | `WebEditorTool`; at every change | the page and its style sheet | **content**: per student |
| «محرّر Regex» | `eb.regexEditor.draft.v1` | `RegexEditorTool`; at every change | the pattern and the values to accept and to reject | **content**: per student |
| «محرّر زمن التشغيل» | `eb.runtimeEditor.draft.v1` | `RuntimeEditorTool`; at every change | the learner's code | **content**: per student |
| Trace-table columns of the C# visual run | `examBankViewPref:labTraceTables` (devicePrefs) | `useTraceSpecs` (the C# editor and its player) | method names and expressions the learner typed (up to 120 characters), keyed by an FNV-32 fingerprint of the program | **content**: the expressions are the learner's own text, and the fingerprint tells which programs were opened. Per student |
| C# studio preferences, including completion «عرض» | `smartassessCSharpStudio` | `csharpStudioPrefs.ts` | layout, font, theme, completion on or off | **preference**: per device, unchanged |
| Automata lab studio preferences | `smartassessAutomataLabStudio` | `automataLabStudioPrefs.ts` | layout | **preference**: unchanged |
| Visual-run motion | `examBankViewPref:labTraceMotion` | `LabTraceView` | a speed | **preference**: unchanged |
| Reading settings, theme and the like | various | — | no learner text | **preference**: unchanged |
| The offline lab page `/lab.html` | `eb.csharpEditor.draft.v1:offline-lab` (+ `:examples`), `labTraceTables` | `OfflineLabPage` → `CSharpEditorTool` | the learner's own programs | **unchanged** (§3, B7-Q2) |

Already bound before B7 and not touched: the network lab (B5), the book's diagram editor and «ابنِ الشبكة» (B6), project drawings and
«✓ حُلَّ» marks (B4).

## 2. Binding

The owner is B4's `deviceDataOwner(id)`, 32 hex characters, never the id. Each name now has a v2 form:

| Draft | v2 name |
|---|---|
| C# program | `eb.csharpEditor.draft.v2:<owner>:<courseId>` |
| C# «أمثلتي» | the same name + `:examples` |
| SQL | `eb.sqlEditor.draft.v2:<owner>` |
| XML | `eb.xmlEditor.draft.v2:<owner>` |
| HTML + CSS | `eb.webEditor.draft.v2:<owner>` |
| Regex | `eb.regexEditor.draft.v2:<owner>` |
| Runtime | `eb.runtimeEditor.draft.v2:<owner>` |
| Trace-table columns | `examBankViewPref:labTraceTables.v2:<owner>` |

Notes on the names:

- The C# program stays per book, so the course id appears in clear. It is a catalog course, nothing of the student's, and the visited
  marks already carry it (B4 §2).
- The text editors keep one draft per student, just as there was one per device.

The names are **decided at the source**:

- `src/studentTools/bookCodeDraftNames.ts` has no imports, so the tool bar's chunk does not pull in `deviceData`.
- `toolBarCodeDraftKeys(book, owner)` and `bookCSharpDraftKey(courseId, owner)` apply B5/B6's three-way rule:

| Owner given | Result |
|---|---|
| none (undefined: the teacher's reader) | the device-wide names, exactly as before |
| `""`, an id, or anything that is not an opaque owner | **no name**. Nothing is kept or read, and there is **no fall back** to a v1 name |
| an opaque owner | the student's own names |
| (not a book, any owner) | **no name at all**, whatever owner is given |

Tests pin each name in `deviceData.ts` (written by the sign-out) equal to the one the tool bar writes. They also pin each device-wide
name equal to the one in `csharpDrafts.ts` / `webLabDrafts.ts`.

How the names reach the editors:

- **The owner** travels the B6 path: StudentReader → LearningReaderWithTraining (student only) → LearningReader → CourseToolDock → StudentToolDock.
- **The C# name** is computed in CourseToolDock, as before.
- **The others** are computed in StudentToolDock, and each editor gets a new `draftKey` prop. The text editors default to their
  device-wide name, so earlier callers keep CE5/WL/RT1. `CSharpEditorTool` gets `traceStore` (default: the device-wide store) and
  `keepOnClose`.
- **The trace store** `""` keeps nothing and reads nothing. The specs are then held for the page only.

**Another student in the same tab**

- Every code editor is keyed by its draft name. A new name means a new editor: no text, no «أمثلتي», no open files and no undo carry
  over.
- When the owner changes, the dock clears what it handed to its tools: a book example for C#, code for the runtime editor, a machine
  for the automata lab, a network to draw.

The real app does not reach this path, because the portal unmounts at every sign-out. It is defence in depth.

**A student's own C# draft is held like a project's** (`keepOnClose`, B4's `pendingDrafts`):

- A change not yet written (inside the 0.4 s pause) is held as pending.
- The sign-out writes it before it asks, so it is asked about.
- The clean-up drops it, so it is never written after the sign-out. Without this, the editor's write on close would have put the
  program back on the device when the portal unmounts.
- Without an owner (the teacher's book, the offline lab page) the editor keeps CE5's behaviour.
- The other editors write at every change, so nothing of theirs is ever pending.

## 3. Drafts from before B7, and the offline lab page

**Pre-B7 drafts.** The v1 names may hold a teacher's work or any learner's work from before B7, and their owner cannot be known. As in B5
and B6, a student's page never reads, moves or removes them. The student's sign-out and the housekeeping (`tidyLegacyDeviceData`)
leave them. They remain the teacher's book drafts. A student's code from before the update is not shown to them again (B7-Q1).

**The offline lab page** `/lab.html` has no sign-in and makes no API request (owner decision §24). It has no student to bind to, so its
draft `eb.csharpEditor.draft.v1:offline-lab` and its trace columns stay per device and are never removed by a student's sign-out (B7-Q2).
The book's link to it («مختبر C# في صفحة مستقلة») opens that page; what the student writes there is that page's draft, as before.

## 4. The teacher

Unchanged and pinned by tests:

- The teacher's reader passes no owner, so every editor keeps its device-wide draft.
- CE5's write when the C# editor closes is kept.
- The trace columns stay in `labTraceTables`.
- The Chromium scripts of earlier phases that read `eb.sqlEditor.draft.v1` and `labTraceTables` use the teacher's book and are
  unaffected.

## 5. Exams

An exam's tool bar (`StudentExamPage`, `ExamPreview`) gives no `labHandoff`, so none of the names exists there: **no name, whatever owner
or C# name a host passes**. A source guard test checks that neither page passes a book prop. Unit tests and the Chromium run check that an
exam's C# editor reads and writes nothing, given a student's owner and a student's C# name.

## 6. The sign-out

`clearStudentDeviceData` («الخروج وحذفها») also removes:

- every `eb.csharpEditor.draft.v2:<owner>:…` of the student (each book's program and «أمثلتي»);
- the student's five text drafts;
- the student's trace columns.

Only the student's own drafts are removed. Another student's drafts, the device-wide drafts and the offline lab page's draft are never
touched. With no readable student, nothing is removed.

**It asks first** (`signOutQuestionOfSession`, B7-Q3) when one of the student's own code editors holds something:

- a C# program with text, or a non-empty «أمثلتي» list;
- a SQL, XML or runtime text;
- a page or a style sheet;
- a pattern, or values to accept or reject.

Empty drafts and the trace columns alone do not count.

**What the question says.** It is one sentence in Arabic, right to left, naming the editors that hold something, in the tool bar's order
and with the menu's labels: «محرر C#»، «محرّر SQL»، «محرّر XML»، «محرّر HTML و CSS»، «محرّر Regex»، «محرّر زمن التشغيل». It says the code is
kept in this browser only. When C# is listed, it adds how to keep a program: «الأدوات» → «محرر C#» → «الملفات والمسودّة» → «حفظ ملف ‎.cs».
A test reads each of these labels from the rendered screen. «C#» is isolated left to right (U+2066…U+2069), so it is never drawn as «#C»;
the Chromium run measures this.

**«أمثلتي» and the trace columns are named too** (owner decision of 2026-12-24, B7-Q7). «الخروج وحذفها» removes them, so the question
says so, in the same line and only when they hold something of the signed-in student's (`bookCSharpExtras`: a non-empty «أمثلتي» of any
book; columns kept for at least one program). They are named in the C# editor's entry, by the labels on screen («أمثلتي» in the files
panel, «جدول التتبّع» in the visual run's player; a test reads both from the screen):

- with a program or «أمثلتي»: «محرر C#» (بما فيه «أمثلتي» وأعمدة «جدول التتبّع»), or only the one of the two that holds something;
- columns with no program and no «أمثلتي»: they still never ask on their own. When a question is asked anyway, the C# editor gets its own
  entry in its tool bar place, «محرر C#» (أعمدة «جدول التتبّع»), with no way to keep a program (there is none). If no other code editor holds
  anything, that entry is one more line, before the «✓ حُلَّ» line.

The way to keep a program («حفظ ملف ‎.cs») is unchanged: it keeps one program, and each program of «أمثلتي» can be opened and kept the same
way.

**Where it goes in the question.** It is the last line of `more`, after B5's lab network, B6's drawing and B6's exercises. The first
item asked about gets its full text and every later one gets a line. B4's «✓ حُلَّ» line stays last. Without code drafts, the earlier
questions are exactly as before (pin).

**Pending C# writes.** The student's own C# prefix (`eb.csharpEditor.draft.v2:<owner>:`) is flushed before the question and dropped at
the clean-up. This applies to the signed-in student only, and never with an empty name, which would match every pending draft by prefix.

## 7. Owner questions and decisions

The owner answered B7-Q1, B7-Q2 and B7-Q4 on **2026-12-24** in the question window, each with the recommended answer, and decided the
sign-out's wording (B7-Q7) the same day. B7-Q3, B7-Q5 and B7-Q6 remain the proposed defaults below.

| # | Question | Status | Decision / default | Alternatives |
|---|---|---|---|---|
| B7-Q1 | Device-wide code drafts written before B7 (C#, SQL, XML and the others) | **Owner decision 2026-12-24 (approved)** | **Left to the teacher.** Never read, moved or removed for a student; still the teacher's book drafts (§3) | Removed by the student housekeeping (could lose a teacher's work). Moved to the first student (the leak itself) |
| B7-Q2 | The offline lab page `/lab.html` (no sign-in) | **Owner decision 2026-12-24 (approved)** | **Per device.** Unchanged, never removed by a student's sign-out (§3) | Removed at any student's sign-out (the page is not the student's, and could be the teacher's). Bound to a student (the page has no session by decision §24) |
| B7-Q3 | Does unsaved code make the sign-out ask first? | Proposed default | **Yes**, in one combined line, like a drawing (B4/B6) and the lab (B5), consistent with the owner's B4–B6 decisions. The C# program can be kept in a file; the other editors' text cannot | Removed without a question (less friction, but a silent loss) |
| B7-Q4 | Trace-table columns: content or preference? | **Owner decision 2026-12-24 (approved)** | **Student content.** Bound to the student and removed at sign-out, because they hold the learner's expressions and a fingerprint of the programs opened | Per device (a preference); a student would see the previous student's column names for the same program |
| B7-Q5 | C# studio and completion «عرض», automata lab studio, motion | Proposed default | **Preferences.** Per device, unchanged | Bound per student (no learner content in them) |
| B7-Q6 | The teacher's code drafts | Proposed default | **Unchanged** (device-wide, CE5/WL/RT1/V23); no student reads them since B7 | Bound to the teacher's own owner |
| B7-Q7 | «الخروج وحذفها» also removes «أمثلتي» and the trace columns: does the question say so? | **Owner decision 2026-12-24** | **Yes, named explicitly** in the same line, only when they hold something of the student's (§6) | Not named (the question covered the program only) |

## 8. Evidence

### 8.1 Fail-first

`src/student/codeDrafts.b7.test.tsx` uses only APIs that existed before B7: the real `StudentReader`, `StudentShell` and teacher
`LearningReaderWithTraining`. It ran unchanged on a detached worktree of `da0715a4`: **11 failed, 2 passed (the 2 `PIN:` tests)**.
On the head: 13/13. The one later edit to it is a type cast (`as [Editor, string][]`) so `tsc -b` accepts a loop variable; behaviour is
unchanged.

| Test | Failing assertion on `da0715a4` |
|---|---|
| «محرر C#» / «محرّر زمن التشغيل» / SQL / XML / HTML و CSS / Regex: B opens it without A's code (6) | `expected 'A-SECRET-csharp' not to contain 'A-SECRET'` (and the same for each editor) |
| C# «أمثلتي» never listed for B | `expected [ 'برنامج أ' ] to deeply equal []` |
| A's «الخروج وحذفها» leaves none of A's code | `expected 'eb.csharpEditor.draft.v1:899371={"v":…' not to contain 'A-SECRET'` |
| A C# change made a moment before the sign-out is never written after it | `expected 'eb.csharpEditor.draft.v1:899371={"v":…' not to contain 'A-SECRET'` |
| The teacher's device drafts are never opened for a student, and stay | `expected 'TEACHER-csharp' not to contain 'TEACHER'` |
| No readable student keeps nothing | `expected 'eb.csharpEditor.draft.v1:899371={"v":…' not to contain 'A-SECRET'` |

New-behaviour suites (not fail-first, because they use B7's APIs):

- `src/student/deviceData.b7.test.ts` (14);
- `src/studentTools/codeEditors.b7.test.tsx` (17).

### 8.2 Mutation

38 mutants, one at a time. After each run the file was restored byte for byte and checked by SHA-256, and `git status` was clean
afterwards.

- 35 were killed on the first run.
- Three survived: M20, a dropped C# change whose timer still fires; M22, an empty trace store still read; M31, no owner reading a bare
  prefix. The tests were strengthened, and all three were killed on the re-run (handoff report).
- No mutant timed out.

### 8.3 Bundle

Exact gzip bytes at level 9, as the guard measures them.

| Measure | `da0715a4` | `15b7af1f` (before review fix 1) | `c9b40a11` (review fix 1, before main `8fe464dc` was merged) | budget |
|---|---|---|---|---|
| Initial JS | 122,039 | 122,034 | 122,045 | 128,000 |
| Reader first load | 43,431 | 43,435 | 43,444 (+13; 588 left) | 44,032 |
| `StudentToolDock` chunk | 34,474 | 34,664 | 34,666 | lazy |
| `CSharpEditorTool` chunk | 22,561 | 22,708 | 22,708 | lazy |
| `deviceData` chunk | 2,469 | 2,786 | 2,889 | lazy |
| `StudentPortal` chunk | 76,314 | 76,700 | 76,876 | lazy |

The Reader's first load has little room left: 588 bytes. Review fix 1 added 9 bytes to it and 11 to the initial JS; the new words of the
sign-out's question are in the lazy `StudentPortal` chunk (+176). The figures of the merged head are in the pull request.

No budget changed.

### 8.4 Chromium

Real Chromium was run on the head bundle and on the baseline bundle. One browser context stood for one shared device: the teacher went
first, then students A and B. Viewports: 360×740, 820×1180 and 1280×800. No program was run, so neither the lab nor the Runner was
exercised; the C# lab itself is desktop only.

On the head, every viewport passed:

- A never sees the teacher's code, and B sees neither A's nor the teacher's.
- A's code comes back for A.
- The sign-out dialog is right to left, inside the viewport and without sideways scroll. It lists the editors and the C# instructions,
  and «C#» is drawn left to right three times.
- A pending C# change is written before the question. «البقاء» keeps; «الخروج وحذفها» removes all of A's drafts, and nothing is written
  after the sign-out.
- B's drafts and the device-wide drafts stay.
- A reader with no student keeps nothing. The teacher's drafts are as before.
- An exam's tool bar, given a student's owner and C# name, keeps and reads nothing.

On the baseline, every viewport failed at the first check: A sees the teacher's C# code.

### 8.5 Review fix 1

The independent review was CLEAN WITH RECOMMENDATIONS. Review fix 1 closes its two test gaps and applies the owner's wording decision
(B7-Q7).

- **Wording (B7-Q7).** `src/student/deviceData.b7rf1.test.ts` (4 tests). Run against the code of `15b7af1f`: 3 failed with the expected
  text missing, for example `expected 'على هذا الجهاز ما كتبته في محرّرات ال…' to contain 'ما كتبته في محرّرات الكتاب: «محرر C#»…'`; the
  fourth calls the new `bookCSharpExtras` (not fail-first). On the head: 4/4.
- **Reset buttons (review LOW-1).** `src/studentTools/codeEditors.b7rf1.test.tsx`: in a student's book, «ابدأ من جديد» of «محرّر SQL»,
  «محرّر XML», «محرّر HTML و CSS», «محرّر Regex» and «محرّر زمن التشغيل», and «مسح المسودّة» of «محرر C#», delete the student's own draft
  only; the teacher's device-wide draft and another student's stay byte for byte (6 tests). The same file ties «أمثلتي» and «جدول التتبّع»
  to the screen (2 tests). The six reset tests pass on `15b7af1f`: they are **pins**; the reviewer's mutant R06 is their proof.
- **Book example columns (review LOW-2).** `src/studentTools/csharpEditor.b7rf1.test.tsx` (3 tests, pins): a student's book example starts
  with the class teacher's columns when the device-wide store, or another student's, keeps columns for the program, and with the student's
  own when the student's own store keeps them. The reviewer's mutant R21 is their proof.
- **Mutation.** 38 mutants, one at a time, restored byte for byte and checked by SHA-256 after each run; `git status` clean afterwards; no
  timeout. The reviewer's R06 and R21 are now **KILLED** (by the SQL reset test and the device-wide-store seeding test). 17 new mutants
  (N01–N17: each reset aimed at the device-wide draft or at nothing, and the wording's conditions) and the author's 19 mutants of the
  files touched (M18–M21, M24–M38; M32 re-anchored to the new line) were run. 37 were killed on the first run; N17 (the columns-only line
  after the «✓ حُلَّ» line) survived, the wording test was strengthened, and N17 was killed on the re-run.
- **Chromium** (360×740, 820×1180, 1280×800; the reviewer's harness, extended): PASS on every viewport, no page error. A's dialog names
  «محرر C#» (بما فيه «أمثلتي» وأعمدة «جدول التتبّع»), lists the six editors in order, keeps the way to save a `.cs` file and the «✓ حُلَّ»
  line last, and every «C#» is drawn «C» then «#» (measured: three of three). A student with only columns and a SQL text sees
  «محرر C#» (أعمدة «جدول التتبّع»)، «محرّر SQL» with no way to save a file; «الخروج وحذفها» removes the columns.

## 9. Files

| File | Change |
|---|---|
| `src/studentTools/bookCodeDraftNames.ts` | (new) the tool bar's code-draft names, decided at the source |
| `src/studentTools/StudentToolDock.tsx`, `CourseToolDock.tsx` | names per editor; an editor remounts per name; the handoffs reset when the owner changes; the student's own C# draft held like a project's |
| `src/studentTools/CSharpEditorTool.tsx` | `keepOnClose` (pendingDrafts) and `traceStore` |
| `src/studentTools/SqlEditorTool.tsx`, `XmlEditorTool.tsx`, `WebEditorTool.tsx`, `RegexEditorTool.tsx`, `RuntimeEditorTool.tsx` | `draftKey` (default: the device-wide name; `""` = none) |
| `src/studentTools/useTraceSpecs.ts`, `LabTraceView.tsx` | the trace columns' store as a parameter; `""` keeps and reads nothing |
| `src/student/deviceData.ts` | the student's names, `unsavedBookCodeEditors`, `bookCSharpDraftPrefix`, `bookCSharpExtras` (review fix 1); the sign-out removes the student's own |
| `src/student/exam/sharedDevice.ts` | the question's line with the labels, naming «أمثلتي» and the trace columns (review fix 1); the flush before it and the drop at the clean-up |
| tests | `src/student/codeDrafts.b7.test.tsx`, `src/student/deviceData.b7.test.ts`, `src/studentTools/codeEditors.b7.test.tsx`; review fix 1: `src/student/deviceData.b7rf1.test.ts`, `src/studentTools/codeEditors.b7rf1.test.tsx`, `src/studentTools/csharpEditor.b7rf1.test.tsx` |
| docs | this record; notes in the B6 record (§7, §9) and the B4 record (§1) |

## 10. Known limits

- **Not encryption**, as in B3–B6. Anyone with the browser's storage can read the drafts. The opaque names only stop the app from showing
  one student's code to another, and keep ids out of the names.
- **Pre-B7 code** is not shown to its student again (§3, B7-Q1).
- **Retention** is as in B4–B6: until the student's own sign-out. A student who only closes the tab leaves their drafts, bound to them
  and never shown to another student.
- **In full screen**, the C# editor shows «برامجي» and «حفظ ملف ‎.cs» in its own tool bar instead of «الملفات والمسودّة». The question
  names the panel the editor opens with.
- **The offline lab page** stays per device by design (B7-Q2).
