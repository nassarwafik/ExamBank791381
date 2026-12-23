# B2 — automatic retry of a failed answer save

The student exam page (`src/StudentExamPage.tsx`) saves the answers with `saveDraft` (an 800 ms debounce after each edit, one
serial queue). Before this phase a save that failed while the browser was online was tried four times in seven seconds (after
1 s, 2 s and 4 s) and then stopped on «تعذر حفظ التغييرات» until the student pressed «إعادة محاولة الحفظ» or edited again. This
phase, approved by the owner, makes that retry longer and safer. B1 (`docs/enterprise-exam-reconnect-recovery-b1.md`) is about
the reconnect check (a read after the connection returns); B2 is about a failed **write** while online. Nothing else changes:
no grading rule, official timing, API contract, stored data, service worker or device storage change.

> **Superseded in part by B3** (`docs/enterprise-shared-device-protection-b3.md`). The durable strict-exit marker of Review Fix 3
> (§1.4) is now stored under an opaque name holding no student or assignment id (`examBankStrictExit:v2:<binding>`; B2's
> `examBankStrictExit:v1:<studentId>:<assignmentId>` is still honoured for its own student and moved), records its attempt's last
> known end and is removed 3 days after it (L11), and `rememberStrictExit` reports whether it is really stored (L9: the page asks
> before the tab closes and keeps the exit request alive when it is not). The rest of this record is unchanged.

## 1. Design

### 1.1 Timers

| Timer | Values | Where |
|---|---|---|
| Automatic retries of a failed save | about **2 s, 5 s, 10 s, 20 s** after the failure each one follows; four retries, five tries in all | `SAVE_RETRY_MS`, `src/student/exam/saveRetry.ts` |
| Jitter | each delay × [0.8, 1.2] (`Math.random`), so students who lost the server together do not return together | `SAVE_RETRY_JITTER` |
| Deadline bound | a retry that would come after the attempt's end is moved to **1.25 s before** it (the 1 s margin plus a 0.25 s lead, Review Fix 2); none is **sent** once 1 s or less is left, checked again on the server-anchored clock just before it goes out | `SAVE_DEADLINE_MARGIN_MS`, `SAVE_SEND_LEAD_MS`, `saveRetryDelay`, `retryTooLate` |
| The save a submit or a strict exit waits for (Review Fix 1) | **1 s, 2 s, 4 s**, no jitter (the chain the page always used for it: 7 s in all), with the same deadline bound; the strict exit's has its own counters and waits (Review Fix 2, §1.4) | `ACTION_SAVE_RETRY_MS`, `actionSaveRetryDelay` |
| Gap after the retries are exhausted | a later edit still saves itself, but not sooner than ~20 s (jittered) after the last failure; near the end the gap shrinks to the time left less 1 s (at least 0) | `exhaustedSaveGap` |
| Reconnect check (B1, unchanged) | 1 s, 2 s, 4 s | `RECOVER_RETRY_MS` |
| Autosave debounce (unchanged) | 800 ms | the edit effect |

"Time left" is the page's server-anchored countdown (`anchorClock`: the server's `effectiveAttemptEndsAt` and `serverNow`, then
`performance.now()`), never the device clock. For an **untimed** attempt (Review Fix 1, M2) the automatic retries are bounded the
same way by the assignment's closing time the server reports — the end of the late window (`lateWindow.until`) when there is one,
else `effectiveDueAt` — anchored on the same `serverNow` and `performance.now()`, with the same 1 s margin: no automatic retry is
sent at or after it, and when the bound leaves no retry the error and its button are shown. A first send (an edit's own save, the
manual retry, a submit) is not bounded by it: the server decides (a 409 is reconciled as before), so a due date the page has not
seen yet never drops an edit. **An untimed attempt with no due date (and the legacy untimed draft) has no closing time, so its
retries are not bounded by time** (still four, then the error).

### 1.2 What counts as a failure to retry

- **Transient** (retried): no answer at all while the browser still reports online (`TypeError` from `fetch`), or a 5xx
  (500, 503 "busy" from the lock / storage conflict, …).
- **Not retried** (unchanged): a 409 is reconciled as before (QA-8 `DRAFT_STALE` → read, merge per question, one save of the merged
  draft; another attempt or an expired one → the authoritative state is adopted or the time-up finalize runs); a 401 signs out; any
  other 4xx shows its message and the error state.
- Offline (unchanged): nothing is sent; the B1 reconnect recovery checks, then saves.

### 1.3 States and what the student sees

The derived state (`deriveSaveState`, unchanged) and its canonical labels (`studentSaveState.ts`, unchanged):

