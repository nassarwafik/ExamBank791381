# B6 — a student's book drafts belong to the student

B5 (`docs/enterprise-student-network-lab-draft-b5.md`) bound the book's network-lab draft to its student. It reported two more leaks
of the same kind on a shared device (B5 §7): **F1 (high)**, the book's «محرّر المخططات» draft `eb.diagramEditor.draft.v1` is per device,
survives the student's «الخروج وحذفها», and the next student finds it and can attach it to their own project's exam form with
«أرفق بالاستمارة»; **F2 (medium)**, the «ابنِ الشبكة» drafts `eb.networkBuild.v1.<blockId>` are per device, so the next student sees the
previous student's network, an `afterQuestions` exercise unfolds for them, and their «تحقّق من شبكتي» sends the other student's network.
The owner decided on **2026-12-23**: bind both drafts to the student in B4/B5's way — an opaque owner, fail closed without a readable
owner, never another student's data, cleaned at the student's own sign-out, the teacher unchanged.

Nothing else changes: no API route, no server data, no grading rule, no service worker and no budget. «تحقّق من شبكتي» sends the same
request as before (`POST /api/learning-study/<course>/attempt`, `{ pageId, activityId, response: { kind, config, actions } }`); the
server judges the network it receives and decides nothing from a draft (AGENTS.md §10).

## 1. Who writes and reads the two drafts (baseline `90e8f003`, B5 merged)

Every use of both names and of the components that receive them was searched (`src/`, `scripts/`, `public/`, `browser-harness/`,
the tests).

### 1.1 The book's diagram draft `eb.diagramEditor.draft.v1`

| Where | Context | Before B6 | B6 |
|---|---|---|---|
| `StudentToolDock` → `BookDiagramTool` → `DiagramEditorTool draftKey` (writes 0.4 s after a change) | the book's tool bar (`labHandoff`), through `CourseToolDock` → `LearningReader` | the device-wide name, for **every** reader of a book | a **student's** book: the student's own name (§2); no readable student: **none**; a **teacher's** book: the device-wide name, unchanged |
| the same editor's «أرفق بالاستمارة» (DG21, `formAttachToken`) | a student's book | attaches what the device-wide draft holds: **F1** | attaches only what this student drew (their own draft, or nothing) |
| `StudentReader` (student portal) | a student's book | — | hands the student's opaque owner to the Reader (`bookDraftOwner`) |
| `LearningReaderWithTraining` | both readers | — | a **student** session passes the owner (`""` when none); a **teacher** session never passes one |
| `LearningMaterialsPage` (teacher's library and preview) | a teacher's book | the device-wide name | unchanged (passes no owner) |
| `StudentExamPage`, `ExamPreview` | an exam's tool bar (no `labHandoff`) | no draft | unchanged, and now decided at the source: `toolBarDiagramDraftKey` returns **no name outside a book**, whatever owner is given |
| `StudentProjectPanel` | the project's «مخططات المشروع» | its own per-student names since B4 | unchanged |

### 1.2 The «ابنِ الشبكة» drafts `eb.networkBuild.v1.<blockId>`

| Where | Context | Before B6 | B6 |
|---|---|---|---|
| `NetworkBuildActivity` → `NetworkLabTool draftKey` (writes at every change; removes an empty draft) | the book's pages, through `LearningReader` → `LearningPageRenderer` → `LearningActivityHost` | the device-wide name per exercise | a **student's** book: the student's own name (§2); no readable student: **none**; a **teacher's** book: the device-wide name, unchanged |
| `NetworkBuildActivity` `hasDraft` (an `afterQuestions` exercise opens directly when a draft exists) | the same | any draft on the device: **F2** | the learner's own draft only |
| «تحقّق من شبكتي» (`check` → `studyClient`) | a student's book | sends the network on screen (another student's under F2) | sends the network on screen, which is now the student's own; the request is unchanged |
| `AssessmentActivityHost` | an exam's activities | `network-build` is **not** exam-safe (`ASSESSMENT_SAFE_ACTIVITIES`), so it never renders there | unchanged, and guarded at the source too: the host passes `bookDraftOwner=""`, so even a registry that held the exercise keeps and reads no draft (test) |
| `LearningMaterialsPage` | a teacher's book | device-wide | unchanged: the teacher's reader renders the same activity with the device-wide name — so network-build v1 **has teacher use** |

No exam keeps or reads either draft: an exam's tool bar holds no diagram-draft name (`toolBarDiagramDraftKey(false, …)` is always
undefined), and an exam's activity host hands `""` (none) to any activity. Tests cover both, with a hostile owner given.

## 2. Binding

`src/student/deviceData.ts`, B4's owner and nothing new:

- **book diagram draft**: `eb.diagramEditor.draft.v2:<owner>` — one per student, as the book had one per device. `owner` is B4's
  `deviceDataOwner(id)` (32 hex of a SHA-256 of a domain-separated id); never the id, never B3's owner.
