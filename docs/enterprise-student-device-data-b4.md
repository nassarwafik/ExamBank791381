# B4 — a student's other data on a shared device

B3 (`docs/enterprise-shared-device-protection-b3.md`) protected the exam's device copies on a computer that several students use one
after another. Its inventory (§1.2) found other student data on the same device, outside the exam. The owner approved binding it to the
student on **2026-12-23** (B3 decision **O7**: "bind each to the student, with an opaque owner as in B3, and clear the student's own at
sign-out", in a small later phase). This is that phase.

Nothing else changes: no API route, no server data, no grading rule, no service worker and no budget. The data here is presentation
only (a draft, a mark, a position); the server decides nothing from it (AGENTS.md §10).

## 1. Inventory, done again (baseline `6caef274`, B3 merged)

Every `localStorage`, `sessionStorage`, `indexedDB`, `caches` and cookie use under `src/` and `public/` was searched again. The exam
rows of B3 §1.1 are unchanged. The rest:

| Data | Before B4 | Who could see it | B4 |
|---|---|---|---|
| Project diagram draft | `eb.diagramEditor.draft.v1` — the **books'** device-wide draft, also used by `StudentProjectPanel` | **the next student opened the previous student's project diagrams** (confirmed, fail-first §6.1) | per **student and project**, opaque name (§2); cleared at the student's sign-out, after asking (§4) |
| «✓ حُلَّ» marks (`SolvePanel`) | `eb.learning.solved.v1.<courseId>.<questionId>`, one per question for **every** learner of the device | the next student saw the previous student's marks (confirmed) | per **learner**, opaque name (§2); cleared at sign-out |
| Reader position | `examBankReaderPosition:v1:<userId>` | the student only, but the id was in the name and stayed after sign-out | opaque name; cleared at sign-out (§3) |
| Reader "visited" marks | `eb.learning.visited.v1:student:<userId>:<courseId>` | the student only (21E L2-B), the id in the name, kept after sign-out | opaque owner in the name; cleared at sign-out (§3). **Added to the scope**: B3 §1.2 lists it under O7 |
| Course-book tool drafts (C#, SQL, XML, web, regex, runtime, diagram, network lab, trace tables) | `eb.csharpEditor.draft.v1:<courseId>`, `eb.sqlEditor.draft.v1`, …, `eb.diagramEditor.draft.v1`, `eb.networkLab.draft.v1`, `labTraceTables` | per device | **unchanged** — owner decision CE5 §6-2 (book practice only, on the device, never in an exam). **Superseded in part by B5 and B6**: in a student's book the network lab (B5) and the diagram editor (B6, `docs/enterprise-student-book-drafts-b6.md`) use the student's own draft; the others remain per device (B6 §7 finding). **Resolved by B7** (`docs/enterprise-student-code-editor-drafts-b7.md`): in a student's book the code editors (C#, SQL, XML, HTML + CSS, Regex, runtime) and the trace tables use the student's own drafts too |
| Book network-build exercise drafts | `eb.networkBuild.v1.<blockId>` (`NetworkBuildActivity`) | per device | **unchanged** — B3's inventory (§1.2) lists it ("network build") among the course-book tool drafts; per device, as CE5's. Listed for the owner (§7, B4-Q5). **Resolved by B6** (`docs/enterprise-student-book-drafts-b6.md`): in a student's book each exercise's draft is the student's own |
| The project editor's «من مختبر الشبكات» | reads the books' network-lab draft `eb.networkLab.draft.v1` (DG7) | per device (CE5) | unchanged in B4: it is the book's draft, which the book's tool bar already shows to anyone on the device. **Known, pre-existing** (§8): from a project it can bring the previous student's network into this student's drawing — binding it to the student is an **approved next phase**. **Superseded in part by B5** (`docs/enterprise-student-network-lab-draft-b5.md`): a student's book lab and «من مختبر الشبكات» use the student's own draft |
| Offline lab page programs | `eb.csharpEditor.draft.v1:offline-lab` | per device; the page has no sign-in | unchanged (CE5, §24 of the C# lab record) |
| Preferences (theme, motion, reading settings, docked index, editor and studio settings, push card, install card) | device | no personal data | unchanged |
| Session, live challenge, timer notices, reload markers | per tab | gone with the tab | unchanged |
| Teacher data | teacher devices | — | out of scope, except the teacher preview's «✓ حُلَّ» marks (§2) |
| Service worker, HTTP caches, `indexedDB`, cookies | the offline page and the downloaded lab pack only; the API answers `no-store`; `indexedDB` and cookies are not used | — | unchanged |

## 2. Binding

`src/student/deviceData.ts`, with the synchronous SHA-256 of B3 (`deviceBinding.ts`):

- **Owner**: `deviceDataOwner(id)` = the first 32 hex digits of SHA-256 of `"tadris-device-data-owner|v1|" + len(id) + ":" + id`. It is
  a different digest from B3's exam owner. The id is the token's `sub`, the server-issued random `userId`, never the national id.
- **Names** (each id is digested with its length, so two pairs of ids never give the same text):
  - project diagram draft: `eb.projectDiagram.draft.v1:<owner>:<digest(owner, "project-diagram", projectCode)>`;
  - «✓ حُلَّ» mark: `eb.learning.solved.v2:<owner>:<digest(owner, "solved", courseId, questionId)>`;
  - visited marks: `eb.learning.visited.v2:<owner>:<courseId>` — the course in clear, see below;
  - reader position: `examBankReaderPosition:v2:<owner>`.
- No name holds a student id, a project code or a question. The owner stays in the name so that the student's sign-out finds
  their own entries without any id in the storage.
- **The visited marks' name holds its course in clear**, for two reasons. (1) Their value lists the course's page ids in clear
  (`899371-m02-l03-p01`, …), so a digest of the course in the name hid nothing. (2) The Reader writes that name at its first load, and
  its first-load graph has a 43 KB gzip budget: with the digest code (SHA-256 with B3's `deviceBinding.ts`, 3.3 KB gzip) it measured
  45.6 KB and the build's bundle guard failed. So `src/student/deviceDataNames.ts` (no import) writes that one name for the Reader, and
  `deviceData.ts` writes the same name for the sign-out and the housekeeping (a module shared by both was merged into the digest chunk
  by the bundler); a test pins the two equal (mutants N1, N2). The build measures the Reader's first load at 42.3 KB, as the baseline.
  The «✓ حُلَّ» mark is written by the lazy «حلّ وافحص» chunk, and keeps its full digest (its value is "1": the name is the only place
  the question would show).
- **Where the owner comes from**: the project page reads it from its session token (`studentIdFromToken`, as the exam page); the
  student's Reader (`StudentReader`) gives it as the visited scope and as `CodeRunAccess.learner` to «حلّ وافحص». The teacher preview
  (`LearningMaterialsPage`) gives the teacher's own owner (`"teacher:" + account id`; a student id never holds `:`), so a teacher keeps
  their own marks as before. An unreadable session gives no owner: **nothing is stored** (the editor keeps no draft; a mark is shown for
  the visit only). It fails closed. An empty or blank id gives no owner either (Review Fix 1), and without an owner or scope nothing
  is read, written or removed — not even under the empty name `""`, which a name made of no owner would be (tests in §6.6).
- The project page remounts the editor when the draft name changes (another project or student), so one draft is never written under
  another's name.

**What this is and is not** (as B3 §2): a binding and a privacy measure, not encryption. The values (the drawing, page ids, a position)
stay readable in the browser storage by someone with the device and the developer tools, until the student's sign-out. The app never
shows them to another learner.

## 3. Choices

**Project diagram draft — the earlier device-wide draft is not moved.** Before B4 the project page wrote to the books' draft
`eb.diagramEditor.draft.v1`. That draft records no owner, and the books' tool bar writes to it too, so its owner cannot be known.
Moving it into the first student who opens a project would show a previous student's drawing to whoever came first: the leak B4
closes. So the project page **never reads it again**, and **leaves it in place**: it is still the books' own draft (per device, CE5),
and the student who drew it still finds it in a book's «محرّر المخططات», where it was always visible to anyone on the device. Nothing is
deleted. Owner question B4-Q1 (§7).

**«✓ حُلَّ» marks before B4 are removed.** They were one per question for every learner of the device, so they cannot be given back
to anyone. The housekeeping removes them; a learner who solves again gets the mark under their own name. A mark is a convenience
only: no points, nothing on the server (decision D3 of «حلّ وافحص»). Owner question B4-Q2.

**Reader position and visited marks: opaque name AND cleared at sign-out.** The task allowed either. Both are kept, because:

- the session lives in the tab (`sessionStorage`): a student who just closes the tab on their own device keeps their position and
  marks, now under an opaque name that names no one;
- the explicit «تسجيل الخروج» is the act of leaving the device; then the student's entries go with them;
- nothing of value is lost: the server keeps the last page and the read pages on every device (L.3): the Reader opens at the server's
  last page and joins the server's read marks to the device's. Only a page read for less than the dwell time is not on the server.

**Entries written before B4 are moved, never lost.** A reader position or visited marks named by a student id are moved to that
student's opaque name by the housekeeping, which runs when a student's pages open and at every sign-out (`tidyLegacyDeviceData`):

- a move removes the earlier entry only once the new one reads back exactly as written. A full or failing storage keeps the earlier
  entry, and it is still read for its own student;
- visited marks already under the new name are joined, not replaced;
- a position written since B4 is newer, so the earlier one is dropped, not moved over it;
- an entry that names no one, or cannot be read, is removed (there is nothing to reopen).

The reader position from before B4 is also read directly for its own student, so the first open after the update still continues
where the student stopped.

## 4. The student's own sign-out

`StudentShell` → `sharedDevice.ts`, extending B3 §4:

1. When the student has unsent answers (B3) **or a project diagram draft that holds a drawing**, the sign-out **asks first**, in B3's
   dialog with B3's buttons («الخروج وحذفها» / «البقاء»):
   - a drawing only: «على هذا الجهاز مسودة مخطط مشروع لك. إن أردت الاحتفاظ بها فاضغط «افتح محرّر المخططات» في صفحة المشروع، ثم «المزيد»
     ثم «احفظ المخطط في ملف». إذا خرجت الآن فستُحذف من هذا الجهاز.»;
   - both: one message naming both, with the same way to keep the drawing.
   - The words name the buttons the student sees (Review Fix 1, R5): the texts are built from the labels (`PROJECT_DIAGRAMS_BUTTON`, used
     by the project page; the editor's «المزيد» and «احفظ المخطط في ملف»), and a test reads the labels from the rendered page and editor.
   - «البقاء» keeps everything and the student stays signed in. With nothing unsent, there is no question (unchanged).
2. On «الخروج وحذفها», or with nothing unsent, the student's **own** project diagram drafts, «✓ حُلَّ» marks, visited marks and reader
   position leave the device, including any of theirs still under a name from before B4. **Another learner's data is never touched.**
   The books' drafts (CE5) are not touched.
3. The marks, the position and an empty draft are not "unsent work": they are removed without a question.
   **The «✓ حُلَّ» line (owner decision of 2026-12-23, B4-Q3).** When the dialog is shown anyway (a drawing, unsent answers, or both)
   and the student has «✓ حُلَّ» marks on this device, the message ends with one more sentence: «وستُحذف أيضًا علامات «✓ حُلَّ» التي لك
   على هذا الجهاز.» (`SIGN_OUT_MARKS_LINE`). Marks alone never make a dialog: a sign-out with no drawing and no unsent answers stays
   as it was, at once and without a question.
3a. **A drawing made a moment before** (Review Fix 1, R1). The editor writes its draft 0.4 s after a change. For a project's editor
   (`keepOnClose`; a book's editor, CE5, is unchanged): before the sign-out asks, the open editor writes the change it has not written yet
   (`src/studentTools/pendingDrafts.ts`), so the question sees it; closing the editor writes it too; and the sign-out's clean-up first
   **drops** any change still unwritten, so no write of the student who signed out can land after the clean-up.
4. A 401 (session expired) is not a sign-out: nothing is removed (as B3).

**Retention.** Apart from the sign-out, these entries have no time limit (as before B4). A drawing is the student's only copy until
they save it to a file. On a lab computer where students close the tab without signing out, the entries stay, bound and never shown
to another student. Removing them sooner belongs to the school lab mode, the later phase approved as B3's O4. Owner question B4-Q3.
**O4** (`docs/enterprise-school-lab-mode-o4.md`) built that lab mode for the **exam answer copies** only; these entries are unchanged
in a class in lab mode too (owner question O4-Q2).

**On the student's own device too.** The explicit sign-out removes these entries on any device, a personal one included (O7 asked
for it at the sign-out, and the app cannot tell a personal device from a shared one). The reader position and the visited marks come
back from the server at the next sign-in (L.3). The «✓ حُلَّ» marks exist only in that browser (decision D3), so after a sign-out they
are **gone for good**; a question solved again is marked again. A project drawing not saved to a file is removed after the question.

## 5. Files

| File | Change |
|---|---|
| `src/student/deviceData.ts` | new: the owner and the names; the unsaved-drawing count; the sign-out's own-data removal; the housekeeping of entries from before B4 |
| `src/projects/StudentProjectPanel.tsx` | the project's editor uses the student and project draft; no draft without a readable session; remount per draft; `keepOnClose`; the button's label from `PROJECT_DIAGRAMS_BUTTON` |
| `src/studentTools/pendingDrafts.ts` | new, no import (Review Fix 1): the project drafts an open editor has not written yet — written before the sign-out asks, dropped by its clean-up |
| `src/studentTools/DiagramEditorTool.tsx` | `keepOnClose` (project only): the unwritten change is written when the editor closes and held in `pendingDrafts.ts`; without it (a book) nothing changes |
| `src/learning/reader/SolvePanel.tsx`, `CSharpCodePanel.tsx`, `src/learning/run/runClient.ts` | the mark under `CodeRunAccess.learner`; none stored without it |
| `src/student/StudentReader.tsx` | the visited scope and the learner are the student's opaque owner |
| `src/learning/LearningMaterialsPage.tsx` | the teacher preview's learner is the teacher's own owner |
| `src/student/deviceDataNames.ts` | new, no import: the visited marks' name for the Reader's first load (§2) |
| `src/student/today/readerPosition.ts`, `src/learning/reader/visitedPages.ts` | the opaque names; the position from before B4 read for its student |
| `src/student/exam/sharedDevice.ts`, `src/shell/StudentShell.tsx` | the sign-out's question (`signOutQuestionOfSession`) and own-data removal; the housekeeping at sign-in |
| `scripts/check-899371-browser-p14.mjs` | the manual browser check looks for the mark under its opaque name |
| tests | §6 |
| docs | this record; a note in the B3 record (§6 O7, §2 content readability) |

## 6. Evidence

All data synthetic. Baseline `6caef274c66c9aa0b102727e3b58f8c13ea5b261` (origin/main with B3 #985).

### 6.1 Fail-first

The four new behavioural test files use only APIs that existed before B4. Copied unchanged (as on the head) into a detached worktree
of the baseline: **15 fail, 3 pass** (the 3 are pins of behaviour already right). On the head: 18/18.

| Test | Baseline failure |
|---|---|
| project: A draws; B opens the same project's editor: empty; A again: A's drawing | `expected 1 to be +0` (B sees A's drawing) |
| project: A's drawing is not opened in A's other project | `expected 1 to be +0` |
| project: the books' device-wide draft is never opened in a project's editor and stays for the book | `expected 1 to be +0` |
| project: an unreadable session keeps no diagram draft | `expected [ 'eb.diagramEditor.draft.v1' ] to deeply equal []` |
| project: the session changes while A's editor is open (same tab): B never gets A's drawing | `expected 1 to be +0` |
| project + shell: A's sign-out asks first; «البقاء»; «الخروج وحذفها» removes A's only, B's stays | `expected 2 to be 1` (A opens B's drawing first) |
| project + shell: A drew nothing: no question, no draft left | `expected [ 'eb.diagramEditor.draft.v1' ] to deeply equal []` |
| «حلّ وافحص»: A's mark never shown to B; A sees it again | `expected true to be false` |
| «حلّ وافحص»: no learner: shown for the visit, never stored | `expected [ Array(1) ] to deeply equal []` |
| «حلّ وافحص»: the name holds neither course nor question | `expected 'eb.learning.solved.v1.899371.c02-p-q3' not to match …` |
| Reader: the visited scope and the learner are the opaque owner | `expected 'student:student-a' to match /^[0-9a-f]{32}$/` |
| position: no id in the name; each student reads their own | `expected 'examBankReaderPosition:v1:student-a={…' not to match …` |
| position: from before B4, read for its student; the next save leaves no id | same |
| position: a student's pages opening move every earlier marker | same |
| position: A's sign-out removes A's marker; B's stays | `expected { courseId: '791381', …(2) } to be null` |

Pins (pass on both): "nothing written names the student or the project" (the device-wide name held no id), "no student id → no
scope and no learner", and "clearReaderPosition forgets the student's marker under either name" (added for mutant P4).

### 6.2 Other tests

- `src/student/deviceData.b4.test.ts` (new API, so not fail-first): the names (distinct, no shift, nothing without an id, not B3's
  owner; the Reader's visited name equal to the sign-out's), the sign-out's own-data scope, the unsaved count, the shell's question (none / answers / drawing / both, the tab's session),
  the housekeeping (solved marks removed; position moved, newer kept, unreadable removed; visited joined, another scope left; full or
  dropping storage keeps the earlier entry; blocked storage never throws).
- `src/learning/LearningMaterialsPage.deviceData.b4.test.tsx`: the teacher preview's owner (one per teacher, stable, never a
  student's, none for an unreadable session).
- B3 follow-ups (re-review RR1, non-blocking): `deviceCopies.b3.test.ts` gains direct tests for **G6** (`readJournal` itself keeps
  the v1 copy's 3-day lifetime) and **G10** (a copy whose attempt is `null`, with no known end, is removed at 30 days even beside a live
  strict-exit marker). The B3 record now names the R11 exception in its content-readability paragraph.

### 6.3 Tests whose expectation changed (deliberately, with the behaviour)

- `solvePanel.p14.test.tsx`: the access carries a learner; the mark is read under `solvedMarkKey`.
- `LearningReader.l2b.21e.test.tsx`: the stored name is `visitedKey(scope, course)`.
- `StudentReader.progress.l3.test.tsx`: the student's marks are under `deviceDataOwner("u1")`, not `"student:u1"`.
- `StudentPortal.todayHub.9a.test.tsx`: the position is under `readerPositionKey(deviceDataOwner("u1"))`, and no name holds the id.
- `StudentShell.ux-s1.test.tsx`: the mock follows the shell's new helper (`signOutQuestionOfSession`).

### 6.4 Mutation campaign

The B3 harness (`run.cjs`): one exact text replacement per mutant, the focused suite (12 paths, `--bail=1`), the file restored
byte-for-byte and checked by SHA-256 after every run (and at exit or interruption), a timeout never counted as a kill. `git status`
clean and the source tree's index hash unchanged after each campaign.

- **Round 1** (on `9bc4e39e`, 44 mutants; unmutated: 41 files, 362 tests passed): 40 killed, 4 survived, 0 TIMEOUT. Three survivors
  were missing tests, added in `5d55ff2e` (D8: a draft whose sheets are all empty; D22: the move joins the two sets of marks; P4:
  `clearReaderPosition` forgets the marker under either name) and then killed.
- **Final** (on `653a904d`, the code proposed; 46 mutants — D24 rewritten for the new visited name, N1 and N2 added for
  `deviceDataNames.ts`): **45 killed, 1 survived, 0 TIMEOUT**; the longest run took 20 s (limit 420 s).
- The survivor **J2 is equivalent**: the project page remounts the editor when its draft name changes, but the name cannot change
  while the editor is mounted (the project view is per project and closes when the session changes; the test "the session changes
  while A's editor is open" shows it). The remount stays as a second guard.

| Id | File | Planted defect | Final outcome | Killed by (first failing test) |
|---|---|---|---|---|
| D1 | deviceData | the owner ignores the learner's id (one owner for every learner) | KILLED | A draws in a project's editor; B on the same device opens the same project's editor: empty; … |
| D2 | deviceData | the owner is the raw id | KILLED | PIN: nothing written names the student or the project |
| D3 | deviceData | the project draft ignores the project | KILLED | A's drawing in one project is not opened in A's other project |
| D4 | deviceData | a project draft is kept without a student id | KILLED | an unreadable session keeps no diagram draft on the device |
| D5 | deviceData | the solved mark ignores its learner (device-wide, as before B4) | KILLED | A's mark is never shown to B on the same device; A sees it again |
| D6 | deviceData | a solved mark is kept without a learner | KILLED | without a learner (no identity) the mark is shown for this visit only and never stored |
| D7 | deviceData | ids digested without their length (a shift between two ids) | KILLED | each name is bound to its owner and to what it belongs to, with no shift between two ids; no… |
| D8 | deviceData | an empty draft counts as a drawing | KILLED (survived round 1; test added) | unsavedProjectDiagramCount: A's drafts that hold a drawing only (an empty or unreadable one,… |
| D9 | deviceData | the unsaved count looks at every learner's drafts | KILLED | unsavedProjectDiagramCount: A's drafts that hold a drawing only (an empty or unreadable one,… |
| D10 | deviceData | the sign-out removes every learner's data | KILLED | clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the b… |
| D11 | deviceData | the sign-out keeps the student's project drafts | KILLED | clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the b… |
| D12 | deviceData | the sign-out keeps the student's solved marks | KILLED | clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the b… |
| D13 | deviceData | the sign-out keeps the student's visited marks | KILLED | clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the b… |
| D14 | deviceData | the sign-out keeps the student's reader position | KILLED | clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the b… |
| D15 | deviceData | the sign-out keeps the student's pre-B4 position | KILLED | also removes A's entries still under a name from before B4; no id → nothing removed |
| D16 | deviceData | the sign-out keeps the student's pre-B4 visited marks | KILLED | also removes A's entries still under a name from before B4; no id → nothing removed |
| D17 | deviceData | a move removes the old entry without the read-back | KILLED | full storage: nothing written before B4 is lost (it stays under its name until a move reads … |
| D18 | deviceData | the pre-B4 solved marks are kept | KILLED | «✓ حُلَّ» marks before B4 (one per question for every learner) are removed; the marks since … |
| D19 | deviceData | a pre-B4 position overwrites the newer one | KILLED | a position written since B4 is the newer one: the earlier one is dropped, not moved over it |
| D20 | deviceData | an unreadable pre-B4 position is kept | KILLED | a reader position named by a student id moves to its owner's name; an unreadable one or one … |
| D21 | deviceData | pre-B4 positions move to one shared owner | KILLED | clearCopiesAtSignOut (the shell's sign-out) removes the student's other data and moves the o… |
| D22 | deviceData | pre-B4 visited marks replace the marks already there | KILLED (survived round 1; test added) | visited marks named by a student id move to the owner's name and join the marks already ther… |
| D23 | deviceData | a non-student visited scope is moved too | KILLED | visited marks named by a student id move to the owner's name and join the marks already ther… |
| D24 | deviceData | the visited name ignores its owner (the sign-out's and housekeeping's name) | KILLED | each name is bound to its owner and to what it belongs to, with no shift between two ids; no… |
| N1 | deviceDataNames | the Reader's visited name ignores its owner | KILLED | each name is bound to its owner and to what it belongs to, with no shift between two ids; no… |
| N2 | deviceDataNames | the Reader's visited name differs from the sign-out's (they drift apart) | KILLED | each name is bound to its owner and to what it belongs to, with no shift between two ids; no… |
| D25 | deviceData | the unsaved count looks at an unreadable draft as a drawing | KILLED | unsavedProjectDiagramCount: A's drafts that hold a drawing only (an empty or unreadable one,… |
| P1 | readerPosition | the position's name is the raw id | KILLED | clearStudentDeviceData removes A's drafts, marks, visited marks and position — B's and the b… |
| P2 | readerPosition | the pre-B4 position is not read for its student | KILLED | full storage: nothing written before B4 is lost (it stays under its name until a move reads … |
| P3 | readerPosition | a save leaves the pre-B4 position | KILLED | a marker from before B4 is still read for its own student only; the next save leaves no id o… |
| P4 | readerPosition | clearReaderPosition leaves the pre-B4 position | KILLED (survived round 1; test added) | clearReaderPosition forgets the student's marker under either name; another student's stays |
| V1 | visitedPages | the visited name ignores the scope | KILLED | marks read pages for this student and course, persists them, and never shows them to another… |
| S1 | SolvePanel | a mark is written under an empty name | KILLED | without a learner (no identity) the mark is shown for this visit only and never stored |
| S2 | SolvePanel | the panel ignores its learner | KILLED | A's mark is never shown to B on the same device; A sees it again |
| C1 | CSharpCodePanel | the learner is not handed to «حلّ وافحص» | KILLED | A's mark is never shown to B on the same device; A sees it again |
| R1 | StudentReader | the Reader gives no learner | KILLED | the visited scope and the «حلّ وافحص» learner: no id, the same owner for both, one per stude… |
| R2 | StudentReader | the visited scope is the id (as before B4) | KILLED | the visited scope and the «حلّ وافحص» learner: no id, the same owner for both, one per stude… |
| T1 | LearningMaterialsPage | one owner for every teacher | KILLED | one owner per teacher, stable, never the id, never a student's owner; an unreadable session … |
| T2 | LearningMaterialsPage | the teacher's owner is the student-shaped owner of the id | KILLED | one owner per teacher, stable, never the id, never a student's owner; an unreadable session … |
| J1 | StudentProjectPanel | the project page uses the books' device-wide draft (the defect) | KILLED | A draws in a project's editor; B on the same device opens the same project's editor: empty; … |
| J2 | StudentProjectPanel | the editor is not remounted for another draft | SURVIVED — **equivalent** | — (see above) |
| H1 | sharedDevice | the sign-out never asks for a drawing | KILLED | A with a drawing: the sign-out asks first; «البقاء» keeps it; «الخروج وحذفها» removes A's dr… |
| H2 | sharedDevice | both: only the answers' question | KILLED | the shell's question: none; answers; a drawing; both — for the signed-in student only |
| H3 | sharedDevice | the sign-out skips the student's other data | KILLED | clearCopiesAtSignOut (the shell's sign-out) removes the student's other data and moves the o… |
| H4 | sharedDevice | the sign-in housekeeping skips the pre-B4 entries | KILLED | «✓ حُلَّ» marks before B4 (one per question for every learner) are removed; the marks since … |
| H5 | StudentShell | «البقاء» still signs out (the answer is ignored) | KILLED | A with a drawing: the sign-out asks first; «البقاء» keeps it; «الخروج وحذفها» removes A's dr… |

### 6.5 Real Chromium (one browser context = one shared device)

`build-b4.mjs` builds the REAL `StudentShell` around the REAL `StudentProjectPanel` and the REAL book page renderer («حلّ وافحص»); the
page writes the reader position and a visited mark the way the student's Reader does. `matrix-b4.cjs` drives it against a simulated
API, students A then B in the same context, on **phone (360×740), tablet (820×1180) and desktop (1280×800)**: **3/3 passed**, no page
error.

| Step | What is checked |
|---|---|
| A | draws a component in the project's editor, passes «افحص حلي» (✓ حُلَّ), closes the tab without signing out |
| B, same device | the project's editor is **empty**; no ✓ حُلَّ; no name on the device holds either student id, the project code or the question, and the course only in a visited marks' name (§2); no value holds a student id; B draws two components |
| A again | A's own drawing and mark are back; the sign-out **asks first** («مسودة مخطط مشروع لك», RTL, on screen, a bottom sheet on the phone); «البقاء» keeps everything and A stays signed in; «الخروج وحذفها» signs out and removes A's 4 entries |
| A after the sign-out | empty editor, no mark |
| B again | B's two-component drawing is intact |

The names on the device after B's visit, as the run recorded them (owners and digests shown as `<owner/digest>`):
`eb.learning.solved.v2:<owner/digest>:<owner/digest>`, `eb.learning.visited.v2:<owner/digest>:899371` (×2, one per student),
`eb.projectDiagram.draft.v1:<owner/digest>:<owner/digest>` (×2), `examBankReaderPosition:v2:<owner/digest>` (×2).

### 6.6 Review Fix 1 (independent review of `65ae55b5`: CLEAN, recommended items R1–R8)

**Fail-first on `65ae55b5`** (the new and changed test files copied unchanged into a detached worktree of that head): **4 fail**:

| Test | Failure on `65ae55b5` |
|---|---|
| R5: the question names the project page's button and the editor's «المزيد» → save-to-file button | `expected 'على هذا الجهاز مسودة مخطط مشروع لك. إ…' to contain '«افتح محرّر المخططات»'` |
| R1: a first component drawn just before the sign-out is asked about; «البقاء» keeps it; nothing after «الخروج وحذفها» | `Unable to find an element with the text: /مسودة مخطط مشروع لك/` (no question: the drawing was not stored) |
| R1: closing the editor within 0.4 s of a change keeps the change | `expected +0 to be 1` |
| one owner per learner … nothing without an id (now with blank ids) | `expected '9db76520…' to be ''` (a blank id got an owner) |

The others pass there — **pins** of code that was already right, written to kill the review's surviving mutants: R2 (another student's
pre-B4 position and an id that A's id begins stay), R3 (an entry already under the new name is not the moved value), R4 (visited marks
and reader position without a scope or id: nothing read, written or removed, not even under `""`), R1 (an unwritten change is dropped
by the clean-up, never written after it) and the book editor's pin (CE5 unchanged). On the head all pass.

**The 21E security test, and what was wrong with it** (`LearningReader.l2b.21e.test.tsx`, "without a scope nothing is read or written").
It spied on `Storage.prototype.getItem` / `setItem`. In this test environment (happy-dom) such a spy records the `localStorage` calls
only in the first test of a file that spies; after `vi.restoreAllMocks()` a new spy records nothing (probe: three tests, calls recorded
1, 0, 0). This test is not the first spy of its file, so it recorded nothing and passed whatever the Reader did: the review's mutant
RV15 survived the file and was killed only when the test ran alone. And it kept the names starting with "eb.learning.visited", which
cannot see the empty name `""` that a name made of no owner is since B4. It now checks the storage itself: marks seeded under `""` and
under another scope are neither shown nor changed.

**Mutations** (`B4-mut/mutants-rf1.cjs`, on `3f77f163`; the same harness: one exact replacement, 13 test paths, `--bail=1`, SHA-256
restore, a timeout never a kill; unmutated: 375 tests passed; afterwards the six files' SHA-256 and the `src` index hash identical,
`git status` clean): **14 mutants — 13 KILLED, 1 SURVIVED (equivalent), 0 TIMEOUT**.

| Id | Planted defect | Outcome | Killed by |
|---|---|---|---|
| RV2 | the sign-out removes every student's pre-B4 position | KILLED | R2: never another student's entries under a name from before B4 |
| RV3 | the sign-out's pre-B4 visited prefix loses its trailing `:` | KILLED | R2 (the id "student-a0" begins with A's) |
| RV4 | the move's read-back weakened to "an entry is there" | KILLED | full storage … (R3: the new name already holds another value) |
| RV15 | visited marks ignore a missing scope | KILLED | visitedPages.b4: scope undefined: nothing read or shown, nothing written |
| RV16 | `saveReaderPosition` without its id guard | KILLED | R4: no student id: nothing read, written or removed |
| F1 | the sign-out asks before the open editor's change is written | KILLED | R1: a first component drawn just before the sign-out … |
| F2 | the clean-up does not drop an unwritten change | KILLED | R1: a change still unwritten when the sign-out cleans up is dropped |
| F3 | closing the editor does not write its unwritten change | KILLED | R1: closing the editor within 0.4 s keeps the change |
| F4 | a book's draft is written on close too (CE5 changed) | KILLED | PIN: a book's tool bar draft (CE5) is unchanged |
| F5 | the project page does not pass `keepOnClose` | KILLED | R1: a first component drawn just before the sign-out … |
| F6 | dropping writes the change instead | SURVIVED — **equivalent** | the drop runs first in the same clean-up, before `clearStudentDeviceData`: such a write is removed before the sign-out ends, and nothing stays pending for the close |
| F7 | a dropped change is still written by the close | KILLED | R1: a change still unwritten when the sign-out cleans up is dropped |
| F8 | a blank id still gets an owner | KILLED | one owner per learner … (blank ids) |
| F9 | the question names the editor's heading again (R5) | KILLED | R5: the question names the buttons the student sees |

**Chromium** (`B4-ev/matrix-b4.cjs`, rebuilt from `3f77f163`): **3/3 passed** on phone, tablet and desktop, with a new step: A draws a
first component and signs out at once (within 0.4 s) → the question is asked and names «افتح محرّر المخططات»; after «الخروج وحذفها» and
1.2 s, no project draft of A's is on the device and B's is there.

**The owner's decisions of 2026-12-23 (added to Review Fix 1).** The «✓ حُلَّ» line of the sign-out dialog (§4) is new behaviour
asked by the owner, so its tests are not fail-first: the question with and without marks for every case (marks alone ask nothing; B's
marks are not A's), and through the shell and the project page the line is in the dialog when A has marks and absent when A has none.
Mutants (on `5cb66436`, same harness; unmutated 377 tests passed; files restored by SHA-256, `git status` clean): **4 of 4 KILLED** —
M1 the line never said, M2 marks alone make a dialog, M3 every learner's marks counted, M4 the line said without marks. Chromium (rebuilt
from `5cb66436`): **3/3** on phone, tablet and desktop — A, who has a mark, sees the line inside the dialog (message `direction: rtl`,
inside the viewport); in the rapid step A has no mark and the line is absent.

## 7. Owner questions and decisions

The owner answered B4-Q1, B4-Q2 and B4-Q3, and R8 of the independent review, on **2026-12-23** (through the question window, relayed by
the coordinator). The defaults of B4-Q1 and B4-Q2 are kept as **owner decisions**; B4-Q3 is decided as implemented, with the dialog's
«✓ حُلَّ» line (§4); R8 is an **approved next phase** (§8). B4-Q4 and B4-Q5 keep their safe defaults.

| # | Question | Implemented | Alternative |
|---|---|---|---|
| B4-Q1 | The project diagram draft written before B4 into the books' device-wide draft | **owner decision (2026-12-23): the current default** — not moved into any student; left as the books' draft (CE5), reachable from a book's «محرّر المخططات» | an explicit «افتح المسودة السابقة على هذا الجهاز» in the project's editor — it would show whoever clicks a drawing that may be another student's |
| B4-Q2 | «✓ حُلَّ» marks before B4 (no owner) | **owner decision (2026-12-23): the current default** — removed by the housekeeping | left in place, never read (they keep showing which questions were solved on the device to someone with the developer tools) |
| B4-Q3 | Retention of the project drafts, marks, position | until the student's own sign-out (no time limit, as before). **Owner decision (2026-12-23):** the marks are removed at the student's own sign-out, their own device included; a dialog shown anyway says so in one line (§4) | a time limit, or the lab mode of B3's O4 (the later phase; **O4** covers the exam answer copies only — these unchanged, O4-Q2) |
| B4-Q4 | The visited marks were not named in O7's short list | included (B3 §1.2 lists them under O7; the same rule as the reader position) | left as 21E (the id in the name, kept after sign-out) |
| B4-Q5 | Book network-build exercise drafts `eb.networkBuild.v1.<blockId>` (B3 §1.2 lists them among the book drafts) | unchanged, per device, like the CE5 book drafts | bind them like the project draft |

## 8. Known limits

- **Not encryption** (§2), as B3. Encryption with a server-held key is B3's O5.
- **A drawing made less than 0.4 s before the sign-out — corrected in Review Fix 1.** The editor writes its draft 0.4 s after a change.
  Until Review Fix 1, a first drawing made within that time before the sign-out was **dropped and never stored**: the sign-out saw no
  draft and did not ask, and the editor's close cancelled the pending write (the independent review reproduced it in Chromium). The
  earlier wording here ("can be written after the clean-up and stays until the next sign-out") was wrong. Since Review Fix 1 the change
  is written before the question (so it is asked about), the close writes it, and the clean-up drops anything still unwritten (§4, 3a).
  The book's editor (CE5) keeps its earlier behaviour: a change closed within 0.4 s is not kept there.
- **Known, pre-existing (CE5 / DG7): «من مختبر الشبكات» in the project's editor** reads the books' device-wide network-lab draft
  `eb.networkLab.draft.v1`. On a shared computer a student can draw the previous student's network-lab topology into their own project
  drawing and attach it to the project's exam form. B4 does not change it (the network lab is a book tool, CE5). **Approved next
  phase** (owner decision of 2026-12-23): a small phase binds the network-lab draft to the student. No code for it in B4.
  **Superseded in part — see B5** (`docs/enterprise-student-network-lab-draft-b5.md`): a student's book lab keeps its draft under the
  student's opaque owner, the project editor's «من مختبر الشبكات» reads only that one, and the student's own sign-out removes it (after
  asking when it holds a network). The device-wide draft stays the teacher's book draft and is never read for a student (B5-Q1).
- **A book's diagram editor and network lab** keep their per-device drafts (CE5), which anyone at the book sees.