| State | Label | B2 change |
|---|---|---|
| saving | «جارٍ الحفظ...» | — (a request is in flight) |
| retrying | «تعذر الحفظ — تتم إعادة المحاولة...» | lasts up to ~20 s now; the card adds **«آخر حفظ مؤكّد: HH:MM:SS»** (the last time the server confirmed, as offline / error already did); the sticky bar's chip (B1) also offers **«إعادة محاولة الحفظ»** while a failed **save** waits — not while the B1 check waits for its own short retries, and not during a submit, a pause, a strict exit or once the time is up |
| error | «تعذر حفظ التغييرات» + «أبقِ الصفحة مفتوحة وأعد المحاولة.» + the last confirmed time + the button | reached after the fifth failed try (was the fourth), or at once when the end (or an untimed attempt's closing time) is too close for another retry |
| saved | «تم الحفظ · آخر حفظ: …» | only after the server confirmed the latest revision (unchanged rule) |

No new wording: every label, hint and button is an existing string. The polite announcer (21E.3) is unchanged: it speaks offline,
the error, and «تم حفظ إجاباتك على الخادم.» after one of those; a retry that works stays silent.

### 1.4 Guards (one write at a time, the newest answer, nothing after the end)

- **One back-off per save context, not per write.** `saveGate` is the earliest moment the next write of the context may be sent;
  `saveFailures` counts the transient failures since the server last answered (or since the last reset). A failure moves the gate even when a newer edit has
  superseded the failed write, so that edit's save waits too: typing during an outage costs one request per back-off step, never one
  per edit (before: about one per second).
- **Serial queue (unchanged).** Every write still runs through `saveQueue`; the wait happens inside the queued write, so two writes
  never run together.
- **Cancellable waits.** Each pending automatic retry — this back-off and B1's check back-off — is a wait that can be cancelled
  (`retryWait`, `resetSaveBackoff`). A cancelled wait ends its write or check **without sending anything**. It is cancelled by
  «إعادة محاولة الحفظ», a submit, «حفظ مؤقت والخروج», the strict exit, the time-up finalize (whether the countdown, a check or a
  409 found the time over), going offline, coming back online, a new save context (`applyServerAttemptState`, a legacy next
  attempt) and closing the page; a wait never starts once the page has closed (a write already in flight when the page closes is
  not retried). The manual retry, the submit, the pause and the strict exit then send the latest answers themselves, at once; the
  finalize grades the server's draft. The strict-exit signal of a hidden page (`sendIntegrityExitBeacon`) cancels it too (Review
  Fix 1, L3).
- **A request in flight at a reset (Review Fix 1, M1, L2).** Every reset starts a new back-off generation (`backoffGen`). A write
  records the generation it was sent under; if it fails after a reset (a submit, a pause, the strict exit, the manual retry, a
  reconnect, the time-up finalize, a new context), it starts no chain and changes no counter: the action that reset the back-off
  saves, pauses, checks or finalizes itself. So a submit, a pause or an exit pressed while a write is in flight is never held by
  that write's failure, and a quick offline / online during a write does not let its retry run before the reconnect check answers.
- **The save a submit or a strict exit waits for** is retried on the short chain (1 / 2 / 4 s, bounded by the end) and the normal
  schedule returns when the action ends (`endActionSave`). The strict exit is sent only after its save is confirmed or its last try
  failed: save first, then the exit, as before B2.