- **«ابنِ الشبكة» draft**: `eb.networkBuild.v2:<owner>:<digest>` — the digest is B4's `itemName(owner, "network-build", [blockId])`.
  **The block id is hashed** rather than kept, so it is not in the name **in clear** (the same choice B4 made for project codes). This is
  **not a secret** (Review Fix 1): the digest is deterministic, its inputs are the owner, which is in clear in the same name, and the block
  id, which every student of the class can read in the served book, and the scheme is in the public bundle. Someone who knows the scheme
  can compute the digest of each of the book's exercises and so learn which ones were opened on this device; the digest only keeps that
  from a casual reader of the storage. The binding to the student is what protects the drafts, not the digest. The cost is nothing on the
  first load: the digest code is B4's, it reaches the exercise through its own lazy chunk (`NetworkBuildActivity` → `deviceData`), and the
  Reader's first-load graph grew by 69 B gzip in all (§6.3).
- **fail closed**: an owner that is not 32 lowercase hex (an id, a blank, `""`) names **no** draft: the editor and the exercise then keep
  and read nothing. There is **no fall back** to the device-wide name for a student.
- **decided at the source**: `src/studentTools/bookDiagramDraftName.ts` (`toolBarDiagramDraftKey(book, owner)`, no imports, so the tool
  bar's chunk does not grow by `deviceData`) and `src/learning/lab/networkBuildDraftName.ts` (`networkBuildDraftName(blockId, owner)`).
  Both apply the tri-state rule B5 introduced: **undefined** (no owner given: the teacher's reader) → the device-wide name; **`""`** → none;
  **an owner** → the student's own. A test pins the tool bar's prefix and device-wide name equal to `deviceData`'s.
- **one prop**: `bookDraftOwner` travels StudentReader → LearningReaderWithTraining (student only; `?? ""`) → LearningReader →
  CourseToolDock / StudentToolDock and LearningPageRenderer → LearningActivityHost → the activity (`LearningActivityProps.bookDraftOwner`).
  B5's `networkLabDraftKey` is kept as it is.
- **another student, same tab**: the book diagram tool and the exercise are remounted per draft name (`key`), so the next student never
  inherits their state: the open editor and lab, and since Review Fix 1 also an open «أرفق بالاستمارة» panel with its picture and an
  exercise's `afterQuestions` fold and last check (the key moved from the editor and the lab up to the whole tool and the whole exercise,
  §10). The real app does not reach this path (the portal unmounts at every sign-out); it is defence in depth.

## 3. Drafts from before B6

The device-wide `eb.diagramEditor.draft.v1` and `eb.networkBuild.v1.<blockId>` may hold a teacher's work or any learner's from before
B6; their owner cannot be known. As B5 did for the lab: **never read, moved or removed for a student** — no student's page opens them,
the student's sign-out and the housekeeping (`tidyLegacyDeviceData`) leave them. They remain the teacher's book drafts (CE5). A student's
drawing or exercise network from before the update is not shown to them again in the book (B6-Q1).

## 4. The teacher

Unchanged and pinned by tests: the teacher's reader passes no owner, so the book's «محرّر المخططات» and «ابنِ الشبكة» keep the device-wide
drafts, with CE5's behaviour (a book diagram change closed within 0.4 s is not written — B4's pin still passes); a teacher session never
receives a student's owner even when a host passes one (`LearningReaderWithTraining`).

## 5. The sign-out

`clearStudentDeviceData` (the shell's «الخروج وحذفها», B3/B4) also removes the student's own book diagram draft and every
`eb.networkBuild.v2:<owner>:…`. Another student's drafts and the device-wide drafts are never touched; no readable student removes
nothing.

**It asks first** (`signOutQuestionOfSession`), in one question with combined lines, as B4/B5:

- the book drawing holds a component → `SIGN_OUT_BOOK_DIAGRAM_TEXT`, which names the labels the student sees and how to keep it
  («الأدوات» → «محرّر المخططات» → «المزيد» → «احفظ المخطط في ملف»; a test reads each from the rendered screen);
- an exercise draft holds a device → `SIGN_OUT_NETWORK_BUILD_TEXT` (an exercise has no save-to-file; what the server recorded in
  «نقاط القوة» stays, the text says so);
- order: B3's unsent answers / B4's project drawings, then B5's lab network, then the book drawing, then the exercises — the first asked
  about gets its full text and each later one its line; B4's «✓ حُلَّ» line stays last. Without a book drawing or an exercise network,
  B4's and B5's questions are exactly as before (pin).

**An unwritten book drawing** (the editor writes 0.4 s after a change): the student's own book editor now uses `keepOnClose` (B4's
`pendingDrafts`): before the question the pending write is **flushed** for the student's own name only, so a component added a moment ago
is asked about; the clean-up **drops** it before the data goes, so nothing is written after the sign-out. Both act only on the signed-in
student's own name: another student's pending write and the teacher's are left alone, and no readable student flushes or drops nothing
(never `""`, which would match every pending draft by prefix). The exercise's lab writes at every change: nothing of it is pending.

