# B2 — automatic retry of a failed answer save

The student exam page (`src/StudentExamPage.tsx`) saves the answers with `saveDraft` (an 800 ms debounce after each edit, one
serial queue). Before this phase a save that failed while the browser was online was tried four times in seven seconds (after
1 s, 2 s and 4 s) and then stopped on «تعذر حفظ التغييرات» until the student pressed «إعادة محاولة الحفظ» or edited again. This
phase, approved by the owner, makes that retry longer and safer. B1 (`docs/enterprise-exam-reconnect-recovery-b1.md`) is about
the reconnect check (a read after the connection returns); B2 is about a failed **write** while online. Nothing else changes:
no grading rule, official timing, API contract, stored data, service worker or device storage change.

## 1. Design

### 1.1 Timers

| Timer | Values | Where |
|---|---|---|
| Automatic retries of a failed save | about **2 s, 5 s, 10 s, 20 s** after the failure each one follows; four retries, five tries in all | `SAVE_RETRY_MS`, `src/student/exam/saveRetry.ts` |
| Jitter | each delay × [0.8, 1.2] (`Math.random`), so students who lost the server together do not return together | `SAVE_RETRY_JITTER` |
| Deadline bound | a retry that would come after the attempt's end is moved to **1 s before** it; none once less than 1 s is left | `SAVE_DEADLINE_MARGIN_MS`, `saveRetryDelay` |
| Gap after the retries are exhausted | a later edit still saves itself, but not sooner than ~20 s (jittered) after the last failure; near the end the gap shrinks to the time left less 1 s (at least 0) | `exhaustedSaveGap` |
| Reconnect check (B1, unchanged) | 1 s, 2 s, 4 s | `RECOVER_RETRY_MS` |
| Autosave debounce (unchanged) | 800 ms | the edit effect |

"Time left" is the page's server-anchored countdown (`anchorClock`: the server's `effectiveAttemptEndsAt` and `serverNow`, then
`performance.now()`), never the device clock. A legacy untimed draft has no end, so it has no deadline bound.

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
| retrying | «تعذر الحفظ — تتم إعادة المحاولة...» | lasts up to ~20 s now; the card adds **«آخر حفظ مؤكّد: HH:MM:SS»** (the last time the server confirmed, as offline / error already did); the sticky bar's chip (B1) also offers **«إعادة محاولة الحفظ»** while a failed **save** waits — not while the B1 check waits for its own short retries, and not during a submit, a pause or the time-up finalize |
| error | «تعذر حفظ التغييرات» + «أبقِ الصفحة مفتوحة وأعد المحاولة.» + the last confirmed time + the button | reached after the fifth failed try (was the fourth), or at once when the end is too close for another retry |
| saved | «تم الحفظ · آخر حفظ: …» | only after the server confirmed the latest revision (unchanged rule) |

No new wording: every label, hint and button is an existing string. The polite announcer (21E.3) is unchanged: it speaks offline,
the error, and «تم حفظ إجاباتك على الخادم.» after one of those; a retry that works stays silent.

### 1.4 Guards (one write at a time, the newest answer, nothing after the end)

- **One back-off per save context, not per write.** `saveGate` is the earliest moment the next write of the context may be sent;
  `saveFailures` counts the transient failures since the server last answered. A failure moves the gate even when a newer edit has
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
  finalize grades the server's draft.
- **Back-off restarts** on a confirmed save, on any other answer of the server (409, 4xx), on reconnect, on the manual retry, on a
  submit / pause / strict exit and on a new save context.
- **Never an older answer over a newer one.** After its wait a write re-checks that its revision is still the newest
  (`latestTargetRevision`), that its save context is current (`saveEpoch`) and that the browser is online; a superseded write ends
  and the newest is sent. The B1 duplicate-send guard (a confirmed revision is never sent again) is unchanged.
- **Nothing after the end.** Before every write: not while the time-up finalize runs (`finalizingRef` — this also covers an
  untimed attempt the server closed at its due date, which has no countdown), and not once the server-anchored time left is ≤ 0
  (this covers the up to 1 s between the end and the next countdown tick). The time-up finalize cancels a pending retry, so it is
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
5. **A submit while a save waits sends the save at once** and then waits for that save's own retries (bounded by the end), as the
   submit always waited for its pre-submit save. Alternative: fail the submit at once and let the student press it again.

## 2. Evidence

See §3 for the numbers; the test files are in the repository, the browser matrix and the mutation runner are not.

- `src/student/exam/saveRetry.b2.test.ts` (new module: schedule, jitter bounds, deadline bound, gap).
- `src/StudentExamPage.saveRetry.b2.test.tsx` (52 tests; the real page against a scripted fetch, faked clock, `Math.random`
  pinned): schedule and repeated outages, 5xx / 503, the error and no storm after it, the confirmed time while retrying, the manual
  retry replacing the pending one, typing during an outage, edits during a wait and during a write, a superseded write's failure,
  a lost response, two tabs, a refresh, another account, a 401, closing the page with a write in flight, a submit during a wait (and
  no button during it), the pause and the strict exit during a wait, the end during an outage (moved retry; exhausted near the end;
  nothing after the end; an edit due between the end and the tick; the server ending the attempt while a retry waits; an untimed
  attempt closed at its due date with a save queued), 409 `DRAFT_STALE` and attempt-change conflicts, the back-off restarting after
  a confirmed save, a 409 and a new attempt, offline during the back-off, a slow reconnect.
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
- the manual retry's own submit / finalize guard: the button is never offered then (pinned by its own mutant).
- a legacy next attempt no longer resetting the back-off: the submit before it already reset it and nothing can fail between.

**Browser** (the real page bundle in Chromium, a simulated submission API, the page's clock faked by the browser, the real
jitter; phone 360, tablet 820, desktop 1280; text, choice and table answers; legacy, untimed and timed): 63 cases, 16 scenarios.
Head 63 / 63 twice; baseline 19 / 63. Gaps measured on the page's clock stay within each step ±20 %. B's own matrix (186 cases)
passes 186 / 186 twice on this head.

**Bundle** (exact gzip, level 9): initial JavaScript 127,873 → 127,869 B (budget 128,000 B, unchanged); the lazy student
portal chunk 73,274 → 73,794 B (+520 B), where all the new code is.

## 4. Limitations

- Answers that never reached the server before the end are not graded (unchanged): the time-up finalize grades the server's
  draft. B2 only gives them more chances to arrive before the end.
- A submit whose pre-submit save keeps failing waits for that save's retries (up to ~37 s, never past the end) before it reports
  «تعذر حفظ إجاباتك بسبب مشكلة في الاتصال…» (decision 5).
- Across devices the per-question merge of QA-8 is unchanged: when the same question was changed on two devices, the device
  whose unsent change is merged keeps its own value for that question.
