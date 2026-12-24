# B3 — protecting unsent exam answers on a shared device

A school computer lab, a family tablet or a library computer is used by several students one after another. D1
(`docs/enterprise-data-protection-d1.md`) keeps a **device copy** of the answers the server has not received yet, so a lost
connection or a closed tab never loses an answer, and B2 (`docs/enterprise-exam-save-auto-retry-b2.md`) keeps a **strict-exit
marker**, so an attempt left with «إنهاء المحاولة والمغادرة» is never continued. This phase, approved by the owner, reviews both
for a shared device: each copy is bound to its student, its assignment and its attempt; another student never sees it; it is
removed when it can no longer be sent; nothing in the device storage names a student or an assignment; and no answer is lost.
It also closes three items of the B2 review (L9, L10, L11).

Nothing else changes: no API route, no grading rule, no official timing, no server-stored data, no service worker and no budget.
The client remains presentation only — the server still decides every save, every exit and every grade (AGENTS.md §10).

## 1. Inventory of what a student leaves on the device

Found by searching every `localStorage`, `sessionStorage`, `indexedDB`, `caches` and cookie use under `src/` and `public/`
(baseline `dface631`). "Per tab" = `sessionStorage` (gone when the tab closes); "device" = `localStorage` (stays).

### 1.1 Exam data (changed by B3)

| Data | Where (before B3) | Content | Before B3 | B3 |
|---|---|---|---|---|
| Answer copy (D1) | device, `examBankAnswerJournal:v1:<studentId>:<assignmentId>` | the unsent answers, the attempt identity, the draft they were composed from | ids in clear in the name **and** the record; removed 3 days after the **last edit**; «تسجيل الخروج» removed **every** student's copies | opaque name and owner (§2); kept until the attempt's last known end + 3 days (§3); sign-out removes the student's own copies, after asking (§4) |
| Strict-exit marker, durable (B2) | device, `examBankStrictExit:v1:<studentId>:<assignmentId>` | the attempt identity of an exit not yet answered | ids in clear; **never removed** except when answered; survives sign-out (B2 review **L11**) | opaque name and owner; removed 3 days after the attempt's last known end (§5) |
| Strict-exit marker, per tab (7A / B2) | per tab, `examBankStrictExit:<assignmentId>` | the attempt identity (+ the student id, B2) | the student id in clear in the value | the opaque owner instead of the id; the name keeps the assignment id (per tab, gone with the tab, names no student) |
| Timer announcements (21E.3) | per tab, `examBankTimerNotice:<assignmentId>:<attempt>:<startedAt>` | the thresholds already announced | — | unchanged: per tab, no student, no answer |

### 1.2 Other student data on the device (reported, not changed by B3)

**B4** (`docs/enterprise-student-device-data-b4.md`, owner decision O7) bound the project diagram draft, the «✓ حُلَّ» marks, the reader
position and the visited marks to their student (an opaque owner in each name, never the id) and clears them at the student's own sign-out; the course-book tool
drafts stay per device (CE5). The table below is the state B3 found.