## 6. Evidence

### 6.1 Fail-first

`src/student/bookDrafts.b6.test.tsx` uses only APIs that existed before B6 (the REAL `StudentReader`, `StudentShell`, teacher
`LearningReaderWithTraining`), so it ran unchanged on a detached worktree of `90e8f003`: **11 failed, 4 passed (the 4 `PIN:` tests)**.

| Test | Failing assertion on `90e8f003` |
|---|---|
| F1 B's book editor is empty and «أرفق بالاستمارة» disabled | `expected 1 to be +0` |
| F1 A's «ارسمها» network does not reach B | `expected 'نوع المخطط…' not to match /PC1\|PC2\|PC3/` |
| F1 A's sign-out removes A's drawing | `expected 1 to be +0` |
| F1 the device-wide draft is never opened and stays | `expected 1 to be +0` |
| F1 no readable student keeps none | `expected 1 to be +0` |
| F2 B's exercise starts empty | `expected 2 to be +0` |
| F2 B's «تحقّق من شبكتي» sends B's own | `expected [ 'switch', 'pc', 'pc' ] to deeply equal [ 'pc' ]` |
| F2 an `afterQuestions` exercise stays folded for B | `expected null not to be null` |
| F2 A's sign-out removes A's networks | `expected 4 to be +0` |
| F2 the device-wide draft is never opened and stays | `expected 1 to be +0` |
| F2 no readable student keeps none | `expected 1 to be +0` |

