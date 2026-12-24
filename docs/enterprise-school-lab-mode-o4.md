# O4 — «وضع مختبر المدرسة»: a per-class school lab mode

The owner approved this phase on **2026-12-23** as option **(a)** of B3's decision O4 (`docs/enterprise-shared-device-protection-b3.md`
§6): a **per-class teacher toggle**. In the owner's words of the B3 table: «In lab mode: copies only in `sessionStorage` (gone with the
tab), a short grace (O2 c — at once), the sign-out always removes». This record says how each part was built, what was decided
conservatively where the wording left room, and what is left to the owner (§7).

Grading safety stays absolute (AGENTS.md §10): **no answer the server has not acknowledged is lost or dropped silently** because of lab
mode. Nothing changes in grading, the Runner, coding question versions, the Monaco engines, completion gating, official timing or any
deadline. The server stays the only authority; the client remains presentation only.

## 1. What a class in lab mode changes

| Where | Without lab mode (unchanged, B3–B7) | With lab mode |
|---|---|---|
| Device copy of unsent exam answers (D1/B3) | `localStorage`, opaque name and owner, kept until sent / its end + 3 days / 30-day backstop / its student's sign-out | **`sessionStorage` of the tab** (same opaque name, owner and record), gone with the tab; when the tab cannot keep it, on the device as before (§3.2) |
| Closing or reloading the tab with unsent answers | the exam page asks (`beforeunload`, D1); after leaving the exam page the device copy survives | the exam page asks, **and the tab asks on every other screen too** (portal, Reader, the sign-in page after an expired session) while it keeps such a copy (§3.4) |
| The student's own «تسجيل الخروج» | asks first when own answers are unsent («البقاء» / «الخروج وحذفها»), then removes the student's own copies | the same question with **one more line**: the answers are kept in this tab only and also leave when it closes; the same removal (§4) |
| Strict-exit marker (B2/B3) | device, opaque, holds no answer | unchanged (it is what keeps an exited strict attempt from being continued) |
| Book drafts, «✓ حُلَّ» marks, reader position (B4–B7) | device, bound to the student, removed at the student's sign-out (asked first) | **unchanged** — owner question O4-Q2 |
| Grading, saves, deadlines, the server's records | — | **unchanged** |

## 2. The setting on the server

- **Storage.** `labMode: true` on the class document (`platform/classes/<id>.json`). A class without lab mode never carries the field: every
  class stored before O4 keeps exactly its shape, and turning the mode off **removes** the field again. **No migration**; an absent field is
  off. `api/src/lib/class-lab-mode.js` (`labModeOf`, `parseLabMode`, `applyLabMode`, `labModeField`) — the same shape as TU1's class type.
- **Only the exact boolean `true` is on.** A stored `"true"`, `1` or anything else reads as off (§2.1).
- **The route.** `manage-classrooms.js`, action **`setLabMode`** `{classId, labMode}` (the existing class-settings route, like TU1's
  `setClassType`; no new route):
  - capability **`classes.class.manage`** — declared in `api/src/lib/access/route-capabilities.js` (`setlabmode`) and asked at the route's
    dispatch point (`requireCapability`), as every action of the route; **no new capability**, so no teacher gains or loses anything;
  - **tenancy**: the route's existing check — only the teacher's own (or a shared pre-tenancy) class; another teacher's class is answered
    404 like a missing one; the class id must be a safe id (400 before any read);
  - an **archived** class is read-only (403), in both directions;
  - `labMode` must be a boolean: anything else, absent included, is **refused** (400 `LAB_MODE_INVALID`), never defaulted;
  - CAS write (`mutateJsonWithRetry`) touching only `labMode` + `updatedAt`; setting the current value writes and audits nothing;
  - **audited** like every class setting change: `class.setLabMode` `{from, to}` (actor, class id and name).
- **The class list** (GET) carries `labMode: true` only for a class with the mode on; every other row is exactly as before (no key).
- `api/tests/route-capabilities-p3b.test.js` (every action declared and asked) and `api/tests/certification-route-sweep-p9b1.test.js`
  (every key of the map, called by a teacher who holds nothing, in the enforce mode → 403, storage untouched) cover the new key
  automatically; both stay green. The owner console (`owner-classes.js`) does not change the setting (O4-Q5).