| Data | Where | Note |
|---|---|---|
| Session token, role, display name | per tab: `examBankBuilderToken`, `examBankSessionRole`, `examBankSessionDisplayName` | removed by the sign-out; never in `localStorage`; never written by B3 |
| Course-book tool drafts (C#, SQL, XML, web, regex, runtime, diagram, network lab, network build, trace tables) | device: `eb.csharpEditor.draft.v1:<courseId>`, `eb.sqlEditor.draft.v1`, …, `labTraceTables` | **per device, not per student** — an owner decision of CE5 §6-2 (book practice only, never in an exam). Owner decision **O7** below |
| Project diagram draft | device: `eb.diagramEditor.draft.v1` (also used by `StudentProjectPanel.tsx` for a **project** diagram) | **finding:** the next student on the device opens the previous student's project diagram draft. Not exam data; reported for **O7** |
| Practice "solved" marks | device: `eb.learning.solved.v1.<courseId>.<questionId>` (`SolvePanel.tsx`) | per device: the next student sees the marks of the previous one. **O7** |
| Reader position | device: `examBankReaderPosition:v1:<userId>` | per student, but the user id is in the name and the sign-out does not remove it. **O7** |
| Reader "visited" marks | device: `eb.learning.visited.v1:student:<userId>:<courseId>` | per student (by design, 21E L2-B); user id in the name. **O7** |
| Live-challenge room code | per tab: `eb-lc-*` | gone with the tab |
| Preferences (theme, motion, view, studio) | device | no personal data |
| Teacher data | per tab tokens; device: `ExamBank791381-Recovery-V2:<id>` (removed at logout), `eb-sb-backup`, `reports.filters`, appearance | teacher devices; out of scope |
| Service worker / HTTP caches | `public/sw.js` caches `offline.html` and the downloaded lab pack only, never `/api/`; the API answers `Cache-Control: private, no-store` | no student data |
| `indexedDB`, cookies | not used by the app | — |

## 2. Binding: whose copy, for which assignment and attempt

`src/student/exam/deviceBinding.ts`:

- **Name** of a copy: `copyBinding(studentId, assignmentId)` = the first 32 hex digits of SHA-256 of
  `"tadris-device-copy|v2|" + len(studentId) + ":" + studentId + "|" + assignmentId`. **Owner**: `copyOwner(studentId)` =
  32 hex digits of SHA-256 of `"tadris-device-owner|v2|" + studentId`. The student id is the token's `sub`, the server-issued
  random `userId` (`crypto.randomUUID()`, `manage-students.js`), **never** the national identity number; it was already the D1
  key.
- The answer copy is stored as `examBankAnswerJournal:v2:<binding>` →
  `{v:2, binding, owner, attempt, generation, base, answers, at, until?}`; the durable marker as
  `examBankStrictExit:v2:<binding>` → `{attemptNumber, startedAt, attemptEpoch, owner, binding, at, until?}`. **Neither the name
  nor the record holds a student id or an assignment id.**
- A copy is read only when its name, its `binding` and its `owner` all match the signed-in student and the assignment; the
  **attempt** binding is unchanged from D1/B2: a copy is restored only into the same live attempt (attempt number + start time +
  epoch, or the legacy generation), and a marker is honoured only for the same attempt identity (L10, §6).
- SHA-256 is computed synchronously (FIPS 180-4, checked against the standard vectors and Node's `crypto` in the tests) because
  the copy is written on every edit and in `pagehide`, where an asynchronous `crypto.subtle` digest cannot be awaited.

**What this is and is not.** It is a *binding and a privacy measure*: a person looking at the device storage does not learn whose
copy it is or for which assignment, and the app never shows one student another student's copy. It is **not encryption**: the
answers themselves are readable in the browser's storage by someone with the device and the developer tools, and someone who
already knows a student's internal id and an assignment id can compute the name. Encrypting with a key only the server holds
needs an API change (owner decision **O5**). No password and no token is ever stored by these copies.

**Content readability (a known, accepted limitation — Review Fix 1).** The answers in a copy are **not encrypted**, and inside the
record they are keyed by the exam's question ids (`answers: {<examQuestionId>: …}`). A classmate who uses the same device after a
student, opens the browser's developer tools and recognises the question ids (for example because they sit the same exam) can read
that student's unsent answers for as long as the copy is kept (§3: until it is sent, the student signs out, or its attempt's end
+ 3 days / the 30-day backstop — or, with a strict exit still pending and no known end, as long as that exit's marker stays on this
device: the R11 exemption of §3). The app never shows them, and a sign-out by their owner removes them (§4). This is accepted under
the owner's decisions O1–O4 of 2026-12-23: the copies that only `sessionStorage` would hold (gone with the tab) and the shorter
grace belong to the school lab mode, a later phase (O4), and encryption with a server-held key is O5.
**Resolved by O4** (`docs/enterprise-school-lab-mode-o4.md`): in a class whose teacher turned «وضع مختبر المدرسة» on, the copy is kept
in the tab's `sessionStorage` (gone with the tab, which asks before closing while it holds unsent answers); without it, nothing here
changes.

**Earlier copies.** A D1 copy (`v1`, ids in its name) is still read for its own student only, then moved to the opaque name on
its first read or write, and keeps its old 3-day lifetime (the housekeeping removes it after that); a B2 marker (`v1`) is honoured for its own student, and the
housekeeping moves it to the opaque name. Nothing is lost when the update arrives.

**Review Fix 1 (F1).** The first head moved a v1 copy inside the same `try` that returned it: on a full storage the move threw,
the read answered "no copy", and the page's adoption of the server draft then removed the v1 copy — the answers were lost
unseen. Now the move is tried on its own and the record read is **always returned**; the v1 copy is removed **only** once the
moved copy reads back exactly as written (`storeCopy`, also used by every later write), or once its answers were sent
(`clearJournal(…, answersSent = true)`: a confirmed save with nothing left unsent, a submit, an ended attempt). The page's
adoption of the server draft passes `answersSent = false`: the v1 copy stays until the restored answers are stored again or sent.
A v1 copy that cannot be read, names another student or is past its 3 days is still removed (there is nothing to send).

### 2.1 The update window: a tab still running the earlier client (R3, accepted)

While the update rolls out, one student could have the **same assignment** open in **two tabs on the same device**, one still
running the client before B3 and one running B3. If the old tab then writes a v1 copy newer than the v2 copy the new tab wrote,
`readJournal` prefers the v2 copy (the older answers), and the next v2 write removes the newer v1 copy. This needs the same
student, the same assignment, two tabs on two client versions, and an unsent edit in the old one; it ends when the old tab is
reloaded. It is accepted and documented rather than handled: preferring the newer copy by `at` would trust two device clocks
writing in two formats, and the server's own revision check (QA-8, `DRAFT_STALE`) still refuses any write composed from an older
draft revision, so no older answer can silently replace a newer one **on the server**.

## 3. Retention: by the attempt's end, never by the edit's age alone

D1 removed a copy 3 days after its last edit. On a weekly assignment that is a real loss: a student who typed offline on Sunday
and came back on Thursday, before the due date, found nothing. B3 keeps a copy while it **may still be sent**:

- The page records the attempt's **last known end** with every copy (`until`): the timed attempt's end
  (`effectiveAttemptEndsAt`), else the assignment's closing time (`lateWindow.until`, else `effectiveDueAt`), both as the time
  left on the page's server-anchored clock (B2's `retryRemainingMs`) translated to the device clock by the storage module. The
  page itself still reads the device clock only for its pre-existing `serverNow` fallback (source guard).