On the head: 15/15. New-behaviour suites (not fail-first: they use B6's APIs): `src/student/deviceData.b6.test.ts` (17),
`src/studentTools/bookDiagram.b6.test.tsx` (14), `src/learning/lab/networkBuild.b6.test.tsx` (9).

### 6.2 Mutation

36 mutants, one at a time, each file restored byte-for-byte and SHA-256 verified; results in the handoff report and
`B6-mut/results.json` (scratch evidence, not committed).

### 6.3 Bundle (exact gzip bytes, level 9 as the guard; `npm run build` on the baseline and on the final head after Review Fix 2, reconciled with main `8a793243`; guard passed on both)

| Measure | `90e8f003` | final head | budget |
|---|---|---|---|
| Initial JS (5 files) | 122,010 | 122,032 (+22; main's own changes since the baseline included) | 128,000 |
| Reader first load (8 files) | 43,361 | 43,430 (+69; 602 left) | 44,032 |
| `NetworkBuildActivity` chunk | 3,329 | 3,420 | lazy |
| `NetworkBuildActivity` static closure beyond the initial graph | 3,827 (2 files) | 6,387 (3 files: + `deviceData`, which a student's `StudentReader` already loads) | lazy |
| `StudentToolDock` chunk | 34,348 | 34,473 | lazy |
| `StudentPortal` chunk | 75,985 | 76,318 | lazy |

(The first handoff, `afd1c0ba`, measured 122,044 and 43,436; Review Fix 1 removed the editor's and the lab's own keys, §10. Before the
last reconciliation with main the initial graph was 122,049: the 17 B came from main's #994, not from B6.)

No budget changed.

### 6.4 Chromium

Real Chromium, one browser context as one shared device (the teacher first, then students A and B), at 360×740, 820×1180 and
1280×800, on the head and on the baseline bundle; details in the handoff report.

## 7. Owner questions (safe defaults implemented)

| # | Question | Implemented (safe default) | Alternatives |
|---|---|---|---|
| B6-Q1 | The device-wide drafts written before B6 (book drawing, exercise networks) | **left in place, never read, moved or removed for a student**; still the teacher's book drafts (§3) | removed by the student housekeeping — can lose a teacher's work; moved to the first student — the leak itself |
| B6-Q2 | Does an unsaved book drawing make the sign-out ask first? | **yes**, like a project drawing (B4) and the lab (B5): the only copy until «احفظ المخطط في ملف» | removed without a question |
| B6-Q3 | Does an unsaved exercise network make the sign-out ask first? | **yes**: it is the student's work on this device only (no file to save to); the text says that the recorded progress stays | removed without a question, as the «✓ حُلَّ» marks — less friction, a silent loss of an unfinished exercise |
| B6-Q4 | The teacher's book drafts | **unchanged** (device-wide, CE5); no student reads them since B6 | bound to the teacher's own owner |

**Finding outside this phase's scope (reported, not changed).** The other course-book tool drafts (CE5) are still per device:
`eb.csharpEditor.draft.v1:<courseId>`, `eb.sqlEditor.draft.v1`, `eb.xmlEditor.draft.v1`, `eb.webEditor.draft.v1`, the regex and runtime
editors' drafts and the trace tables (`labTraceTables`). The next student on the device sees the previous student's code in those
editors. No path from them to a project form or a graded answer was found, so the severity is **low to medium** (privacy and practice
integrity); binding them the same way would be a further phase for the owner to decide. **Resolved by B7**
(`docs/enterprise-student-code-editor-drafts-b7.md`, owner decision 2026-12-24): in a student's book each of these editors, «أمثلتي» and
the trace-table columns use the student's own draft; the teacher's book and the offline lab page keep the device-wide ones.

## 8. Files

| File | Change |
|---|---|
| `src/student/deviceData.ts` | the two names, `isDeviceDataOwner`, `unsavedBookDiagram`, `unsavedNetworkBuildCount`; the sign-out removes the student's own; the device-wide names named and left alone |
| `src/student/exam/sharedDevice.ts` | the sign-out's questions and lines, the flush before the question and the drop at clean-up (own name only) |
| `src/studentTools/bookDiagramDraftName.ts` | (new) the tool bar's diagram-draft name, decided at the source |
| `src/studentTools/StudentToolDock.tsx`, `src/studentTools/CourseToolDock.tsx` | `bookDraftOwner`; the student's own draft with `keepOnClose`; remount per name |
| `src/learning/lab/networkBuildDraftName.ts` | (new) the exercise's draft name |
| `src/learning/lab/NetworkBuildActivity.tsx` | the learner's own draft; `afterQuestions` follows it; remount per name |
| `src/learning/activities/engine.ts`, `LearningActivityHost.tsx`, `src/learning/reader/LearningPageRenderer.tsx`, `LearningReader.tsx` | hand the owner through |
| `src/learning/training/LearningReaderWithTraining.tsx` | a student session only; `""` without one; a teacher never |
| `src/student/StudentReader.tsx` | the student's owner from the student's id |
| `src/AssessmentActivityHost.tsx` | an exam's activities: `""` (none) |
| tests | `src/student/bookDrafts.b6.test.tsx`, `src/student/deviceData.b6.test.ts`, `src/studentTools/bookDiagram.b6.test.tsx`, `src/learning/lab/networkBuild.b6.test.tsx` |
| docs | this record; notes in the B5 record (§7 F1/F2, §9) and the B4 record (§1) |

## 9. Known limits

- **Not encryption**, as B3–B5: the drafts are readable by anyone with the browser's storage; the opaque names only stop the app from
  showing one student's work to another and keep ids and exercise ids out of the names.
- **Pre-B6 drafts** are not shown to their student again (§3, B6-Q1).
- **Retention** as B4/B5: until the student's own sign-out; a student who only closes the tab leaves their drafts, bound and never shown
  to another student.
- **The other CE5 book drafts** stay per device (§7, finding). **Resolved by B7** (`docs/enterprise-student-code-editor-drafts-b7.md`).

## 10. Review Fix 1 (independent review of `afd1c0ba`: CLEAN, three recommendations)

- **Wording (RECOMMENDED-1).** §2 now states what the exercise digest hides and what it does not: the exercise id is not in the name in
  clear, but it is no secret (computable from the book and the owner, which is in the same name).
- **Screen state keyed by the draft name (RECOMMENDED-2).** `NetworkBuildActivity` renders its exercise with `key` = the draft name, and
  `StudentToolDock` renders `BookDiagramTool` with `key` = the diagram draft name. A same-tab owner change without a remount by the host
  therefore folds an `afterQuestions` exercise again and closes an open «أرفق بالاستمارة» panel with the previous student's picture.
  Fail-first: the three new tests failed on `afd1c0ba` (`expected false to be true` ×2, `expected <section …> to be null`). The keys
  that B6 had put on the editor (`DiagramEditorTool`) and the exercise's lab (`NetworkLabTool`, back to `commands.reset` alone) were
  removed: the outer keys remount them, so those mutants (M27, M30) had become equivalent; mutants RF1-K1..K3 on the outer keys are
  killed.
- **Digest pinned (review mutant R03).** A test pins the exact name of a synthetic exercise (computed apart from the code) and that two
  students' digests of one exercise differ; R03 (`itemName("", …)`) is killed.

## 11. Review Fix 2 (re-review of `0184acd8`: CLEAN, two optional items)

- **Survivor N7** (`fresh={commands.reset !== 0}` in place of `!== firstReset`): a test now pins "A resets the exercise, then the owner
  becomes B's in the same tab": B's own draft loads (it is not emptied as a fresh reset) and A's draft is left as A last built it. With
  N7 planted on `0184acd8` it fails (`expected +0 to be 1`); N7 is killed; it passes on the head.
- **§6.3** shows the final head's exact gzip bytes.