### 2.1 What the student receives, and an unreadable value

- **Channel.** The **assignment payload** (`student-assignment.js`) adds `labMode: true` when the assignment's **own class** has the mode on
  (`studentAssignmentAccess` already reads that class: no extra storage read). It is the smallest truthful channel: the device copy belongs
  to one assignment, and the assignment's class is the one whose teacher decided. A student in two classes (P11-A) gets each assignment's
  own class's setting. Without lab mode the payload is **byte-identical** to the pre-O4 one (pinned). Before the start, after the start
  and for a legacy untimed assignment alike.
- **Fail closed — towards the answers.** On the server and in the exam page, only the exact `true` turns lab mode on; anything else
  (absent, `false`, `"true"`, a number, an older API) keeps the device copy **as before B3–B7 left it** (opaque, bound to the student,
  removed at the student's sign-out). Reason: lab mode is the stricter mode for *privacy*, but it is the weaker one for *durability* (a
  copy in a tab does not survive the tab, a crash or a restart). Turning it on from a value nobody chose would trade a student's unsent
  answers for privacy the teacher did not ask for; AGENTS.md §10 puts the answers first. The privacy protections of B3 (opaque name, never
  shown to another student, removed at the owner's sign-out) still hold in that case.

## 3. The student's device copy in lab mode

`src/student/exam/answerJournal.ts` (the exam page passes `perTab: assignment.labMode === true` with every write; `StudentExamPage.tsx`).

### 3.1 Where it is written

- `perTab` → the copy is written to **`sessionStorage`** under the same opaque name, with the same record (`v: 2`, binding, owner, attempt,
  answers, `until`); it is **read back** like every write.
- Once it reads back, the **other place's** copy of the same binding leaves (a device copy written before the teacher turned the mode on,
  and an earlier-version v1 copy — B3's rule: only once the new copy is stored). Symmetrically, a device write (mode off) removes the tab's
  copy of the same binding once it reads back. So one binding has one copy.
- **Without lab mode** the device record is byte-identical to the pre-O4 one, and nothing is written to the tab (pinned).

### 3.2 When the tab cannot keep it (the unsent-answers guard)

A `sessionStorage` that refuses the write (full, blocked) or drops it silently (does not read back) → the copy is kept **on the device**,
exactly as without lab mode. Never dropped, and never a removal of the earlier device copy before the new one is stored (if neither
place can keep it, the earlier device copy stays). The server autosave remains the primary copy, as in D1.

### 3.3 Reading, the housekeeping, the counts and the sign-out

They look in **both** places: `readJournal` reads the tab's copy too (of two copies of one binding the later write is restored — both
are written by this client on this device's clock; a malformed or foreign tab copy is never restored and is removed); `clearJournal`
(sent, adopted, submitted) removes both; `pruneJournals`, `unsentJournalCount` and `clearJournalsAtSignOut` scan both. The strict-exit
markers stay on the device, and the R11 exemption (a copy whose strict exit is pending) reads the marker there.

### 3.4 «Gone with the tab» — never silently

The owner chose copies that are gone with the tab. A tab closed with unsent answers loses them on that device, so:

- **On the exam page** the existing D1 question before closing already asks (`beforeunload` while answers are unsaved).
- **On every other screen of the tab** (the portal after «العودة إلى المهام», the Reader, the games, the sign-in page after a 401) the
  journal module registers one `beforeunload` listener the first time the tab keeps (or finds, after a reload) a copy, and the browser asks
  before the tab closes or reloads **while a copy that may still be sent is kept in this tab**. Never without lab mode (the listener is not
  even registered — pinned).
- What the browser asks is its own generic question (browsers no longer show a page's text).

### 3.5 The grace «at once» (O2 c)

- A copy is removed **as soon as the server has the answers** (a confirmed save with nothing left unsent), and **when the open page adopts
  the server's state** that the attempt is over (a submit, a timed-out or strict finalize, another attempt) — D1's removals, already
  immediate, unchanged.
- A copy left behind by a closed tab **cannot exist** in lab mode: the tab took it. So the 3-day grace of B3, which exists for copies left by
  a closed tab, does not apply in practice.
- The retention constants (`END_GRACE_MS` 3 days, `NO_END_BACKSTOP_MS` 30 days) are **not shortened** for tab copies: a tab kept open past
  the attempt's last known end may still hold answers the server can accept (a teacher's extension, a late window, the server's own
  acceptance of an in-flight save), and removing them there would be the silent loss AGENTS.md §10 forbids. Owner question O4-Q3.

## 4. The sign-out in lab mode — exactly what happens to unsent answers

`src/shell/StudentShell.tsx` (unchanged), `src/student/exam/sharedDevice.ts`.

1. **Flush first.** The exam page is not open when the student signs out (the shell's sign-out is reached from the portal): leaving the exam
   page already asked when answers were unsaved («مغادرة بدون تسليم»), and its pending save is the page's own. The shell cannot send a copy
   (only the exam page merges a copy onto the server draft and saves it, QA-8), so there is nothing more to flush there.
2. **Ask, never delete silently.** When the student's own unsent answers are on the device or in the tab, the sign-out asks first, as B3:
   «على هذا الجهاز إجابات لك لم تصل إلى الخادم بعد. افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف من هذا الجهاز.»
   and, when some of them are kept in this tab, one more line: **«وفي وضع مختبر المدرسة تبقى إجاباتك هذه في هذا التبويب فقط، وتُحذف أيضًا
   إذا أغلقته.»** The B4–B7 lines follow as before.
3. **«البقاء»** keeps everything; the student stays signed in, opens the assignment and the exam page restores the copy from the tab and
   sends it. The tab asks before closing meanwhile (§3.4).
4. **«الخروج وحذفها»** (the student's explicit choice) removes the student's own copies — in the tab and on the device — with every copy no
   longer needed; another student's copy that may still be sent stays for that student (O1). With nothing unsent there is no question.
5. The strict-exit markers stay (B2). A 401 is not a sign-out: nothing is removed, and the tab keeps its copy for the next sign-in in that tab.

**«The sign-out always removes».** The sign-out removes the student's own copies every time it completes, in both places; it never offers
to keep answers on the computer after leaving. What it keeps is the **question** before removing unsent answers: removing them without it
would be a silent loss. Taking «البقاء» away was rejected for that reason (O4-Q1).

## 5. The teacher

`src/students/ClassesPane.tsx`, `src/TeacherPlatform.tsx`, `src/students/types.ts`.

- In the class's menu («إجراءات الصف …»), group **«أجهزة مشتركة»**, a checkbox **«وضع مختبر المدرسة»** — for an active class, shown only to
  a teacher whose access allows `classes.class.manage` (presentation only: the server asks the same capability).
- Ticking or unticking it opens a confirmation that says what it does before anything is sent:
  - on: «تفعيل وضع مختبر المدرسة للصف …؟ — لأجهزة يستخدمها عدة طلاب: إجابات الامتحان التي لم تصل إلى الخادم بعد تُحفظ في تبويب المتصفح فقط،
    وتُحذف بإغلاقه، بدل بقائها على الجهاز. يُسأل الطالب قبل إغلاق تبويب فيه إجابات لم تُرسل، وقبل الخروج. لا يتغيّر شيء في الحفظ على الخادم
    ولا في التصحيح.» → «تفعيل»;
  - off: «إيقاف وضع مختبر المدرسة للصف …؟ — تعود إجابات الامتحان التي لم تصل إلى الخادم بعد إلى الحفظ على الجهاز، فتبقى بعد إغلاق التبويب حتى
    تُرسل أو يخرج الطالب.» → «إيقاف».
- Then the class list is reloaded and a class with the mode on carries the chip **«مختبر المدرسة»**.
- Checked in real Chromium at 360×740, 820×1180 and 1280×800 (§8.3): inside the viewport, no sideways scroll.

## 6. Bundle

Measured with `scripts/check-bundle-budget.mjs`'s own closures, gzip level 9, base `c2f3b76d` vs head (`O4-tools/measure.mjs`):

| Graph | Base | Head | Budget |
|---|---|---|---|
| Initial JS graph | 122,472 B | 122,480 B (+8) | 128,000 B (125 KB) |
| Reader first load (beyond the initial graph) | 43,445 B | 43,447 B (+2) | 44,032 B (43 KB) — 585 B left |
| `answerJournal` chunk (lazy, StudentPortal's graph) | 1,591 B | 1,960 B | — |

No O4 code is in the initial graph or the Reader's first load: the journal is its own lazy chunk, the sign-out line is in the StudentPortal
chunk, the teacher's toggle in the TeacherPlatform chunk (all lazy). The +8 B / +2 B are the changed chunk names in those graphs' import
lists. No budget changed.

## 7. Owner questions (each implemented with the recommended default; nothing is irreversible)

| # | Question | Implemented (recommended) | Alternatives |
|---|---|---|---|
| O4-Q1 | «The sign-out always removes»: with own unsent answers, does the sign-out still ask and offer «البقاء»? | **yes** — asks, with one more line in lab mode; «البقاء» keeps them so the exam page can send them; «الخروج وحذفها» removes them | (b) no question in lab mode: unsent answers deleted at every sign-out — rejected (a silent loss, AGENTS.md §10) |
| O4-Q2 | Book drafts, «✓ حُلَّ» marks and the reader position (B4–B7) in lab mode | **unchanged** (on the device, bound to the student, removed at the student's sign-out after asking) — the owner's O4 wording names the exam copies | (b) in lab mode keep them in `sessionStorage` too (each editor's storage changes: a larger, separate phase); (c) in lab mode remove them at sign-out without asking |
| O4-Q3 | The grace «at once» (O2 c) | **realised by the tab**: a lab copy cannot outlive its tab; D1's immediate removals unchanged; retention constants not shortened (an open tab may still hold answers the server accepts) | (b) shorten the end grace for tab copies to 0 (risk: an extension, a late window or an in-flight save finds nothing) |
| O4-Q4 | An unreadable value on the client | **off** (device copy, B3 protections) — durability of unsent answers first (§2.1) | (b) on: privacy first, at the price of answers lost with a tab nobody chose to make temporary |
| O4-Q5 | Who changes the setting | **the class's teacher** (and anyone with `classes.class.manage` on that class) | (b) the owner from the console too (owner-classes.js; a later small change) |
| O4-Q6 | When the tab cannot keep the copy (full / blocked `sessionStorage`) | **on the device**, as without lab mode (never dropped) | (b) no device copy in lab mode (privacy first; the server autosave would be the only copy) |

## 8. Evidence

Baseline `c2f3b76d493cc31e3b838ff5db3a57d6eff66ec1` (origin/main when the phase started). Synthetic data only; nothing left the machine.
The full validation counts of the proposed head are in the handoff report and the pull request (AGENTS.md §6, §13).

### 8.1 Fail-first (on the baseline)

The five new test files, in variants that stub only the imports the baseline does not have (the new helpers), were run against a detached
worktree of `c2f3b76d`: **5 files failed, 29 tests failed, 18 passed (47)**. Among the failures: `setLabMode` answered *expected 400 to be
200* (the action did not exist); `LAB_MODE_INVALID` undefined; an archived class *expected 400 to be 403*; the student payload's `labMode`
undefined; the sign-out question without the lab line; no «وضع مختبر المدرسة» checkbox; the copy not in `sessionStorage`; a closed tab's
copy still restored from the device (1 save instead of 0); no question before closing the tab. The 18 that passed on the baseline are
reported as **pins**, not fail-first: the behaviour without lab mode (the device record and the exam page byte-identical, the B3
question without the lab line, a device copy never making the tab ask, the strict-exit markers kept), the capability refusal of a viewer
(the route's `"*"` key already maps to `classes.class.manage`), the class id checks, and the guards that the baseline meets because it
never uses the tab (the device fallback, the sign-out and `clearJournal` removals, another student's tab copy). Every test passes
on the head (51 in the five files: four were added after that run, among them the guard's «a copy that can no longer be sent does not
ask»).

### 8.2 Mutation (43 mutants, 43 KILLED)

Each mutant: one exact, unique replacement; ten test files (the five new ones, `route-capabilities-p3b`, `certification-route-sweep-p9b1`,
B3's sign-out and device-copy tests, D1's exam page journal test); time-out 600 s (none reached, about 15 s each); the file restored
byte-for-byte and its SHA-256 verified after every mutant, and `git status` clean. No mutant was applied while a commit was made or
another test run used the files.

| Id | File | Planted defect | Result | Killed by (first failing test) |
|---|---|---|---|---|
| S01 | `route-capabilities.js` | capability: setlabmode declared as view (weaker) | KILLED | `class-lab-mode-o4.test.js` — a teacher who may only view classes is refused 403 CAPABILITY_D (+1 more) |
| S02 | `manage-classrooms.js` | capability check skipped for setlabmode | KILLED | `certification-route-sweep-p9b1.test.js` — an assigned revision that denies everything: the same  (+2 more) |
| S03 | `manage-classrooms.js` | tenancy check skipped for setlabmode | KILLED | `class-lab-mode-o4.test.js` — a teacher who manages classes changes their own class, and is a (+1 more) |
| S04 | `manage-classrooms.js` | archived class not read-only for setlabmode | KILLED | `class-lab-mode-o4.test.js` — an archived class is read-only (403), in both directions |
| S05 | `class-lab-mode.js` | parse: any truthy value accepted (default instead of refusal) | KILLED | `class-lab-mode-o4.test.js` — client input: a boolean only; anything else — absent included — is refused, ne (+1 more) |
| S06 | `class-lab-mode.js` | default when absent: loose equality (1 reads as on) | KILLED | `class-lab-mode-o4.test.js` — only the exact stored boolean true is on; anything else (absent, a string, a n (+2 more) |
| S07 | `class-lab-mode.js` | default when absent: truthiness ("true" string reads as on) | KILLED | `class-lab-mode-o4.test.js` — on stores the field, off removes it (the pre-O4 document shape); the response  (+3 more) |
| S08 | `class-lab-mode.js` | off stores false instead of removing the field | KILLED | `class-lab-mode-o4.test.js` — on stores the field, off removes it (the pre-O4 document shape); the response  (+1 more) |
| S09 | `manage-classrooms.js` | idempotency removed (current value rewritten + audited) | KILLED | `class-lab-mode-o4.test.js` — a stored non-boolean value reads as off: «on» turns it into the boolean, «off» (+1 more) |
| S10 | `manage-classrooms.js` | audit record dropped | KILLED | `class-lab-mode-o4.test.js` — off → on → off, touching only labMode and updatedAt; the field is removed agai |
| S11 | `manage-classrooms.js` | audit from/to swapped | KILLED | `class-lab-mode-o4.test.js` — off → on → off, touching only labMode and updatedAt; the field is removed agai |
| S12 | `manage-classrooms.js` | class list: key always present (labMode:false rows) | KILLED | `class-lab-mode-o4.test.js` — a stored non-boolean value reads as off: «on» turns it into the boolean, «off» (+1 more) |
| S13 | `student-assignment.js` | student pre-start payload loses labMode | KILLED | `class-lab-mode-o4.test.js` — PIN: without lab mode (absent, false, a n (+2 more) |
| S14 | `student-assignment.js` | student full payload loses labMode | KILLED | `class-lab-mode-o4.test.js` — PIN: without lab mode (absent, false, a n (+1 more) |
| S15 | `student-assignment.js` | student payload: the home class decides instead of the assignment's own | KILLED | `class-lab-mode-o4.test.js` — the assignment's OWN class decides: a sha |
| C01 | `answerJournal.ts` | storage choice: any truthy perTab goes to the tab | KILLED | `labMode.o4.test.ts` — only the exact `true` keeps it in the tab (a value that is not a boolean keeps |
| C02 | `answerJournal.ts` | storage choice: perTab ignored (always the device) | KILLED | `StudentExamPage.labMode.o4.test.tsx` — lab mode turned on by the teacher while a device copy waits: it is restored, t (+3 more) |
| C03 | `answerJournal.ts` | lab write leaves the device copy behind | KILLED | `labMode.o4.test.ts` — lab mode turned on with a device copy present: the tab copy is written, read b |
| C04 | `answerJournal.ts` | unsent-answers guard: no device fallback when the tab cannot keep it | KILLED | `labMode.o4.test.ts` — GRADING SAFETY — the tab drops the write silently (it does not read back): the (+1 more) |
| C05 | `answerJournal.ts` | read-back check removed (a silently dropped tab write counts as kept) | KILLED | `deviceCopies.b3.test.ts` — a storage that accepts the moved copy but does not keep it: (+1 more) |
| C06 | `answerJournal.ts` | device write leaves the tab copy behind | KILLED | `labMode.o4.test.ts` — lab mode turned off with a tab copy present: the device copy is written, read  |
| C07 | `answerJournal.ts` | read ignores the tab copy | KILLED | `StudentExamPage.labMode.o4.test.tsx` — lab mode turned on by the teacher while a device copy waits: it is restored, t (+3 more) |
| C08 | `answerJournal.ts` | read prefers the tab copy even when older | KILLED | `labMode.o4.test.ts` — of a tab copy and a device copy of the same binding, the later write is re |
| C09 | `answerJournal.ts` | malformed tab copy kept | KILLED | `labMode.o4.test.ts` — a malformed or foreign tab copy is never restored and is removed on read 8 |
| C10 | `answerJournal.ts` | clearJournal leaves the tab copy | KILLED | `StudentExamPage.labMode.o4.test.tsx` — offline edit → page closed: the copy is in this tab only (nothing on the devic (+3 more) |
| C11 | `answerJournal.ts` | scan skips the tab store | KILLED | `StudentExamPage.labMode.o4.test.tsx` — the tab asks before closing while the answer is unsent — on the exam page and  (+3 more) |
| C12 | `answerJournal.ts` | sign-out removal hits the device store only | KILLED | `StudentShell.signOut.o4.test.tsx` — asks first, saying they leave with the tab; «البقاء» keeps them and B stays si (+3 more) |
| C13 | `answerJournal.ts` | sign-out removal: own tab copies spared | KILLED | `StudentShell.signOut.o4.test.tsx` — asks first, saying they leave with the tab; «البقاء» keeps them and B stays si (+3 more) |
| C14 | `answerJournal.ts` | housekeeping removal hits the device store only | KILLED | `labMode.o4.test.ts` — the housekeeping removes a tab copy no longer needed (its end + 3 days pas |
| C15 | `answerJournal.ts` | tab count includes device copies | KILLED | `StudentShell.signOut.o4.test.tsx` — PIN — B's unsent answers on the device only: the question has no lab line (+2 more) |
| C16 | `answerJournal.ts` | tab count of any student | KILLED | `labMode.o4.test.ts` — the unsent count includes the tab's copies; the tab count counts only thos |
| C17 | `answerJournal.ts` | tab guard never asks | KILLED | `StudentExamPage.labMode.o4.test.tsx` — the tab asks before closing while the answer is unsent — on the exam page and  (+1 more) |
| C18 | `answerJournal.ts` | tab guard registered without lab mode (device write) | KILLED | `labMode.o4.test.ts` — PIN — without lab mode the module never even registers a bef |
| C19 | `answerJournal.ts` | tab guard asks for copies that can no longer be sent | KILLED | `labMode.o4.test.ts` — a tab copy that can no longer be sent (its end + 3 days pass |
| C20 | `answerJournal.ts` | tab guard not registered for a tab copy found after a reload | KILLED | `labMode.o4.test.ts` — PIN — without lab mode the module never even registers a bef |
| C21 | `sharedDevice.ts` | sign-out lab line: tab count replaced by the unsent count | KILLED | `StudentShell.signOut.o4.test.tsx` — PIN — B's unsent answers on the device only: the question has no lab line (+1 more) |
| C22 | `sharedDevice.ts` | sign-out lab line: always added with unsent answers | KILLED | `StudentShell.signOut.o4.test.tsx` — PIN — B's unsent answers on the device only: the question has no lab line (+1 more) |
| C23 | `StudentExamPage.tsx` | exam page: a truthy non-boolean labMode keeps the copy in the tab | KILLED | `StudentExamPage.labMode.o4.test.tsx` — PIN — without lab mode (absent / false / not a boolean) the copy is kept on th |
| C24 | `StudentExamPage.tsx` | exam page: lab mode never reaches the copy (the effect that keeps the key current) | KILLED | `StudentExamPage.labMode.o4.test.tsx` — lab mode turned on by the teacher while a device copy waits: it is restored, t (+3 more) |
| C25 | `ClassesPane.tsx` | UI: toggle shown without the manage capability | KILLED | `labMode.o4.test.tsx` — a teacher who may not manage classes gets no toggle (presentation only — the s |
| C26 | `TeacherPlatform.tsx` | UI: no confirmation before sending | KILLED | `labMode.o4.test.tsx` — off → the teacher ticks it, reads what it does, confirms: setLabMode true is s (+1 more) |
| C27 | `TeacherPlatform.tsx` | UI: the inverted value is sent | KILLED | `labMode.o4.test.tsx` — off → the teacher ticks it, reads what it does, confirms: setLabMode true is s (+1 more) |
| C28 | `ClassesPane.tsx` | UI: chip shown for every class | KILLED | `labMode.o4.test.tsx` — the chip shows only on a class with the mode on |

### 8.3 Real Chromium (production-mode bundle of the real components)

`TeacherPlatform` («الطلاب والصفوف»), and a student's `StudentExamPage` swapped with `StudentShell` as `StudentPortal` does; Playwright's
Chromium, one context per viewport (one shared school computer), offline = the context offline. At **360×740, 820×1180 and 1280×800**:

| Scenario | Head | Baseline `c2f3b76d` |
|---|---|---|
| teacher: the menu's checkbox inside the viewport, the confirmation explains it, nothing sent before «تفعيل», `setLabMode true` sent once, the chip on that class only, no sideways scroll | PASS ×3 | FAIL ×3 (no checkbox) |
| student, lab on: offline answer in the tab only (no id in it); closing the tab asks on the exam page **and** after leaving it; the sign-out asks with the lab line, fits the screen; «البقاء» keeps it; back online the exam page restores and sends it; then nothing is left; sign-out | PASS ×3 | FAIL ×3 (the copy on the device) |
| student, lab on: «الخروج وحذفها» removes it; the tab then closes without a question | PASS ×3 | PASS ×3 (no copy in the tab to begin with) |
| student, lab off (**unchanged**): the copy on the device; the B3 question without the lab line; the tab closes without asking; a new tab restores and sends it | PASS ×3 | PASS ×3 |

## 9. Files

| File | Change |
|---|---|
| `api/src/lib/class-lab-mode.js` | new — the setting's pure helpers |
| `api/src/functions/manage-classrooms.js` | `setLabMode` action; the list's `labMode` |
| `api/src/lib/access/route-capabilities.js` | `setlabmode: classes.class.manage` |
| `api/src/functions/student-assignment.js` | `labMode: true` from the assignment's own class, only when on |
| `src/student/exam/answerJournal.ts` | the tab copy, its fallback, both places read and cleaned, the tab's question before closing |
| `src/student/exam/sharedDevice.ts` | the sign-out's lab line |
| `src/StudentExamPage.tsx` | `perTab` from `assignment.labMode === true` |
| `src/students/ClassesPane.tsx`, `src/students/types.ts`, `src/TeacherPlatform.tsx` | the toggle, its confirmation, the chip |
| `api/tests/class-lab-mode-o4.test.js`, `src/student/exam/labMode.o4.test.ts`, `src/StudentExamPage.labMode.o4.test.tsx`, `src/shell/StudentShell.signOut.o4.test.tsx`, `src/students/labMode.o4.test.tsx` | new tests |
| B3, B4, B5 records | a note where they pointed at this phase |

## 10. Known limits

- **Not encryption** (B3 §2, O5): a tab copy is readable with the developer tools while the tab is open, as a device copy is.
- **The browser's own question** before closing a tab is generic; its text cannot say «answers».
- **A crash or a forced close** of the browser can lose a lab copy that a device copy would have kept: that is the trade the owner chose for
  lab mode; the server autosave remains the primary copy and the tab asks before an ordinary close.
- **The setting reaches a student when the assignment is opened.** A teacher's change during an open exam applies from the next open.
- **Book data** (O4-Q2) stays as B4–B7.