- `mayStillBeNeeded(at, until, now)`: with a known end, kept until `max(at, until) + 3 days` (`END_GRACE_MS`, D1's 3 days, now
  counted from the end — a teacher's extension or a late window within those days still finds the copy); **with no known end
  (untimed, no due date) it is kept 30 days after its last edit** (`NO_END_BACKSTOP_MS`, owner decision O3 of 2026-12-23; each
  edit restarts the 30 days), unless it is sent first, the server reports the attempt over and the page adopts the server's
  state, or its student signs out. **The backstop never applies to a copy whose end is known**: such a copy always lives to its
  end + 3 days, however long after its last edit that is.
- The strict-exit marker passes no backstop: a marker with no known end is kept until its exit is answered (§5, L11).
- **A copy whose attempt still has a pending strict exit on the device is exempt from the 30-day backstop** (Review Fix 1, R11):
  when the durable marker of the **same** binding, owner and attempt identity (number, start time, epoch) is still within its own
  retention, the copy is kept as long as that marker. The resumed exit saves the newest copy before it ends the attempt (B2), so
  removing the copy first would have the exit graded without the student's last answers. A known end still applies to both, and
  the student's own sign-out still removes the copy (O1, after asking).
- **Housekeeping** (`pruneDeviceCopies`) runs when an exam page opens, when a student's pages open (StudentShell, i.e. after a
  sign-in or a reload) and at every sign-out. It removes, for any student, every copy past its end + 3 days, every copy with no
  known end 30 days after its last edit, and every copy that cannot be read or whose name does not match its content.

The housekeeping is presentation only: the server never relies on it, and a copy kept longer is never restored into an attempt
the server does not report live and writable. The D1 removals are unchanged: a copy leaves as soon as nothing is unsent, and when
the open page adopts the server's state (a submit, a timed-out or strict finalize, another attempt) — nothing can send it then. The
end + 3 days rule is for copies left behind by a closed tab, a lost connection or a restarted device.

## 4. «تسجيل الخروج» on a shared device

`src/shell/StudentShell.tsx`, `src/student/exam/sharedDevice.ts`:

1. When the signing-out student has copies that may still be sent, the sign-out **asks first** («تسجيل الخروج»: «على هذا الجهاز
   إجابات لك لم تصل إلى الخادم بعد. افتح الواجب واتصل بالإنترنت ليُرسلها. إذا خرجت الآن فستُحذف من هذا الجهاز.», buttons
   «الخروج وحذفها» / «البقاء»). «البقاء» keeps everything and the student stays signed in, so they can reconnect and send the
   answers. With nothing unsent there is no question (the ordinary sign-out is unchanged).
2. On «الخروج وحذفها» (or with nothing unsent): the student's **own** copies are removed, together with every copy no longer
   needed; **another student's copy that may still be sent stays for that student** (D1 removed everyone's: a student signing out
   of a lab computer deleted the unsent answers of the previous student). The next person never sees it (§2).
3. The strict-exit markers are **not** removed at sign-out (B2: an exited strict attempt is never continued after signing in
   again); they hold no answer and no id, and leave with the housekeeping (§5).
4. A 401 (session expired) still keeps every copy (D1), so the student signs in again and the copy is sent.

## 5. The strict-exit marker (B2 review L9, L10, L11)

### L11 — pruned, opaque

The durable marker is now stored under the opaque name with the opaque owner (§2) and records the attempt's last known end; the
housekeeping removes it 3 days after that end (the server ended that attempt by its deadline long before). A marker with **no**
known end (untimed, no due date) is kept until its exit is answered or the server reports the attempt over, because it is what
keeps an exited strict attempt from being continued — the safe side. The 30-day backstop of the answer copies (O3) is not applied
to markers for that reason: a marker holds no answer and no id, and removing it could let an exited strict attempt with no due
date be continued if its exit never reached the server. It still survives the sign-out (§4.3).

### L10 — the marker's attempt identity and another attempt's marker