- **The strict exit's own save (Review Fix 2, H1b, M3; the coordinator's root principle).** Once a strict exit is confirmed,
  nothing may shorten or cancel the wait of the exit's own save. From the confirmation until the exit is sent every save runs as
  the exit's save (`exitSaving`, captured when the save starts): its own back-off (`exitFailures`, `exitGate`, the short chain
  1 / 2 / 4 s, bounded by the end), its own waits (`exitWaits`), which `resetSaveBackoff` never cancels, and no generation guard
  (its failures always count on its own chain). While the browser is offline it does not give up: it waits for the connection
  (`onlineWait`, woken by the reconnect) and then continues with its own gate, so a short outage keeps the original retry time and a
  long one saves at once after the reconnect. The exit waits for every save queued meanwhile (the merged draft after a
  `DRAFT_STALE` refusal, the reconnect's own save; at most 8 rounds) and is sent only once the save is confirmed, its chain is
  exhausted or the server refused it, and it names the attempt it was confirmed for. Audit of `resetSaveBackoff`'s callers: a
  second back press (now refused, below), going offline, coming back online, the manual retry and the submit (both refused during
  an exit), the pause (not offered during an exit), the hidden-page exit signal (not sent once the exit is in progress), a new save
  context (the exit's save then ends on its epoch check and the exit is refused by the server for an older attempt, never graded
  for the new one) and the time-up finalize (the server grades its draft; the exit's save sees `finalizingRef` and stops): none of
  them can cut the exit's save short any more. Leaving the page is covered below (Review Fix 3).
- **The exit flow survives an in-app leave; a durable marker; resume on reopen (Review Fix 3, M4; the coordinator's decision).**
  Review Fix 2 ended the exit's waits when the page unmounted and sent nothing afterwards, so leaving the page inside the app during
  the exit's save (the browser's back, the task list, a sign-out) left the strict attempt open and resumable. Now:
  - **The marker.** As soon as the exit is confirmed (and when the hidden-page signal is sent), `rememberStrictExit` records it in a
    durable copy (`localStorage`) bound to the student id of the device answer copy (`studentIdFromToken`), the assignment and the
    attempt, besides the per-tab Phase 7A copy (whose shape is unchanged; it is never read for another student). It holds no
    answers and survives a sign-out. It is removed once the exit is answered (confirmed, or refused because that attempt is not live)
    or the server reports the attempt over (no live attempt, or its time is up).
  - **An in-app leave.** The exit flow (`runStrictExit`: the exit's own save, every save queued meanwhile, then the exit for the
    confirmed attempt) goes on after the page unmounts. Only its own saves and the exit are sent — every other path still stops at
    the open-page check — and only while the tab's platform session is the one the flow started with (`sessionStillHolds`). The
    connection is followed after the unmount until the flow ends, so an outage keeps the order: nothing offline, then the save, then
    the exit.
  - **A sign-out or another account.** Nothing more is sent with the old session; the flow is abandoned for good (a session that
    comes back never lets this page send an exit whose save was cut short). The marker stays bound to that student.
  - **Reopening an attempt whose exit is pending** (same student, same attempt; after an in-app leave, a reload, a tab close, a
    sign-out or a long outage): the ended screen at once (no answer field, no edit); the newest device copy for this live attempt is
    restored and saved as the exit's own save (confirmed, or its short chain exhausted, or refused), then the exit is sent. The ended
    screen's «عرض النتيجة» and its visibility / reconnect listeners wait for the flow, so the exit never overtakes the save. If the
    server already ended the attempt, only the ended state is shown. One flow per student and assignment on the device at a time:
    a page opened again while the left page's flow still runs waits for it (and then only confirms the exit, idempotently, if that
    flow answered it). If the student never reopens, the server's deadline governs, as before.
  - **Coalesced reconnects (L7).** A reconnect during the exit queues no save while the exit's save is in progress (ten reconnects:
    the chain's four tries, not fourteen requests).
  - **A failed merge read (L8, older than B2).** When the exit's save is refused `DRAFT_STALE` and the read of the server's draft
    fails (no answer, 5xx), the read is tried again within the exit's own short chain (the save is sent again, refused again, read).
    If that chain is exhausted the exit follows and grades the server's draft, as before; the device copy is kept, but it is not
    restored into an ended attempt.
- **One strict exit at a time (Review Fix 2, H1b).** `backWithoutSubmit` returns at once while an exit is in progress
  (`exitSentRef`, checked before and after the confirmation), and the back control is disabled while the exit saves and ends the
  attempt (`leaving`); the answers are read-only then.
- **Nothing during a strict exit (Review Fix 1, H1).** While the exit saves and ends the attempt (`leaving`, then `strictEnded`)
  the bar offers no «إعادة محاولة الحفظ», and `manualSave` and `submit` refuse while an exit is in progress (`exitSentRef`),
  whatever the bar shows; a 409 on the exit (another attempt is live) clears this state with the rest.
- **Nothing after the page closes (Review Fix 1, L1).** Every write checks that the page is still open just before it is sent, so
  a save queued behind a request in flight at the close (or at a sign-out) is never sent with that session, even when that request
  succeeds. The device copy (D1) keeps the answers.
- **Back-off restarts** on a confirmed save, on any other answer of the server (409, 4xx), on reconnect, on the manual retry, on a
  submit / pause / strict exit and on a new save context.
- **Never an older answer over a newer one.** After its wait a write re-checks that its revision is still the newest
  (`latestTargetRevision`), that its save context is current (`saveEpoch`) and that the browser is online; a superseded write ends
  and the newest is sent. The B1 duplicate-send guard (a confirmed revision is never sent again) is unchanged.
- **Nothing after the end.** Before every write: not while the time-up finalize runs (`finalizingRef` — this also covers an
  untimed attempt the server closed at its due date, which has no countdown), and not once the server-anchored time left is ≤ 0
  (this covers the up to 1 s between the end and the next countdown tick). An automatic retry is also not sent once 1 s or less
  is left before the end or the closing time (Review Fix 2, Q8: before, the re-check allowed a retry up to the end itself). The time-up finalize cancels a pending retry, so it is
  never held back by a back-off; it grades the server's draft as before. The server's own refusal after the end (409) is unchanged.
- **«تم الحفظ» only on confirmation.** Unchanged: `savedRevision` advances only on a 2xx for the same save context; a lost response
  leaves the answer unsaved until the retry's merged save is confirmed.

### 1.5 Owner decisions taken here (the safest option; alternatives listed)

1. **Four retries, then the error and the button.** Alternative: keep retrying every ~20 s until the attempt ends (more answers
   reach the server in a long outage; one request per 20 s per open page for as long as the outage lasts, untimed attempts
   indefinitely). Not enabled.
2. **The button is also offered while a failed save waits** (up to 20 s), and pressing it replaces the pending retry (a check,
   then one save). B1's check retries (≤ 4 s) still show no button until they are exhausted, as B1 decided. Alternative: the
   button only after exhaustion (as before), leaving the student without an action for up to ~37 s.
3. **The last confirmed time is shown while retrying** (the E6 test that pinned its absence there is updated). Alternative:
   keep it only for offline / error.
4. **Deadline margin 1 s.** Alternatives: 0 s (a retry may arrive just after the end and be refused) or a larger margin (a last
   retry earlier, more chance of a 409 race avoided, less time for the server to recover).
5. **A submit while a save waits sends the save at once** and then waits for that save's own retries, as the submit always waited
   for its pre-submit save. Review Fix 1 bounds that wait at the behaviour before B2: the short chain 1 / 2 / 4 s (7 s), never past
   the end. Alternative: fail the submit at once and let the student press it again.
6. **Untimed attempts with a due date (Review Fix 1, M2; the coordinator's choice, the safest option).** Their automatic retries
   end at the closing time (§1.1). Alternative: leave them unbounded and let the server refuse a write after the due date.

## 2. Evidence

See §3 for the numbers; the test files are in the repository, the browser matrix and the mutation runner are not.

- `src/student/exam/saveRetry.b2.test.ts` (new module: schedule, jitter bounds, deadline bound, gap; the short chain of a submit or
  a strict exit — 9 tests).
- `src/StudentExamPage.saveRetry.b2.test.tsx` (86 tests; the real page against a scripted fetch, faked clock, `Math.random`
  pinned): schedule and repeated outages, 5xx / 503, the error and no storm after it, the confirmed time while retrying, the manual
  retry replacing the pending one, typing during an outage, edits during a wait and during a write, a superseded write's failure,
  a lost response, two tabs, a refresh, another account, a 401, closing the page with a write in flight, a submit during a wait (and
  no button during it), the pause and the strict exit during a wait, the end during an outage (moved retry; exhausted near the end;
  nothing after the end; an edit due between the end and the tick; the server ending the attempt while a retry waits; an untimed
  attempt closed at its due date with a save queued), 409 `DRAFT_STALE` and attempt-change conflicts, the back-off restarting after
  a confirmed save, a 409 and a new attempt, offline during the back-off, a slow reconnect. Review Fix 1 added 22: the strict exit's
  save (no button, the exit after its save, the short chain, a press forced during it, «تسليم الآن» refused during it, a 409 on
  the exit, a hidden strict page with the error shown); a request in flight at a pause, a strict exit and a submit (server back
  and server busy); the normal schedule after a failed submit; untimed attempts with a due date, a late window, a server clock
  past the due date, and no due date; a queued save after the page closes; a quick offline / online during a write; the hidden
  page's exit signal with a retry pending; a replaced attempt's failing request; the manual retry restarting the count; no button
  once the time is up (finalize refused) or while pausing. Review Fix 2 added 12: a second back press while the exit's save waits (and in its
  second wait); outages shorter than 1 s and longer than the chain during the exit's save; the save failing offline in flight; the
  exit confirmed offline; a quick offline / online then 503; a refused exit then a submit; `DRAFT_STALE` on the exit's save; the page
  closed during the exit's save; another attempt adopted during it; a retry within the margin before the due date.
- Existing tests whose setup ran the old 1/2/4 s chain to exhaustion in real time now skip the longer chain on a faked clock
  (`StudentExamPage.save.test.tsx` K / Q, `StudentExamPage.observability.test.tsx` C, the setup of
  `StudentExamPage.reconnect.b1.report.test.tsx`); one B1 test advances past the write's new ~2 s retry instead of relying on real
  time (`StudentExamPage.reconnect.b1.test.tsx`, "untimed, flaky"); the UX-7b source guards pin the new policy instead of the old
  array; the E6 test expects the confirmed time while retrying (decision 3). No assertion about grading, timing or authority
  changed.

## 3. Results

**Fail-first** (the final test file run on the baseline `cd225bc5`): 35 of 52 page tests fail, 17 pass (pins of behaviour B2
keeps: B1's check retries, a lost response, two tabs, a 401, the 409 conflicts, offline during a back-off, a new attempt, the
strict exit, no button during a submit). Defects of the baseline they show:

| Baseline behaviour (`cd225bc5`) | Test |
|---|---|
| a pending retry wrote after the page closed or the student signed out; a write in flight when the page closed was retried after it | refresh, another account, closing the page |
| a retry woke after the end and wrote, holding back the finalize; an edit due between the end and the countdown tick was written | nothing after the end; the edit due after the end |
| a retry wrote after the server had reported the attempt over; a queued save was written into an untimed attempt closed at its due date | the server ends the attempt; the 409 at the due date |
| no retry was moved before the end, so the answer was not graded | the moved retry |
| a quick offline / online during a write's back-off let the old retry write before the reconnect check answered | browser matrix, slow reconnect |
| about one write per second while typing during an outage (40 in 40 s) | typing during an outage |
| no last confirmed time while retrying; no button while a failed save waited | the confirmed time; the manual retry |

The remaining failures follow from the schedule itself (1 / 2 / 4 s and four tries before, 2 / 5 / 10 / 20 s and five tries now),
several at their setup step; they are reported as such, not as defects.

**Mutation** (`B2-ev/mut/mutate-b2.cjs`, outside the repository: one mutant at a time over the B2 page and module tests, the
two B1 suites, the save, reliability, E6 and QA-8 suites; every file restored and SHA-256 checked after each run): 41 mutants of
the schedule, the jitter, the deadline bound, the gap after exhaustion, the gate, the concurrency and ordering guards, the
confirmation rule, the end guards, every cancellation and restart of the back-off, and what the student sees. 37 killed; 4
survive and are equivalent:

- going offline no longer resetting the back-off, alone: coming back online resets it before anything can be sent, and nothing is
  sent offline; coming back online no longer resetting it, alone: going offline already did, and no failure is counted offline.
  Both together are killed (the slow-reconnect test).
- the manual retry's own submit / finalize guard: the button is never offered then (pinned by its own mutant). **This argument
  was wrong** (independent review, H1): the button was offered during a strict exit, and a press there cancelled the exit's save
  and sent the exit at once. Corrected in Review Fix 1 below.
- a legacy next attempt no longer resetting the back-off: the submit before it already reset it and nothing can fail between.

**Browser** (the real page bundle in Chromium, a simulated submission API, the page's clock faked by the browser, the real
jitter; phone 360, tablet 820, desktop 1280; text, choice and table answers; legacy, untimed and timed): 63 cases, 16 scenarios.
Head 63 / 63 twice; baseline 19 / 63. Gaps measured on the page's clock stay within each step ±20 %. B's own matrix (186 cases)
passes 186 / 186 twice on this head.

**Bundle** (exact gzip, level 9): initial JavaScript 127,873 → 127,869 B (budget 128,000 B, unchanged); the lazy student
portal chunk 73,274 → 73,794 B (+520 B), where all the new code is.

### 3.1 Review Fix 1 (independent review of `1926bac7`: H1, M1, M2, L1–L3 and untested guards)

| Finding | Fix | Fail-first |
|---|---|---|
| **H1** (high, a B2 regression): «إعادة محاولة الحفظ» offered during a strict exit; a press cancelled the exit's waiting save and sent the exit at once, grading an older draft | `leaving` hides the button during the exit; `manualSave` and `submit` refuse while an exit is in progress (`exitSentRef`); the exit's save is retried on the short chain and the exit is sent after it | fails on `1926bac7` (`expected <button …> to be null`; with the press: `expected [ 'save-503', 'exit' ] to deeply equal [ 'save-503', 'save', 'exit' ]`); passes on `cd225bc5` |
| **M1** (medium): a write in flight at a submit, pause or exit that then failed started a full chain (pause / exit waited 37 s, submit ~57 s; before B2 7 s and 14 s) | back-off generations; the short chain for the submit's and the exit's save | fails on `1926bac7` and on `cd225bc5` |
| **M2** (medium): untimed attempts with a due date retried after it | the closing-time bound (§1.1) | fails on both (`expected 4 to be 2`) |
| **L1**: a save queued behind a request in flight was sent after the page closed or a sign-out | the open-page check before every send | fails on both |
| **L2**: after a quick offline / online during a write, its retry was sent before the reconnect check answered | the generation guard (the reconnect resets the back-off) | fails on both |
| **L3**: the strict-exit signal of a hidden page did not cancel a pending retry | `resetSaveBackoff` in `sendIntegrityExitBeacon` | fails on both (`[ 'exit', 'save' ]`) |
| Reviewer's surviving mutants R1, R5, R6, R7, R11 | tests (§2) | R1 / R5 / R6 / R7 / R11 tests pass on `1926bac7` (they pin correct behaviour there) |

Of the 22 new page tests, 15 fail and 7 pass on `1926bac7`, 18 fail and 4 pass on `cd225bc5` (the passes are pins, listed in the
implementer's report).

**Mutation, Review Fix 1** (the same runner, adapted to the new code; the strict-policy suite added to its test set; each mutant
waits for the shared lock, one at a time; files restored and SHA-256 checked): **72 mutants** — the 41 above, 22 for the new guards
(generation, open-page check, closing-time bound and its re-check, the late window, the server-anchored close, the short chain and
its end, the exit / submit guards, the button while leaving, the hidden-page reset), the reviewer's R1, R5, R6, R7, R11 and pairs.
**63 killed, 9 survive, all equivalent or redundant with a killed pair:**

- P11, P12, P25 as above (P24 killed).
- P13 (closing the page ends no pending retry) and P14 (a wait may start after the close): the open-page check before every send
  (N3) now also stops them. Each together with N3 is killed.
- P22 and N13 (`manualSave` without its guards): `manualSave` is reached only through the bar's button, which is hidden during a
  submit, a pause, the time-up finalize and now a strict exit (U3, R5, R6, N15, N17 killed). With the button forced on during the
  exit (N13 with N15), the test that presses it is killed: the guard holds on its own.
- N16 (`!strictEnded` dropped from the button's offer): once a strict attempt is ended the page shows the ended screen (then the
  result), so the bar is not rendered. Kept as defence in depth.
- R1 (the replaced context's failure checked after the back-off update): the generation guard also stops it, since every new
  context resets the back-off. R1 together with the generation guard dropped (R1G) is killed by the new R1 test.

**Browser, Review Fix 1** (the matrix above plus 5 scenarios: the strict exit's failing save, a write in flight at a pause, a
strict exit and a submit, and an untimed attempt due in 3 s with the server down): 78 cases. Head 78 / 78 twice; `1926bac7`
70 / 78 (the button during the exit on both strict cases; the exit and the submit 2.7–3.6 s after the in-flight failure; writes
after the due date); `cd225bc5` 30 / 78 (the old schedule; 1.4–1.6 s for the exit / submit, its 1 s retry; writes after the due
date). On the head the pause, the exit and the submit are sent 7–41 ms after the in-flight failure (the pause 2.7–3.5 s on
`1926bac7`, 1.6 s on `cd225bc5`); the strict exit follows its retried save (1.9 s, as on `cd225bc5`). B1's matrix 186 / 186 twice.

**Bundle, Review Fix 1:** initial JavaScript 127,869 B (unchanged); the student portal chunk 73,794 → 74,075 B (+281 B).

### 3.2 Review Fix 2 (independent re-review of `cb94305f`: H1b, M3, Q2, Q8 and two older defects)

| Finding | Fix | Fail-first |
|---|---|---|
| **H1b** (high, a regression against `cd225bc5`): a second confirmed back press during the exit reset the back-off and cancelled the exit's waiting save; the exit went out ~40 ms after the first failure with the older draft | the exit's own save (§1.4) that no reset cancels; one exit at a time; the back control disabled and the answers read-only during the exit | both tests fail on `cb94305f` (`expected false to be true`: the control enabled; `expected { kind: 'exit', … } to be undefined`); the first fails on `cd225bc5` too (the control enabled during the exit), the second passes there |
| **M3** (medium, a regression): going offline during the exit's save cancelled its wait and sent the exit at once; on reconnect the exit overtook the save | the exit's save waits for the connection; nothing is sent offline; on reconnect the save first, then the exit | 0.5 s outage: fails on `cb94305f` (`expected [ { kind: 'exit', … } ] to deeply equal []`), passes on `cd225bc5`; 15 s outage: fails on both. Three more orders (the save failing offline in flight, the exit confirmed offline, a quick offline / online then 503): fail on `cb94305f`; the first two fail on `cd225bc5` too |
| **Q2**: no test pressed anything after a refused exit (409) | a test submits after the refusal (the code already cleared the state) | pin (passes on both) |
| **Q8**: the re-check before a retry allowed a send up to the closing time itself | none is sent with 1 s or less left (`retryTooLate`); the schedules keep a 0.25 s lead (`leadRemaining`) | fails on `cb94305f` (`expected 2 to be 1`) and on `cd225bc5` (`expected 3 to be 1`) |
| `DRAFT_STALE` on the exit's save (older than B2): the exit went out before the merged save | the exit waits for every save queued meanwhile | fails on both (`[ 'save-stale', 'exit', 'save' ]`) |
| The exit named the attempt current when it was sent, not the one confirmed (older than B2) | the confirmed attempt is passed to `confirmStrictExit` | fails on both (`expected 2 to be 1`) |
| Closing the page during the exit's save (older than B2) | nothing is sent after the close, the exit included; the tab-close case is documented (§4) | the "nothing after the close" test fails on both |

One existing test changed its setup, not its assertions: the late-window test's window grows from 4 s to 5 s so that its 2 s
retry still fits before the new lead.

**Mutation, Review Fix 2** (the same runner, the strict-policy and B1 suites in its set; each mutant waits for the shared lock;
files restored and SHA-256 checked, `git status` clean after each run): **31 mutants** — 19 on the exit's own save and its guards
(E1–E18 and the pair E7E8), Q8 as the reviewer planted it and at the closing time, the lead (2), the reviewer's Q2, the earlier
guards whose code changed (the generation guard, the re-check, the button and `manualSave` during the exit, the submit guard,
`leaving`, the 409 path) and the pair E16N3. The first run left E3, E4 and E5 alive; three tests were added (the exit's save failing
offline in flight, the exit confirmed offline, a quick offline / online then 503) and kill them. **27 killed, 4 survive, all
equivalent or redundant with a killed pair:**

- E7 (no re-entry guard at the start of `backWithoutSubmit`): the back control is disabled during the exit (E8, killed), and once
  the exit is sent the ended screen replaces the bar. E7 with E8 is killed by the second-press test.
- E9 (no guard after the confirmation): the page's confirmation helper settles an earlier pending confirmation when a new one opens,
  so two confirmations cannot both resolve true.
- E18 (a confirmed exit save does not restart the exit's own back-off): the counters are reset when the exit starts and when its
  save ends, and a second exit save after a confirmed one needs an unsaved answer, which the read-only answers prevent.
- E16 (closing the page does not end the exit's waits), as P13: the open-page check before every send stops it; E16 with that
  check dropped (E16N3) is killed by two tests.

**Browser, Review Fix 2** (the matrix above plus 3 scenarios on the strict policy: a second back press while the exit's save waits
for its second retry, and a 0.5 s and a 15 s outage while it waits): 87 cases. Head 87 / 87 twice; `cb94305f` 81 / 87 (the back
control enabled during the exit; the exit attempted while offline, in both outages); `cd225bc5`, the new scenarios only, 4 / 9
(the same failures, except the 0.5 s outage on the timed attempt). On the head the second press opens no confirmation, the order is
`503, 503, save, exit` and the latest answer is graded; after an outage the save goes ~0.1 s after the reconnect, then the exit.

**Bundle, Review Fix 2:** see the implementer's report (the initial JavaScript budget, 128,000 B, unchanged).

### 3.3 Review Fix 3 (independent re-review of `b40d05fa`: M4, L6, L7, L8)

| Finding | Fix | Fail-first |
|---|---|---|
| **M4** (medium, a regression of Review Fix 2): leaving the page inside the app during the exit's save sent nothing — no save, no exit, no marker; the strict attempt stayed open and writable | the durable marker, the exit flow that goes on after an in-app leave while the session holds, nothing after a sign-out, the resume on reopen (§1.4) | in-app leave online (waiting / in flight), offline, sign-out, tab close + reopen, reload, reopen during the left page's flow, a reconnect / «عرض النتيجة» during the resumed save, a sign-out with the exit's save queued behind a save in flight, the retry and the merge read after the leave, no listener left: all fail on `b40d05fa`. On `cd225bc5` all fail but two (the save in flight, and its retry, after the leave: before Review Fix 2 the exit followed its save); the online case with a waiting save fails there at its first check, the durable marker (its browser scenario, which does not look at the marker, passes there) |
| Reopen after the server ended the attempt / after its time is up | the ended state only; the marker removed | the ended case fails on `cd225bc5` (an exit sent); both pass on `b40d05fa` (no marker existed there): pins |
| Another student on the same device | the marker is read only for its student | fails on both (B's page never shows the questions: A's per-tab marker is acted on for B) |
| **L6** (tests): a first send within the margin (X9), the margin at 900 / 1150 ms (X8a), the exit's chain bounded by the end (X20), the merged save across an outage (X14) | tests only | X9 and the 1150 ms case: pins on both; 900 ms, X20, X14: pins on `b40d05fa`, fail on `cd225bc5` |
| **L7**: every reconnect during the exit queued another save | no save is queued while the exit's save runs | fails on both (14 and 1 requests instead of 4) |
| **L8** (older than B2): `DRAFT_STALE` with a failed merge read sent the exit at once | the read is tried again within the exit's chain | fails on both (`[ 'save-stale', 'exit' ]`) |

Totals: 23 new page tests and 5 unit tests of the marker; on `b40d05fa` 15 and 3 fail, on `cd225bc5` 18 and 3 fail; the rest
are pins. No existing test changed.

**Mutation, Review Fix 3** (the B2 page and unit suites, the marker's unit tests, the strict-policy, B1 and D1 suites; files
restored and SHA-256 checked, `git status` clean after each run): **39 mutants** — 29 on the marker, the flow after the unmount,
the session check, the resume, one flow at a time, L7 and L8 (F1–F29), the reviewer's X8a, X9, X14 and X20, and seven earlier
exit mutants whose code moved (E1, E7E8, E10, E12–E14). The first run left F5, F9, F15, F21, F25 and F29 alive; six tests were
added (a sign-out with the exit's save queued behind a save in flight; a reconnect, a visible page and «عرض النتيجة» during the
resumed save; the marker removed when the time is up; the exit's save failing in flight after the leave; `DRAFT_STALE` after the
leave; no listener left) and kill them. **39 killed, none survive.**

**Browser, Review Fix 3** (5 scenarios on the strict policy, every mode: in-app leave online and offline, a reload with the marker,
a tab close and a new tab, a sign-out then a sign-in; the legacy mode has no attempt policy and is skipped): 102 cases, 97 run and
5 skipped. Head 102 / 102 twice; on every new case the order is the save, then the exit, with the latest answer graded; offline,
nothing is sent until the reconnect, and the save goes ~0.1 s after it; after a sign-out nothing is sent until the student opens
the attempt again; on a reload, a new tab and a sign-in, no answer field is shown. On `b40d05fa` all ten modern new cases fail; on
`cd225bc5` eight fail (the in-app leave online passes there). The B1 matrix on the head: see the implementer's report.

**Bundle, Review Fix 3:** see the implementer's report (the initial JavaScript budget, 128,000 B, unchanged).

## 4. Limitations

- Answers that never reached the server before the end are not graded (unchanged): the time-up finalize grades the server's
  draft. B2 only gives them more chances to arrive before the end.
- A submit whose pre-submit save keeps failing waits for that save's short chain (up to 7 s, as before B2, never past the end)
  before it reports «تعذر حفظ إجاباتك بسبب مشكلة في الاتصال…» (decision 5). A strict exit whose save keeps failing is sent after
  the same 7 s and grades the server's draft, as before B2.
- Closing the tab (or the browser) while the strict exit's save waits sends nothing more from that tab: its JavaScript ends. This
  was so before B2 (`cd225bc5`) for a real tab close only; leaving the page inside the app was not affected before B2 (the exit
  followed its save), and Review Fix 2's regression there (M4) is fixed by Review Fix 3. Since Review Fix 3 the durable marker
  settles the tab close too: the next open of that attempt by the same student on this device saves the device copy, then ends the
  attempt (no older draft graded, nothing reopened for writing). Until then the attempt stays open on the server and its deadline
  governs; if the student never reopens on this device, the server's deadline ends it, as before. A reopen on another device does
  not see this device's marker.
- After a sign-out during the exit's save, nothing more is sent until the same student opens the attempt again on this device.
  A sign-out from the student's own menu also removes the device answer copies (D1, unchanged), so the exit on return grades the
  answers the server confirmed before the sign-out.
- During the strict exit the answers are read-only (Review Fix 2); before, an edit typed then was not part of the exit's save and
  could be lost.
- The closing-time bound of an untimed attempt (M2) is the one the page last received from the server; a due date moved later by
  the teacher is seen at the next read. A first send is never bounded by it.
- Across devices the per-question merge of QA-8 is unchanged: when the same question was changed on two devices, the device
  whose unsent change is merged keeps its own value for that question.
