# B5 — the network-lab draft belongs to its student

B4 (`docs/enterprise-student-device-data-b4.md`) bound a student's other data on a shared device to the student. It left one known
leak for later (B4 §8, review item R8): the project editor's «من مختبر الشبكات» read the network lab's **device-wide** draft, so on a
shared computer one student could draw the previous student's network into their own project drawing and attach it to the project's
exam form. The owner approved this phase on **2026-12-23** («ربط مسودة مختبر الشبكات بالطالب مع تنظيف عند الخروج، بنفس أسلوب B4»).

Nothing else changes: no API route, no server data, no grading rule, no service worker and no budget. The network lab is practice
(nothing is sent or graded); the server decides nothing from its draft (AGENTS.md §10).

## 1. Who writes and reads `eb.networkLab.draft.v1` (baseline `596f3a7d`, B4 merged)

Every use of the name and of the components that receive it was searched (`src/`, `scripts/`, `public/`, `browser-harness/`, the
tests).

| Where | Context | Before B5 | B5 |
|---|---|---|---|
| `StudentToolDock` → `NetworkLabTool draftKey` (writes at every change; removes the draft when the network is empty) | the book's tool bar (`labHandoff`), reached through `CourseToolDock` → `LearningReader` | the device-wide name, for **every** reader of a book | a **student's** book: the student's own name (§2); a **teacher's** book: the device-wide name, unchanged |
| `StudentToolDock` → `BookDiagramTool` → `DiagramEditorTool labDraftKey` («من مختبر الشبكات» in the book's «محرّر المخططات») | the same tool bar | reads the device-wide name | reads the same name as the lab next to it: the student's own, or the teacher's device-wide one |
| `StudentProjectPanel` → `DiagramEditorTool labDraftKey` («من مختبر الشبكات» in a project's «مخططات المشروع») | the student's project page | reads the device-wide name: **the leak** | reads **only** the signed-in student's own lab draft; an unreadable session reads none |
| `StudentReader` (student portal) | a student's book | — | gives the student's name to the Reader (§2) |
| `LearningMaterialsPage` (teacher's library and preview) | a teacher's book | the device-wide name | unchanged |
| `StudentExamPage`, `ExamPreview` | an exam's tool bar (no `labHandoff`) | no draft | unchanged: no draft, whatever name is given; since Review Fix 1 the tool bar holds **no lab name at all** outside a book, so neither the exam's lab nor its «محرّر المخططات» «من مختبر الشبكات» can reach a draft (§2, §10) |
| `NetworkBuildActivity` («ابنِ الشبكة» exercises) | the book's pages | its own `eb.networkBuild.v1.<blockId>`, never this name | unchanged (§5, F2); **resolved by B6** (`docs/enterprise-student-book-drafts-b6.md`): a student's own draft |
| `scripts/check-network-lab-browser.mjs` | the **teacher's** book in Chromium (certification only, not in a workflow) | restores the device-wide draft after a reload | unchanged; passes on the head (§6.5) |

## 2. Binding

`src/student/deviceData.ts`, B4's owner and nothing new:

- **Name**: `networkLabDraftKey(studentId)` = `eb.networkLab.draft.v2:<owner>`, `<owner>` = B4's `deviceDataOwner` (32 hex digits of a
  SHA-256 of the server-issued id, never the id, never B3's exam owner). One draft per student, as the book's lab had one per device.
- **Fail closed**: an empty or blank id gives `""`, and `""` means **no draft at all**: the lab keeps none, «من مختبر الشبكات» reads none.
  Never the device-wide name.
- **Where the name comes from**: `StudentReader` computes it from the student's id (as it computes B4's owner) and hands it through
  `LearningReaderWithTraining` → `LearningReader` → `CourseToolDock` → `StudentToolDock`. `LearningReaderWithTraining` forwards it for a
  **student** session only, and a student session without one gets `""` (none), so no student path can fall back to the device-wide
  draft. A teacher session gets nothing (the device-wide name), whatever a host passes. The project page computes the same name from
  its session token (as B4's project draft).
- **No import into the tool bar**: the tool bar receives the name as text, so `StudentToolDock`, `CourseToolDock` and the Reader carry
  no digest code (the Reader's first-load budget; B4 §2). The name is computed where B4's owner already is.
- **Decided at the source** (Review Fix 1, R2): the tool bar takes its lab draft name from `toolBarNetworkLabDraftKey(book, name)`
  (`src/studentTools/networkLabDraftName.ts`): **no name outside a book** (an exam's tool bar), whatever name it is given; in a book the
  student's own name, none for `""`, and the device-wide name only when no name is given (the teacher's book). The `book ?` guards where
  the lab and the book's diagram editor receive the name stay as a second line.
- The tool bar **remounts the lab** when the name changes (a second guard, as B4's editor: a lab open in one student's name never writes
  its network under another's).
- The lab writes its draft at every change (it has no delay, unlike the diagram editor's 0.4 s): nothing of it is ever pending at the
  sign-out (B4 §4, 3a).

**What this is and is not** (B3 §2, B4 §2): a binding and a privacy measure, not encryption. The network stays readable in the browser
storage with the developer tools, until the student's sign-out. The app never shows it to another student.

## 3. The device-wide draft written before B5

Before B5 the student's book and the teacher's book both wrote `eb.networkLab.draft.v1`, with no owner. A draft found there may be any
student's of the device, or a teacher's (a teacher's book on the same browser profile). Its owner cannot be known, so:

- **No student's page ever reads it again**: not the student's book lab, not the book's diagram editor, not the project editor. Moving
  it into the first student who opens the lab would show a previous student's network to whoever came first: the leak B5 closes.
- **It is never removed by a student's step** (sign-out, housekeeping): it may be a teacher's network, and the teacher's book still
  uses that name (§4). Removing it would lose a teacher's work.
- It stays the teacher's book draft (CE5), reachable from a teacher's «مختبر الشبكات» on that device, as it always was.

The cost: a student who built a network in a book **before** the update no longer finds it in their book's lab after the update (it
stays on the device, unchanged). It was never theirs alone: anyone at the book saw it. A network the student saved with «احفظ في ملف»
opens as before («افتح ملفًا»; the project editor's «افتح ملف الشبكة»). Owner question **B5-Q1** (§7), safe default implemented.

## 4. Teachers

The teacher's book (library and preview, `LearningMaterialsPage`) keeps the device-wide name: teacher behaviour is **unchanged**. No
privacy reason requires otherwise: since B5 no student's page reads that name, so a teacher's network never reaches a student, and a
student's network never reaches a teacher through it any more (only the drafts written before B5, §3). Binding the teacher's lab to
the teacher's own owner (as B4 did for the teacher preview's «✓ حُلَّ» marks) would hide a teacher's earlier network from that teacher
on the first open after the update, for no student's benefit. Owner question **B5-Q3**.

## 5. The student's own sign-out

`StudentShell` → `sharedDevice.ts`, extending B4 §4:

1. The student's own network-lab draft leaves the device with the rest of B4's own data (`clearStudentDeviceData`). Another student's
   draft and the device-wide draft are **never** touched.
2. **It asks first when the lab holds a network.** Decision, with the evidence:
   - B4 asks before removing a project drawing because "a drawing is the student's only copy until they save it to a file" (B4 §4,
     Retention), and removes without asking what is not work or has another copy (the marks, the position, an empty draft). A lab
     network is exactly like the drawing: the only copy until «احفظ في ملف», often an hour of building and configuring.
   - The lab itself tells the student «الشبكة تُحفظ تلقائيًا مسودةً في هذا المتصفح». Before B5 the network stayed in the browser after
     a sign-out. Deleting it silently at the sign-out would be the surprising loss B3 and B4 refused for answers and drawings.
   - The question names how to keep it, with the labels the student sees: «الأدوات» (the book's tool bar button), «مختبر الشبكات» (the
     tool's name in its menu), «احفظ في ملف» (the lab's button). A test reads each label from the rendered tool bar and lab (B4 R5).
3. **The words** (Arabic, in B4's dialog «تسجيل الخروج», buttons «الخروج وحذفها» / «البقاء», right to left):
   - a network only (`SIGN_OUT_NETWORK_TEXT`): «على هذا الجهاز شبكة لك في «مختبر الشبكات». إن أردت الاحتفاظ بها فافتح «الأدوات» في
     الكتاب، ثم «مختبر الشبكات»، واضغط «احفظ في ملف». إذا خرجت الآن فستُحذف من هذا الجهاز.»
   - with a question asked anyway (unsent answers, a project drawing, both): B4's question unchanged, then one more line
     (`SIGN_OUT_NETWORK_LINE`): «وستُحذف أيضًا شبكتك في «مختبر الشبكات»؛ إن أردت الاحتفاظ بها فافتح «الأدوات» في الكتاب، ثم «مختبر
     الشبكات»، واضغط «احفظ في ملف» قبل الخروج.»
   - B4's «✓ حُلَّ» line stays the last line, when the student has marks.
   - An empty lab (the lab removes its draft itself when the network is emptied) asks nothing. Without a network, B4's questions are
     exactly as before.
4. «البقاء» keeps everything and the student stays signed in. A 401 is not a sign-out: nothing is removed (B3, B4).
5. **On the student's own device too** (B4 §4): the explicit sign-out removes the network on any device, after the question.

## 6. Evidence

All data synthetic. Baseline `596f3a7dc21cd9679435a18c042626b785f45685` (origin/main with B4 #987).

### 6.1 Fail-first

`src/projects/StudentProjectPanel.networkLab.b5.test.tsx` drives the REAL student Reader of the networks book (`StudentReader` →
`LearningReaderWithTraining` → `LearningReader` → `CourseToolDock` → `StudentToolDock` → `NetworkLabTool`), the REAL project page and the
REAL shell, and uses only APIs that existed before B5. Copied unchanged into a detached copy of the baseline (`git archive`, its own
`npm ci`): **6 fail, 3 pass** (pins). On the head: 9/9.

| Test | Baseline failure |
|---|---|
| A builds a network in the book's lab; B on the same device: the project editor's «من مختبر الشبكات» offers nothing of A's | `expected 'في المختبر على هذا الجهاز شبكة فيها 2…' to be null` (B is offered A's network) |
| B opening the book's lab starts empty, builds B's own; A's comes back to A | `expected 2 to be +0` (B's lab opens A's network) |
| B's book diagram editor «من مختبر الشبكات» offers nothing of A's | `expected 'في المختبر على هذا الجهاز شبكة فيها 1…' to be null` |
| the device-wide draft is never opened for a student, and stays as it was | `expected 'في المختبر على هذا الجهاز شبكة فيها 3…' to be null` |
| no readable student: the book's lab keeps no draft, and the project editor reads none | `expected 3 to be +0` |
| A's sign-out removes A's network; B's stays for B | `expected 3 to be +0` (A's lab, after A's sign-out, opens the shared draft) |

Pins (pass on both): «PIN: A's own project editor still offers A's network» (named `PIN:` since Review Fix 1, R4); «PIN: nothing
written names the student»; «PIN: the teacher's reader keeps … the device-wide name» (whatever a host passes).

### 6.2 Other tests (new API, so not fail-first)

- `src/student/deviceData.b5.test.ts`: the name (one per student, the opaque owner, never the id or B3's owner, never the device-wide
  name, `""` for an empty or blank id); the unsaved check (A's own draft with a device only; empty, unreadable, device-less, B's, the
  device-wide one: no); the sign-out's scope (A's goes, B's and the device-wide one stay, no id removes nothing); the housekeeping
  never moves or removes the device-wide draft; blocked storage; the shell's question in every combination (network only; with answers,
  a drawing, both; with the «✓ حُلَّ» line last; B4's questions unchanged without a network); the words.
- `src/studentTools/networkLab.b5.test.tsx`: the tool bar with a student's name, with `""` (none kept, none read, not even the
  device-wide one), without a name (teacher, pin), in an exam (pin: none kept; and, since Review Fix 1, «محرّر المخططات» → «من مختبر
  الشبكات» offers nothing with the device-wide draft and the student's own on the device, with and without a name, and a name given or
  changed never reaches the exam's lab — §10); the name's source rule (Review Fix 1); the lab remounted when the name changes in the same tab;
  the Reader's wrapper (a student session without a name keeps none; with one, there); the question's labels read from the rendered
  tool bar and lab; the shell's dialog (RTL, «البقاء», «الخروج وحذفها» removes A's only; an empty lab asks nothing; the marks line).
- No existing expectation changed. The CE5 tests of the lab and the DG7 tests of «من مختبر الشبكات» (`networkLab.n1.tool`,
  `n3.connect`, `diagramEditor.dg1.tool`) use the tool bar without a name — the teacher's path — and pass unchanged.

### 6.3 Mutation campaign

B4's harness (`run.cjs`, B3's rules): one exact text replacement per mutant, the focused suite (9 paths: the three B5 files, B4's
device-data, project and Reader files, the lab's N1 tool test, the diagram editor's DG1 test, `src/shell/`; `--bail=1`), the file
restored byte-for-byte and checked by SHA-256 after every run, a timeout never counted as a kill. Unmutated control: 35 files, 321
tests passed. On `8027a5be`: **34 mutants — 34 KILLED, 0 SURVIVED, 0 TIMEOUT** (longest run 23 s, limit 420 s). Afterwards the eight
files' SHA-256 matched, the `src` index hash was unchanged and `git status` was clean. (One test was renamed after this campaign, with
the `PIN:` prefix — R4; the table uses the new name. The independent review's own 18 mutants found one survivor, Y14, killed in Review
Fix 1 — §10.)

| Id | File | Planted defect | Outcome | Killed by (first failing test) |
|---|---|---|---|---|
| M1 | deviceData | one lab-draft name for every student | KILLED | A builds a network in the book's lab; B … offers nothing of A's |
| M2 | deviceData | a name without an id (fail open) | KILLED | one per student: the opaque owner … nothing without an id |
| M3 | deviceData | the student's name is the device-wide draft (the defect) | KILLED | one per student … never the device-wide name |
| M4 | deviceData | the raw student id in the name | KILLED | one per student … never the id |
| M5 | deviceData | an empty network counts as one | KILLED | only A's own draft with a device counts … |
| M6 | deviceData | the check looks at the device-wide draft | KILLED | only A's own draft with a device counts … |
| M7 | deviceData | an unreadable draft counts as a network | KILLED | only A's own draft with a device counts … |
| M8 | deviceData | the sign-out keeps the student's lab draft | KILLED | A's goes; B's and the device-wide draft stay; no id → nothing removed |
| M9 | deviceData | the sign-out removes every student's lab draft | KILLED | same |
| M10 | deviceData | the sign-out removes the device-wide draft too (a teacher's work) | KILLED | same |
| M11 | deviceData | the housekeeping removes the device-wide draft | KILLED | clearCopiesAtSignOut … the housekeeping never moves or removes the device-wide one |
| M12 | StudentReader | a "migration" copies the device-wide draft into the student who opens the book | KILLED | the device-wide draft … is never opened for a student, and stays as it was |
| S1 | sharedDevice | the sign-out never asks about a network | KILLED | A with a network: asked first (RTL dialog) … |
| S2 | sharedDevice | with another question, the network line is dropped | KILLED | with a question asked anyway … the network is one more line |
| S3 | sharedDevice | a network alone gets the short line, not its question | KILLED | a network only: its own question … |
| S4 | sharedDevice | the question's save-to-file label drifts from the lab's button | KILLED | the words: Arabic, the lab named … |
| S5 | sharedDevice | the question's tool bar label drifts from the button | KILLED | the question names the labels the student sees … |
| S6 | sharedDevice | the network question is asked for the device-wide draft too | KILLED | a network only: its own question; … another student's network: no question |
| K1 | StudentToolDock | no name (teacher) keeps no draft | KILLED | PIN: the teacher's reader keeps the lab's draft under the device-wide name |
| K2 | StudentToolDock | an empty name falls back to the device-wide draft (fail open) | KILLED | no readable student: the book's lab keeps no draft … |
| K3 | StudentToolDock | the lab ignores the student's name | KILLED | PIN: A's own project editor still offers A's network |
| K4 | StudentToolDock | the book's diagram editor reads the device-wide draft | KILLED | a student's name: … the book's «من مختبر الشبكات» reads it |
| K5 | StudentToolDock | the lab is not remounted when the name changes | KILLED | the name changes while the lab is open … |
| K6 | StudentToolDock | an exam's tool bar keeps a lab draft | KILLED | PIN: an exam's tool bar (no book) keeps none |
| C1 | CourseToolDock | the book's tool bar drops the student's name | KILLED | a student session without a name keeps and reads no lab draft |
| L1 | LearningReader | the Reader does not hand the name to its tool bar | KILLED | same |
| W1 | LearningReaderWithTraining | a student session without a name falls back to the device-wide draft | KILLED | same |
| W2 | LearningReaderWithTraining | a teacher session takes the host's name | KILLED | PIN: the teacher's reader … (whatever a host passes) |
| R1 | StudentReader | the student Reader gives no name | KILLED | PIN: A's own project editor still offers A's network |
| R2 | StudentReader | no student id falls back to the device-wide draft | KILLED | no readable student: … |
| R3 | StudentReader | one name for every student of the device | KILLED | PIN: A's own project editor still offers A's network |
| P1 | StudentProjectPanel | the project editor reads the device-wide draft (the defect) | KILLED | PIN: A's own project editor still offers A's network |
| P2 | StudentProjectPanel | an unreadable session reads the device-wide draft (fail open) | KILLED | no readable student: … the project editor reads none |
| P3 | StudentProjectPanel | the project editor offers no lab draft at all | KILLED | PIN: A's own project editor still offers A's network |

### 6.4 Real Chromium (one browser context = one shared device)

`build-b5.mjs` builds the REAL `StudentShell` around the REAL book tool bar of the networks book (`CourseToolDock`, given the student's
name exactly as `StudentReader` computes it) and the REAL `StudentProjectPanel`. `matrix-b5.cjs` drives it against a simulated API; the
device first holds a device-wide draft from before B5 (three routers named `OLD-*`). On **phone (360×740), tablet (820×1180) and desktop
(1280×800)**: **3/3 passed** on the head, no page error, no sideways scroll at the dialogs.

| Step | What is checked |
|---|---|
| A | the book's lab opens **empty** (not the device-wide draft); A builds two PCs; closes the tab without signing out |
| B, same device | the project's «من مختبر الشبكات» offers **nothing** («لا شبكة محفوظة في المختبر على هذا الجهاز»), nothing drawn; B's book lab empty; B builds one PC; B's book diagram editor offers B's network only; no student id in any name or value; the device-wide draft unchanged |
| A again | A's project offers A's 2 devices; the sign-out **asks** (network only, RTL, on screen, a bottom sheet on the phone, names «الأدوات» and «احفظ في ملف»); «البقاء» keeps everything; A draws the network in the project; the sign-out asks again with B4's drawing question **and** the network line; «الخروج وحذفها» removes A's lab draft; B's and the device-wide draft untouched |
| A after | A's lab is empty and A's project offers nothing |
| B again | B's network still offered to B |

The names on the device after B's visit: `eb.diagramEditor.draft.v1` (B's book diagram editor, CE5), `eb.networkLab.draft.v1` (the
earlier draft, unchanged), `eb.networkLab.draft.v2:<owner>` (×2, one per student), `eb.projectDiagram.draft.v1:<owner>:<digest>`.

**The real `StudentReader` chain in Chromium** (Review Fix 1, R5): the independent review's own matrix built the REAL `StudentShell`
around the REAL `StudentReader` (book 791381, real tool bar: `StudentReader` → `LearningReaderWithTraining` → `LearningReader` →
`CourseToolDock` → `StudentToolDock`), the REAL `StudentProjectPanel` and the REAL teacher `LearningReaderWithTraining`, on the same three
viewports: head PASS in every run (seeded, no seed, leak check), baseline FAIL (A's lab opens the pre-B5 draft; B's project offers A's
network); the teacher's lab on the same device shows the pre-B5 draft and none of the students' drafts.

**The same matrix on the baseline bundle** (built from `596f3a7d`): 0/3 — A's lab opens the device-wide draft (3 devices). Without that
draft on the device, 0/3 at the leak itself: «B's project offers a network from the device: في المختبر على هذا الجهاز شبكة فيها 2 أجهزة
و0 كوابل.» (A's network). The head passes both ways (3/3 and 3/3).

### 6.5 Build

The build's guard passes. Exact gzip bytes (level 9, as the guard) against a baseline build of `596f3a7d`: initial JS graph 121,809 →
121,810 B (budget 125 KB = 128,000 B); the Learning Reader's first-load graph 43,329 → 43,366 B (+37 B, the name handed through the
Reader; budget 43 KB = 44,032 B, 666 B left). `CourseToolDock` 1,126 → 1,143 B, `StudentReader` 1,909 → 1,936 B (both lazy). The
sign-out's words are in the student portal's lazy chunk.

**The teacher's book in Chromium, unchanged.** `scripts/check-network-lab-browser.mjs` (N1's certification: the teacher's reader of
791381 on the production build with the in-process API) on the head's build, at 1280 and 390: all checks passed, among them «a reload
restores the network from the draft» — the device-wide draft of the teacher's book.

## 7. Owner questions (safe defaults implemented)

| # | Question | Implemented (safe default) | Alternatives |
|---|---|---|---|
| B5-Q1 | The device-wide `eb.networkLab.draft.v1` written before B5 (any student's of the device, or a teacher's) | **Owner approved, 2026-12-23**: the old device-wide lab draft stays with the teacher's book. **Left in place, never read, moved or removed for a student**; still the teacher's book draft (§3). A student's network from before the update is not shown to them again in the book (a saved file still opens) | (b) removed by the student housekeeping — can lose a teacher's network on a browser a teacher also uses; (c) an explicit «افتح الشبكة السابقة على هذا الجهاز» in the student's lab — shows whoever clicks a network that may be another student's; (d) moved into the first student who opens the lab — the leak itself |
| B5-Q2 | Does an unsaved lab network make the sign-out ask first? | **yes**, like a project drawing (§5): the only copy until «احفظ في ملف» | removed without a question, like the marks — a silent loss of work the lab says it keeps |
| B5-Q3 | The teacher's book lab | **unchanged** (device-wide, CE5) — no student reads it since B5 (§4) | bound to the teacher's own owner, as B4's teacher-preview marks |
| B5-Q4 | Finding **F1** (below, severity **high**): the book's device-wide diagram draft — a student's network drawn there included — can be attached to another student's project form | **Owner decision, 2026-12-23: phase B6, right after B5**; teacher unchanged. No code for it in B5 (B4-Q1 kept that draft device-wide) | bind the student's book diagram draft as B5 binds the lab and include it in the sign-out question, or offer «أرفق بالاستمارة» only from the project's own editor |
| B5-Q5 | Finding **F2** (below, severity **medium**): «ابنِ الشبكة» exercise drafts per device | **Owner decision, 2026-12-23: phase B6, with F1**; teacher unchanged. No code for it in B5 (B4-Q5's default until then) | bind them to the student, as here |

**Findings outside this phase's scope** (reported, not changed — the phase binds the network lab only). **Owner decision of 2026-12-23**
(question window): F1 and F2 become **phase B6, right after B5**, with the teacher unchanged; B5 writes no code for either.
**Both resolved by B6** (`docs/enterprise-student-book-drafts-b6.md`).

- **F1 — the book's diagram editor → a project's exam form. Severity: HIGH** (the same class as the leak B5 closes, into another
  student's project exam form). A student's book tool bar offers «أرفق بالاستمارة» in «محرّر المخططات» (DG21, `StudentToolDock`
  `BookDiagramTool`), whose draft is the device-wide `eb.diagramEditor.draft.v1` (CE5; B4-Q1 kept it). This carries **networks** too: a
  student's own network drawn there — with the lab's «ارسمها في محرّر المخططات», or with the book editor's own «من مختبر الشبكات» —
  stays in `eb.diagramEditor.draft.v1`. It **survives that student's «الخروج وحذفها»** (the book's diagram draft is not the student's
  data, B4-Q1), although B5's question says the lab network «ستُحذف من هذا الجهاز», and the next student on the device finds it in the
  book's diagram editor and can attach it to their own project's exam form with «أرفق بالاستمارة». Evidence: my probe on the head (A
  draws one component; B finds it, 1 node, and «أرفق بالاستمارة»), and the independent review's wider probe with the REAL `StudentReader`
  for both students (A builds 3 PCs in the book's lab and presses «ارسمها في محرّر المخططات»; B opens the book's «محرّر المخططات»: A's
  topology PC1–PC3 and «أرفق بالاستمارة»). Identical on the baseline: pre-existing, not made worse by B5. B5 only stops that draft from
  receiving **another** student's network through «من مختبر الشبكات».
  **Resolved by B6** (`docs/enterprise-student-book-drafts-b6.md` §2, §5): in a student's book the diagram draft is the student's own
  (`eb.diagramEditor.draft.v2:<owner>`), none without a readable student; the student's sign-out removes it, asking first; the device-wide
  draft stays the teacher's and is never read for a student.
- **F2 — «ابنِ الشبكة» drafts.** `eb.networkBuild.v1.<blockId>` (`labConfig.ts`) is per device. A student opening the same exercise sees
  the previous student's network, and «تحقّق من شبكتي» sends it to the server, which may record a Study-Practice result for it
  (`NetworkBuildActivity`: «لا يُحسب في نقاط القوة» only when the server says `study: false`). It never reaches a project. B4 listed it
  (B4-Q5) with its safe default; the server still judges the network sent, it only cannot know who built it. **Severity: MEDIUM**
  (practice integrity and privacy; no official grade). The independent review also showed that A's draft **unfolds an exercise marked
  `afterQuestions`** for B (`NetworkBuildActivity` `hasDraft`): the folding that keeps the answer's network hidden until the page's
  questions are answered does not apply to B, B sees A's two devices, and B's «تحقّق من شبكتي» sends A's network. Identical on the
  baseline. **Resolved by B6** (`docs/enterprise-student-book-drafts-b6.md` §2, §5): each exercise's draft is the student's own
  (`eb.networkBuild.v2:<owner>:<digest>`), `afterQuestions` follows the student's own draft only, and the sign-out removes them, asking
  first; the device-wide drafts stay the teacher's.

## 8. Files

| File | Change |
|---|---|
| `src/student/deviceData.ts` | `networkLabDraftKey`, `unsavedNetworkLab`; the sign-out removes the student's own; the device-wide name named and left alone |
| `src/student/exam/sharedDevice.ts` | the sign-out's question about a network (own text, or one more line), with the labels' constants |
| `src/studentTools/StudentToolDock.tsx` | `networkLabDraftKey`: the student's name / none / the device-wide name (teacher); the book diagram editor reads the same; remount per name |
| `src/studentTools/networkLabDraftName.ts` | (Review Fix 1, R2) the tool bar's lab draft name, decided at the source: none outside a book |
| `src/studentTools/CourseToolDock.tsx`, `src/learning/reader/LearningReader.tsx` | hand the name through |
| `src/learning/training/LearningReaderWithTraining.tsx` | a student session only; none without one; a teacher never |
| `src/student/StudentReader.tsx` | the student's name from the student's id |
| `src/projects/StudentProjectPanel.tsx` | «من مختبر الشبكات» reads the signed-in student's own draft only |
| `src/shell/StudentShell.tsx` | comment |
| tests | `src/projects/StudentProjectPanel.networkLab.b5.test.tsx`, `src/student/deviceData.b5.test.ts`, `src/studentTools/networkLab.b5.test.tsx` |
| docs | this record; a note in the B4 record (§1, §8) |

## 9. Known limits

- **Not encryption** (§2), as B3 and B4.
- **The Reader's path in Chromium**: my matrix used the real tool bar given the name as `StudentReader` computes it; the independent
  review's matrix covers the REAL `StudentReader` chain on all three viewports (§6.4, R5), and the test environment covers it too (§6.1).
- **Pre-B5 networks** are not shown to their student again (§3, B5-Q1).
- **Retention** as B4: until the student's own sign-out; a lab computer where students only close the tab keeps each student's network,
  bound and never shown to another student, until the school lab mode (B3's O4). O4 (`docs/enterprise-school-lab-mode-o4.md`) keeps
  the network unchanged in a class in lab mode (it covers the exam answer copies only; owner question O4-Q2).
- **F1 and F2** (§7) are outside this phase: phase B6, right after B5 (owner decision 2026-12-23) — resolved by B6
  (`docs/enterprise-student-book-drafts-b6.md`).

## 10. Review Fix 1 (independent review of `2b38d22d`: NOT READY, one mandatory finding)

**M1 — the exam's «من مختبر الشبكات» had no test.** Since B5 an exam's tool bar (no `labHandoff`, no name, like a teacher's) computed
the device-wide name, and only the `book ?` guard where the book's diagram editor receives it kept an exam's «محرّر المخططات» from
offering the device's lab draft. The review's mutant Y14 (that guard removed) survived every tool, exam tool bar and exam form test.
New test in `src/studentTools/networkLab.b5.test.tsx`: «an exam's tool bar (no book): «محرّر المخططات» → «من مختبر الشبكات» offers
nothing — not the device-wide draft, not the student's own» (the device holds both; with a student's name and without one). Y14
planted on the pre-R2 tree (`B5-mut` harness, one exact replacement, SHA-256 restore): **KILLED** by that test — `expected 'في المختبر
على هذا الجهاز شبكة فيها 2…' to be null` (the exam offered the student's own draft).

**R2 — decided at the source.** `src/studentTools/networkLabDraftName.ts` `toolBarNetworkLabDraftKey(book, name)`: no name outside a
book, whatever name is given; in a book exactly as before (the student's own name, none for `""`, the device-wide name when none is
given). `StudentToolDock` takes its lab name from it with `labHandoff`; the `book ?` guards stay as a second line. Two more tests: the
rule itself (outside a book: none for a student's name, none, `""`, the device-wide name; in a book: unchanged), and «an exam's tool bar
holds no name: a name given, or changed, never reaches its lab (no remount, nothing kept)». **The teacher's book is unchanged**: the
teacher pins (`networkLab.b5` «PIN: no name (the teacher's reader)», `StudentProjectPanel.networkLab.b5` «PIN: the teacher's reader
keeps …»), the CE5 / DG7 tests (`networkLab.n1.tool`, `n3.connect`, `diagramEditor.dg1.tool`) pass, and mutant G5 (the teacher's book
loses the device-wide name) is killed.

**Mutants of the new guard** (`B5-mut/rf1/`: `run-multi.cjs` — one or more exact replacements, every file touched restored and
SHA-256-checked after each run, a timeout never a kill, no `--bail`; 10 test paths: the three B5 files, B4's device-data, project and
Reader files, all `networkLab*` and `diagramEditor*` tool tests, `StudentToolDock.t2`, `src/shell/`). Unmutated control: 41 files, 442
tests passed. Afterwards both files' SHA-256 matched and `git status` was as before.

| Id | Planted defect | Outcome | Killed by (first failing test) |
|---|---|---|---|
| G1 | the source guard removed (outside a book the helper names a draft) | KILLED | an exam's tool bar holds no name … |
| G2 | the source guard inverted (a book gets no name, an exam one) | KILLED | a student's name: the lab keeps its network there … |
| G3 | outside a book the helper passes the given name through | KILLED | an exam's tool bar holds no name … |
| G4 | outside a book the helper returns the device-wide name | KILLED | outside a book: no name, whatever name is given … |
| G5 | the teacher's book loses the device-wide name | KILLED | PIN: no name (the teacher's reader) … |
| G6 | a student's empty name falls back to the device-wide name (fail open) | KILLED | an empty name (no readable student) … |
| G7 | the source guard removed **and** Y14 | KILLED | an exam's tool bar (no book): «محرّر المخططات» → «من مختبر الشبكات» offers nothing … |
| G8 | the source guard removed **and** both `book ?` guards (lab write, diagram read) | KILLED | PIN: an exam's tool bar (no book) keeps none … |
| G9 | the dock tells the helper it is always a book, **and** Y14 | KILLED | an exam's tool bar (no book): «محرّر المخططات» … |
| G10 | the dock back to the pre-R2 inline name, **and** Y14 (= Y14 on the pre-R2 tree) | KILLED | same |
| G11 | the dock tells the helper it is always a book, **and** the lab's write-side `book ?` removed | KILLED | PIN: an exam's tool bar (no book) keeps none … |
| E3 | the dock tells the helper it is always a book (alone) | KILLED | an exam's tool bar holds no name … |
| E4 | the dock back to the pre-R2 inline name (alone) | KILLED | same |
| E1 | Y14 alone, after R2 | EQUIVALENT (survives) | — |
| E2 | both `book ?` guards removed, after R2 | EQUIVALENT (survives) | — |

**13 KILLED, 2 equivalent, 0 TIMEOUT.** E1 and E2 are equivalent by construction, not missed: after R2 the tool bar's name is
`undefined` whenever `book` is false (`book` is `labHandoff`, the helper's argument; G1, G3, G4 and the "holds no name" test pin it), so
`book ? labDraftKey : undefined` and `labDraftKey` are the same value in every render. They are the second line of defence; removing
the first line with them (G7, G8) is killed.

**R1, R4, R5, owner decisions.** F1 rewritten with the review's wider evidence and rated high, F2 rated medium with the
`afterQuestions` detail (§7); the owner's decision of 2026-12-23 recorded: F1 and F2 → phase B6 right after B5, teacher unchanged, no
code in B5. B5-Q1 approved by the owner on 2026-12-23. The fail-first test that passes on the baseline is now named «PIN: A's own
project editor still offers A's network («من مختبر الشبكات»)» (§6.1, §6.3). The review's Chromium matrix of the real `StudentReader`
chain is cited in §6.4 and §9.