The page's rule is unchanged (a pending marker is honoured only for the **same** attempt identity: attempt number, start time
and epoch; a marker of another attempt is removed). Before B3 no test pinned it (B2 mutants Y13 and Y19 survived). B3 adds
behavioural tests: a marker for another attempt number, another start time and another epoch never ends the new attempt, keeps
its answers editable and is removed; another student's marker is never used (§8, mutants P6 and P7).

### L9 — the marker cannot be stored

When the storage is full, blocked or failing, the durable marker cannot be written, and a tab closed during the exit's save left
the attempt editable on the next open. Options considered:

| Option | Effect | Decision |
|---|---|---|
| A keepalive exit sent at `pagehide` while the exit's save is still pending | the exit could arrive **before** the save of the newest answer (two keepalive requests have no guaranteed order on the wire or at the server), and the server grades its own draft — an **older** answer would be graded | **rejected** (grading safety, AGENTS.md §10) |
| Make room and verify | `rememberStrictExit` writes, **reads back** and reports whether the durable marker is really stored; on a write error it runs the housekeeping (removes only copies and markers past their end) and tries once more | **implemented** |
| Ask before the tab closes while the flow runs with no stored marker | a `beforeunload` question for as long as the exit flow runs (save, then exit) when the marker is not stored; removed when the flow ends | **implemented** |
| The exit request always `keepalive` | once the exit itself is sent, it reaches the server even if the tab closes before the answer | **implemented** (it was already the case for the `pagehide` beacon) |
| An exit that carries the answers atomically (the server saves them then grades, in one request) | closes the last gap: a tab closed by force during the save | needs an **API change** — owner decision **O6** |

A marker that cannot be **read** (or is corrupt) still lets the page open the attempt (fail-open as before): the server remains
the authority and refuses a stale write with 409; this never grades an older draft.

## 6. Owner decisions

The owner answered O1–O4 and O7 on **2026-12-23**, choosing the recommended option each time; O5 and O6 stay as documented below.

| # | Owner decision (2026-12-23) | In B3 |
|---|---|---|
| O1 | the student's own copies + every copy no longer needed, asking first | implemented (§4) |
| O2 + O3 | 3 days after the attempt's end, **plus a 30-day backstop**: a copy with no known end is removed 30 days after its last edit | implemented (§3); the backstop never shortens a copy whose end is known; markers excluded (§5); **a copy whose attempt has a pending strict exit (live marker) is exempt (Review Fix 1, R11)**: without it, 30 days on, the marker remained and the resumed exit was graded without the newest answers |
| O4 | a school lab mode with a **per-class teacher toggle** | **a later, separate phase approved by the owner** — not in B3; **resolved by O4** (`docs/enterprise-school-lab-mode-o4.md`, the exam answer copies; book data unchanged, O4-Q2) |
| O7 | bind the other per-device student data (project diagram draft, solved marks, reader position) to the student | **a small later phase approved by the owner** — not in B3; done in **B4** (`docs/enterprise-student-device-data-b4.md`) |
| O5, O6 | not decided | documented below, unchanged |

The options as they were put to the owner:

| # | Decision | Options | Implemented / recommended |
|---|---|---|---|
| O1 | What «تسجيل الخروج» removes | (a) the student's own copies + every copy no longer needed, asking first when own unsent answers exist; (b) every student's copies (D1); (c) nothing | **owner: (a)** (2026-12-23): (b) deletes another student's unsent answers; (c) leaves a student's answers on a lab computer after they chose to leave |
| O2 | Grace after the attempt's end | (a) 3 days (D1's length); (b) 1 day; (c) at once | **owner: (a)** (2026-12-23): an extension or a late window granted the next school day still finds the copy. (c) suits a lab mode (O4) |
| O3 | A copy with no known end (untimed, no due date) | (a) never removed by age; (b) a 30-day backstop; (c) 3 days after the last edit (D1) | **owner: (b)** (2026-12-23) — the copy is removed only after 30 days without an edit; (c) is the loss this phase fixes |
| O4 | A "school lab" mode | (a) a per-class teacher toggle; (b) per school, by the owner; (c) a device-wide switch on the sign-in page. In lab mode: copies only in `sessionStorage` (gone with the tab), a short grace (O2 c), the sign-out always removes | **owner: (a), in a later separate phase** (2026-12-23); not built in B3 (it needs a server-side class setting) |
| O5 | Encrypt the copies with a key only the server holds | (a) not now (binding + opaque names); (b) a per-session key from the API, the copy unreadable after sign-out | **(a)**; (b) needs an API change and loses the copy when the key cannot be fetched offline — recommended only together with O4 |
| O6 | L9's last gap (a tab closed by force during the exit's save with storage refusing the marker) | (a) the question before closing + keepalive exit (now); (b) an exit request carrying the answers, saved then graded atomically by the server | **(a)**; recommended **(b)** as a small API phase (the server stays the authority, no older draft can be graded) |
| O7 | Other student data on the device (§1.2): book tool drafts, the project diagram draft, solved marks, reader position | (a) unchanged (CE5 §6-2: per device, book practice only); (b) bind each to the student (opaque owner, as here) and clear the student's at sign-out | **owner: (b), in a small later phase** (2026-12-23); unchanged in B3 (out of the exam scope) |

## 7. Files

| File | Change |
|---|---|
| `src/student/exam/deviceBinding.ts` | new: synchronous SHA-256, opaque name and owner, `END_GRACE_MS`, `NO_END_BACKSTOP_MS`, `mayStillBeNeeded`, the marker's name prefix (`STRICT_EXIT_DURABLE_PREFIX`, RF1) |
| `src/student/exam/answerJournal.ts` | v2 record (opaque, `until`), v1 read-through and move (RF1: `storeCopy`, read back before the v1 copy goes; `clearJournal(…, answersSent)`), the pending-exit exemption (RF1, R11), `pruneJournals`, `unsentJournalCount`, `clearJournalsAtSignOut` (replaces `clearAllJournals`) |
| `src/student/exam/strictExitMarker.ts` | v2 opaque marker with its end; `rememberStrictExit` returns whether it is stored (write, read back, housekeeping retry); `pruneStrictExitMarkers`, `pruneDeviceCopies` |
| `src/student/exam/sharedDevice.ts` | new: the shell's sign-out and sign-in housekeeping |
| `src/shell/StudentShell.tsx`, `src/StudentPortal.tsx` | the sign-out question and scope; the housekeeping when a student's pages open; the portal passes the session token |
| `src/StudentExamPage.tsx` | records the attempt's end with each copy and marker; the housekeeping at mount; L9 (stored-marker answer, `beforeunload` question, keepalive exit); RF1: the adoption of the server draft keeps a v1 copy (`clearJournal(…, false)`) |
| tests | `src/StudentExamPage.sharedDevice.b3.test.tsx`, `src/shell/StudentShell.signOut.b3.test.tsx`, `src/student/exam/deviceCopies.b3.test.ts` (new); D1/B2/S1 tests updated for the opaque names and the new sign-out scope (§8.4) |
| docs | this record; notes in `docs/enterprise-data-protection-d1.md`, `docs/enterprise-ux-student-s1.md` and `docs/enterprise-exam-save-auto-retry-b2.md` (RF1) |

## 8. Evidence

All data synthetic. Baseline `dface631ef47532da515e961fa5e79374849c4cb` (origin/main with B2 #982 and B #973).

### 8.1 Fail-first (the new page and shell tests run against the baseline, in a detached worktree)

`src/StudentExamPage.sharedDevice.b3.test.tsx` (16) and `src/shell/StudentShell.signOut.b3.test.tsx` (4) use only functions that
existed before B3, so they run unchanged on the baseline: **12 fail, 8 pass** (the 8 are pins of behaviour already right). On the
head: 20/20. The failing assertions on the baseline:

| Test | Baseline failure |
|---|---|
| no id in the copy's name or content | the D1 key holds `student-a` and `asg1` |
| untimed, due in 7 days, reopened 4 days later | `expected '' to be 'قبل العطلة'` (D1 removed it after 3 days) |
| untimed, no due date, 10 days later | `expected '' to be 'واجب مفتوح'` |
| no id after a confirmed strict exit | the per-tab marker holds the student id; the durable one its name |
| a marker past its end + 3 days is pruned (L11) | `expected { attemptNumber: 1, … } to be null` (never pruned) |
| a timed exit left unanswered (sign-out during its save) — marker leaves 3 days after the end | same |
| a timed exit by `pagehide`, unanswered — marker leaves 3 days after the end | same |
| storage refuses the marker (L9): question before close + keepalive exit | `expected false to be true` (exit not keepalive, no hold) |
| storage keeps the marker: exit still keepalive | `expected false to be true` |
| shell: B signs out, A's live copy stays | `expected null to be 'إجابة أ ما زالت تنتظر'` (D1 removed every student's copies) |
| shell: the sign-out asks first; «البقاء» | the question is not found (D1 signed out silently) |
| shell: a sign-in removes the copies no longer needed | `expected [ …(2) ] to have a length of 1` |

Pins (pass on both): A's copy never shown to B; a timed attempt ended > 3 days ago is pruned; the L10 marker tests ×4 (another
attempt number, start time, epoch; another student's marker); a marker with no known end kept 30 days; the sign-out keeps the
markers.

**L10 on the baseline:** B2's surviving mutants planted on the baseline page and run against the L10 tests only (unmutated: 4/4
pass): **Y13 KILLED**, **Y19 KILLED** (by "another attempt number: the live attempt stays editable, no exit is sent, the marker is
removed"). The same mutants on the head (P6, P7 below): KILLED.

The backstop follow-up (O3, 2026-12-23) added one page test ("no due date, 30 days after the last edit: removed"); it is not a
fail-first test — the baseline already removed every copy 3 days after its last edit — it pins the new ceiling. The page file now
has 17 tests.

### 8.2 Unit tests

`src/student/exam/deviceCopies.b3.test.ts` (25; 5 of them for the 30-day backstop: 29 d 23 h kept / 30 d removed, a known end
beyond 30 days kept, a known end within its grace written 32 days ago kept, each edit restarts the 30 days, a marker has no
backstop): SHA-256 against FIPS vectors and Node `crypto` (1–2 blocks, 1000 bytes, Arabic);
distinct names; `mayStillBeNeeded` boundaries; the v1 copy (read for its student only, moved, 3-day lifetime, sign-out); retention
and the sign-out scope; moved or forged records; the marker's stored answer (stored / no student / blocked / accepted but not kept
/ full then freed); B2 markers (honoured for their student, moved); prune boundaries; the shell helpers.

### 8.3 Mutation campaign (head; each file restored and SHA-256 verified after every run; `git status` unchanged afterwards)

45 mutants, 38 killed on the first run, 7 survivors; each survivor was a missing test, added, and the 7 re-run: **45/45 KILLED, 0
TIMEOUT**. Harness: `run.cjs` (exact-text mutants, `--bail=1`, a timeout is never a kill).

| Id | File | Planted defect | Outcome | Killed by |
|---|---|---|---|---|
| B1 | deviceBinding | the name ignores the assignment | KILLED | shell: B signs out, A's copy stays |
| B2 | deviceBinding | one owner for every student | KILLED | shell: B signs out, A's copy stays |
| B3 | deviceBinding | SHA-256 schedule rotation 7→8 | KILLED | SHA-256 vectors |
| B4 | deviceBinding | SHA-256 length field omitted | KILLED | SHA-256 vectors |
| B5 | deviceBinding | no known end → expires 3 days after the write | KILLED | `mayStillBeNeeded` |
| B6 | deviceBinding | retention from the write (D1) | KILLED | `mayStillBeNeeded` |
| B7 | deviceBinding | no grace after the end | KILLED | `mayStillBeNeeded` |
| J1 | answerJournal | read accepts another name | KILLED | D1: a foreign-shaped record is never returned |
| J2 | answerJournal | read accepts another owner | KILLED | same |
| J3 | answerJournal | read ignores retention | KILLED | D1: an expired copy is not returned |
| J4 | answerJournal | v1 read ignores the student id | SURVIVED → **KILLED** | a v1 record naming another student is never read |
| J5 | answerJournal | v1 copy not moved | KILLED | v1: lives under the opaque name only |
| J6 | answerJournal | raw student id stored as owner | KILLED | `unsentJournalCount` |
| J7 | answerJournal | the end is not recorded | KILLED | `unsentJournalCount` |
| J8 | answerJournal | prune removes nothing | KILLED | v1: 3-day lifetime |
| J9 | answerJournal | sign-out removes every student's copies (D1) | KILLED | v1 sign-out scope |
| J10 | answerJournal | sign-out keeps the student's own | KILLED | same |
| J11 | answerJournal | unsent count ignores the owner | KILLED | same |
| J12 | answerJournal | unsent count always 0 | KILLED | same |
| J13 | answerJournal | scan accepts a record under a name not its own | SURVIVED → **KILLED** | a copy under a name not its own is never counted |
| M1 | strictExitMarker | always answers "stored" | SURVIVED → **KILLED** | accepted but not kept → not stored |
| M2 | strictExitMarker | no retry after the housekeeping | KILLED | full storage freed, then stored |
| M3 | strictExitMarker | accepts another owner's marker | SURVIVED → **KILLED** | a marker naming another owner is never used |
| M4 | strictExitMarker | accepts B2's marker of another student | SURVIVED → **KILLED** | same |
| M5 | strictExitMarker | per-tab owner not compared | KILLED | B2: another student's pending exit ignored |
| M6 | strictExitMarker | clear removes another student's per-tab copy | KILLED | B2's per-tab copy |
| M7 | strictExitMarker | markers never pruned (B2) | KILLED | prune boundaries |
| M8 | strictExitMarker | no-end markers pruned after 3 days | KILLED | prune boundaries |
| M9 | strictExitMarker | B2 markers dropped, not moved | KILLED | B2 marker moved |
| M10 | strictExitMarker | the marker records no end | KILLED | prune boundaries |
| M11 | strictExitMarker | housekeeping skips the markers | KILLED | page: marker pruned at open |
| M12 | strictExitMarker | per-tab copy keeps the student id | KILLED | page: no id after the exit |
| S1 | StudentShell | the sign-out never asks | KILLED | S1 portal sign-out test |
| S2 | StudentShell | «البقاء» still signs out | KILLED | shell: «البقاء» |
| S3 | StudentShell | no housekeeping at sign-in | KILLED | shell: sign-in housekeeping |
| S4 | sharedDevice | the sign-out skips the housekeeping | SURVIVED → **KILLED** | the sign-out removes ended markers |
| P1 | StudentExamPage | no housekeeping at page open | KILLED | page: marker pruned at open |
| P2 | StudentExamPage | exit not keepalive | KILLED | L9 refused |
| P3 | StudentExamPage | never held without a stored marker | KILLED | L9 refused |
| P4 | StudentExamPage | always held | KILLED | L9 kept |
| P5 | StudentExamPage | the copy records no end | KILLED | timed copy pruned after end + 3 days |
| P6 | StudentExamPage | Y13 (identity not compared) | KILLED | L10 another attempt number |
| P7 | StudentExamPage | Y19 (another attempt's marker kept) | KILLED | L10 another attempt number |
| P8 | StudentExamPage | the `pagehide` exit's marker records no end | SURVIVED → **KILLED** | timed `pagehide` exit, marker pruned |
| P9 | StudentExamPage | the hold is never released | KILLED | L9 refused |

**Backstop follow-up (O3, 2026-12-23)** — 8 mutants on the backstop, same harness: **8/8 KILLED, 0 TIMEOUT**.

| Id | Planted defect | Outcome | Killed by |
|---|---|---|---|
| K1 | no backstop (no known end kept forever) | KILLED | page: no due date, 30 days after the last edit, removed |
| K2 | the backstop also cuts copies whose end is known | KILLED | `mayStillBeNeeded` boundaries (known end beyond 30 days kept) |
| K3 | kept at exactly 30 days (`<=`) | KILLED | `mayStillBeNeeded` boundaries |
| K4 | backstop 31 days | KILLED | `mayStillBeNeeded` boundaries |
| K5 | backstop 29 days | KILLED | `mayStillBeNeeded` boundaries |
| K6 | backstop counted from the end slot, not the last edit | KILLED | `mayStillBeNeeded` boundaries |
| K7 | the marker gets the backstop too | KILLED | a marker with no known end kept 31 days |
| K8 | known end: no grace | KILLED | `mayStillBeNeeded` boundaries |

### 8.4 Tests whose expectation changed (deliberately, with the behaviour)

- `src/student/exam/answerJournal.d1.test.ts`: the key is the opaque v2 name; expiry by the attempt's end + 3 days; the sign-out
  test now checks the new scope (the student's own removed, another student's live copy kept) — D1's "every student" was the
  behaviour this phase changes (O1).
- `src/StudentExamPage.answerJournal.d1.test.tsx`: the logout test answers the new question and checks the new scope.
- `src/student/exam/strictExitMarker.b2.test.ts`, `src/StudentExamPage.saveRetry.b2.test.tsx`: the marker's opaque name and owner
  instead of the student id.
- `src/shell/StudentShell.ux-s1.test.tsx`: the mock follows the shell's new module (`sharedDevice`).

### 8.5 Real Chromium (the built StudentShell + StudentExamPage; one browser context = one shared device)

`matrix-b3.cjs` with a simulated submission API per student and the page clock faked; phone, tablet and desktop; text and table
answers; untimed and timed: **16/16** (14 run, 2 timed-only cases skipped in untimed mode):

| Scenario | What is checked |
|---|---|
| shared device, A then B | A types offline and closes the tab; B opens the same assignment: B's field empty, A's answer never rendered, never sent with B's session, no id in storage; A comes back: restored and saved to A's attempt |
| sign-out / sign-in | A with an unsent answer: the question appears; «البقاء» keeps all; «الخروج وحذفها» removes A's copy; B signs in on the same tab and sees nothing; B with nothing unsent signs out without a question |
| storage full / disabled | every write refused: no copy, no error, the answer saved when the server is back |
| strict exit, marker refused (L9) | save confirmed, exit in flight: closing the tab asks (`beforeunload`); the student stays; the newest answer graded; exit keepalive; no question afterwards |
| strict exit, marker stored | same moment: no question, the tab closes, the exit at the server is applied, the reopen shows no question fields |
| reload / reopen later | reload restores; untimed due in 7 days reopened 4 days later restores and sends; timed: B's opening 3 days + 1 min after A's end removes A's copy |
| time running out | offline, back 10 s before the end: the newest answer saved before the end and graded by the timer's finalize; nothing left on the device |
| time ran out, tab closed offline | A's copy kept 1 day after the end (B sees nothing), removed 3 days + 1 min after it |

The harness cannot prove the browser's delivery of a `keepalive` request after the page is gone (Playwright answers intercepted
requests itself); the flag on the request is checked.

## 9. Review Fix 1 (independent review of `fc9eba4c`: NOT READY)

| Finding | Fix | Test |
|---|---|---|
| **F1** (defect): a D1 (v1) copy on a full storage was read as "no copy", then deleted unseen when the page adopted the server draft | §2 "Review Fix 1 (F1)": the move in its own `try`, the record always returned, the v1 copy removed only after the read-back or once sent; the adoption keeps it | page RVP1 (the reviewer's probe) and "full storage and the save fails"; unit: full storage, dropped write, new edit on a full storage, `clearJournal(…, false)` |
| **R11**: 30 days on, the copy left while the marker stayed; the resumed exit was graded without the newest answers | §3: a copy with a live marker of the same binding, owner and attempt is exempt from the backstop | page "R11 … reopened 31 days later"; unit: kept, cleared marker, another attempt / owner / assignment, marker past its retention, known end, sign-out |
| **RM4** survivor: the retry on a full storage could free live copies | (code was right) | unit "RM4": only the expired copy is freed; another student's copies (known end, no end) and marker stay |
| **RP6** survivor: an earlier recorded end went unnoticed | (code was right) | page: due in 7 days, opened 1 h before due + 3 days (restored) and 1 h after (removed) |
| **RJ7** survivor: the moved copy's 3-day lifetime | (kept at 3 days) | unit "RJ7": kept 2 d 23 h 59 min after its last edit, removed after 3 days |
| **RM2** survivor: the marker read-back's identity check | (the check compares the attempt identity) | unit "RM2": a dropped write with an older marker of another attempt under the same name → not stored |
| **RM6** survivor: B2's marker moved without its student check | (the check compares the student) | unit "RM6": B2's marker naming another student than its name is removed, never moved |
| **RP3** survivor: the resumed exit's durability answer | (the resume refreshes `markerDurable`) | page "RP3": the resumed exit cannot store its marker → the tab asks before closing until the exit is answered |
| **R3**, content readability | documented: §2.1, §2 | — |
| B2 record, D1 test comment | the "superseded in part by B3" note; the comment names `deviceCopies.b3.test.ts` | — |

**Fail-first** (the new tests copied into a detached worktree of `fc9eba4c`, nothing else changed): **7 fail**, 54 pass. Failing:
RVP1 (`expected { shown: '', sentOrKept: false } to deeply equal { shown: 'قبل التحديث', … }`), "full storage and the save fails"
(`expected false to be true`), R11 page (`expected [] to include 'الأحدث'`), unit full storage (`expected undefined to deeply
equal { q1: … }`), unit dropped write and unit `clearJournal(…, false)` (`expected null not to be null`), unit R11 kept
(`expected +0 to be 1`). The tests for RM4, RP6, RJ7, RM2, RM6 and RP3 pass there: they pin behaviour that was already right and
are mutation killers, not fail-first. On the head all pass.

**Mutation campaign** (`run.cjs`, the same rules as §8.3: one exact replacement, SHA-256 restore after every run, `--bail=1`, a
timeout never a kill; the focused suite unmutated first: 20 files, 318 tests passed; `git status` of the source unchanged
afterwards): **23 / 23 KILLED**.

| Id | Planted | Verdict | Killed by |
|---|---|---|---|
| F1a | the reviewed defect: the move shares the returning `try` | KILLED | RVP1 |
| F1b | read-back skipped | KILLED | unit: dropped write |
| F1c | v1 removed before the new copy is written | KILLED | unit: full storage |
| F1d | the record returned only when moved | KILLED | unit: full storage |
| F1e | `clearJournal` ignores `answersSent` | KILLED | unit: `clearJournal(…, false)` |
| F1f | the page's adoption clears as if sent | KILLED | page: full storage and the save fails |
| F1g | `answersSent` defaults to false | KILLED | page: full storage and the save fails |
| R1 | no exemption for a pending exit | KILLED | page: R11 |
| R2 / R3 / R4 | exemption: attempt number / start / epoch not compared | KILLED ×3 | unit: another attempt |
| R5 | exemption: owner not compared | KILLED | unit: another owner |
| R6 | exemption: the marker's binding not compared | KILLED | unit: another assignment's marker |
| R7 | exemption: the marker's own retention ignored | KILLED | unit: marker past its retention |
| R8 / R9 | exemption missing in the housekeeping scan / in the read | KILLED ×2 | unit: R11 kept |
| R10 | every copy exempt | KILLED | unit: the 30-day backstop |
| RJ7 | (review) migrated copy `until: 0` | KILLED | unit: RJ7 |
| RM2 | (review) read-back ignores the identity | KILLED | unit: RM2 |
| RM4 | (review) retry frees live copies | KILLED | unit: RM4 |
| RM6 | (review) B2 marker moved without the student check | KILLED | unit: RM6 |
| RP3 | (review) resume does not refresh `markerDurable` | KILLED | page: RP3 |
| RP6 | (review) the recorded end 4 days early | KILLED | page: due in 7 days, 1 h before due + 3 days |
