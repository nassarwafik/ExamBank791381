# B1 — exam answers after the connection returns

The student exam page (`src/StudentExamPage.tsx`) keeps unsaved answers when the connection drops and, when it returns,
checks the attempt with the server **before** writing (the reconnect recovery `recoverAndSave`, roadmap #8: a read of
the authoritative state, then a save of the latest answers only while the server still reports the same writable
attempt). This phase proves which defects of that recovery remained on `a37fd35b` and closes them inside the same
mechanism. Nothing else changes: no timer, grading, attempt limit, API or storage change, and no new device storage
(the D1 device copy, `docs/enterprise-data-protection-d1.md`, is untouched).

## 1. Defects proven on the baseline

| # | What the student / the server saw on `a37fd35b` | Cause |
|---|---|---|
| 1 | The reconnect check (the read) failed once — a flaky network right after reconnecting — with unsaved answers: the page settled on «تغييرات غير محفوظة», **no «إعادة محاولة الحفظ»** and nothing scheduled. The answers reached the server only with a later edit. On a timed attempt, if the student did not edit again, the time-up finalize graded the server draft **without** them. | `recoverAndSave` returned silently on a failed read. |
| 2 | Reconnect within the 800 ms autosave debounce: the debounce composed offline fired and **wrote before the check answered** (even when the check then failed); when the check succeeded the same answers were **sent twice**. | The offline debounce was not cancelled on reconnect; nothing stopped a second send of an already confirmed revision. |
| 3 | The answer changed while the check was in flight: the newest answer was **sent twice** (the recovery's save and the edit's own debounce, same revision). | Same as 2. |
| 4 | A check overtaken by a newer read (a visibility resync answered first) was dropped as stale and **nothing was saved** — again «تغييرات غير محفوظة» with no retry. | `resync()` turns a superseded read into `null`, and the recovery gave up. |
| 5 | The connection returned right after the offline state was drawn: the check succeeded but **nothing was saved and nothing retried** — «تغييرات غير محفوظة» until the next edit (found in review fix 1 by repeating a test: about 1 run in 60). | The online flag the save path reads (`onlineRef`) was also copied from the rendered `online` state by an effect; the offline render's effect ran after the "online" event and set it back to offline, so the save returned as if offline. |
| 6 | A render-failure report (Phase 21E.3) the server had not confirmed outlived its attempt (found in review fix 2). A reconnect on the result screen of a legacy attempt (or after another device submitted it, or started the next untimed / timed attempt) **wrote an empty draft with the previous attempt's report into the next attempt**: the server pre-creates the next legacy attempt with that report, and a blank answer to that question there is held for the teacher instead of graded. Review fix 1's automatic retry added a third way: a check waiting for its retry while the student submits. | The submit marked the answers it carried as confirmed but not the report, so the report stayed "unsaved"; and the recovery re-bound itself to whatever attempt its read adopted, so the write passed the same-attempt check. |

The server guards (attempt identity, epoch, `canWrite`, `expectedDraftRevision`) were never bypassed: an unchecked write
of a stale context is refused there. The defects are a lost-answer window (1, 4, 5), duplicate / unchecked requests (2, 3) and a write into the wrong attempt (6),
which the server accepts because it carries that attempt's own identity.

## 2. Change

- **Failed check → automatic retry, then the save error and its retry button.** A failed reconnect read while answers (or the
  render-failure report) are unsaved is read again automatically after 1 s, 2 s and 4 s (`RECOVER_RETRY_MS`, the same back-off
  as a failed write); meanwhile the state is «تعذر الحفظ — تتم إعادة المحاولة...». A successful retry saves through the same
  guarded path. Only when the last retry fails does the page set the existing exhausted-save state: «تعذر حفظ التغييرات» with
  «إعادة محاولة الحفظ» and the last confirmed server time (E6). The button is the existing `manualSave` (check — with the same
  automatic retries — then save). A failed check never writes and never shows «تم الحفظ». (Review fix 1: the first version
  showed the button at once; a reconnect inside the 800 ms debounce, whose offline write is cancelled, followed by one transient
  failure then waited for a click, and a timed attempt ending first was finalized without the answer.)
- **Only the latest recovery decides, in its own context.** Each recovery takes a ticket (`recoverSeq`); an older check's late
  failure or success is dropped and its pending retry stops. A retry or the error happens only for the save context the
  recovery started in (`saveEpoch`), only while online, only while neither a submit nor a time-up finalize runs, and only with
  something unsaved; each condition is checked again after every back-off.
- **A check overtaken by a newer applied read** decides on that newer authoritative state (`stateRef`) instead of giving up.
- **No unchecked write of the offline snapshot.** The autosave debounce scheduled while offline is cancelled when the connection
  returns, so the snapshot composed offline is not sent before the check; the recovery saves the latest answers after a
  successful check. (An edit made after the reconnect schedules its own ordinary debounced write, as before; it is not held
  back by the check, and the server's identity / epoch / revision guards still apply to it.)
- **No duplicate send.** `saveDraftSnapshot` does not send a revision the server already confirmed in this context (with the
  report it holds); a newer revision or a changed report is still sent. It checks this once, when the write starts: writes are
  serialized by `saveQueue`, so nothing else can confirm the same revision during its back-off (review M-3: the second,
  in-loop check was equivalent and is removed).
- **The save problem stays in view** (review fix 1, Phase E defect 1). The save-status card scrolls out of view on a phone and
  on a desktop. While answers are not reaching the server (offline, retrying, retries exhausted), the sticky exam bar
  (`ExamTopBar`) also shows the canonical label of the derived state and, once the retries are exhausted, the page's one
  «إعادة محاولة الحفظ» button (moved there from the card, never doubled). On a phone it is a second row of the bar; from 768 px it
  sits inline. It is not a live region: the page's single polite announcer already says these changes. Nothing is shown in
  the bar while saved, pending or saving.
- **The online flag follows the latest event only** (review fix 1, defect 5). `onlineRef` is written only by the `online` /
  `offline` handlers, synchronously; the effect that also copied the rendered state into it is removed. The handlers are the
  only places the `online` state changes, so the copy added nothing but the stale write.
- **Submit updates the state reference at once** (review M-2): a reconnect check overtaken by the submit answer decides on the
  submitted state. Before, it could read the pre-submit state until the effect ran. For answers this changes nothing (the
  submit marks every revision confirmed in the same step); it is kept as a defence for the report, whose own fix is below.
  (Review fix 1 said the nothing-unsaved guard "stopped any write" there; that was wrong while a report was unconfirmed.)
- **A recovery writes only into the attempt it started for** (review fix 2, defect 6). The recovery takes the legacy generation
  and the attempt identity its unsaved work belongs to when it starts; a read that adopted another one (the attempt was submitted
  here or elsewhere, or a next attempt was started) ends it without a write. The report and the answers of the adopted attempt
  are saved by that attempt's own paths (an edit's save, the report's sync), never by a recovery started for the previous one.
- **The submit confirms the report it carried** (review fix 2). The server accepted the submit with the report, so the report is
  confirmed in the same step as the answers: nothing of the submitted attempt stays unsaved, and a check waiting for its
  automatic retry stops at its next re-check without a read. The review proposed a one-line alternative — end the recovery
  whenever the save context changed during its read. It was tried and rejected: a reconnect whose read adopts the same attempt's
  newer server draft (a clean tab) also changes the context, so it stopped the save of a report that is still unconfirmed
  (the 21E.3 test "on reconnect the report is saved even though no answer changed" fails), and the pending retry of variant B
  still read after the submit.

"Online" (`navigator.onLine` / the `online` event) is still only a hint: the state is «تم الحفظ» only when the server
confirmed the latest local revision (`deriveSaveState`, unchanged).

## 3. Evidence

- Fail-first: `src/StudentExamPage.reconnect.b1.test.tsx` on `a37fd35b`: **13 of 17 fail** (the 4 others guard the new
  behaviour and are pins there). Review fix 1: 4 more tests (automatic retry of the check; a timed attempt's finalized draft
  holds the answer typed offline; the bound; no retry after going offline or after another attempt was adopted) **fail 4 of 4**
  on the reviewed head `ba9d3668`. Defect 5: a deterministic test (the "online" event sent at the commit of the offline label,
  before that render's effects; the check answered after React's next task) fails in all three modes with the page of
  `a37fd35b`, `ba9d3668` and the first review-fix commit; a repetition probe of the test that exposed it went from 3 stuck runs
  in 160 to 0 in 160. Chip tests per mode. All pass on the head. Negative assertions use a recorded
  MutationObserver history (everything shown at any moment) instead of short sleeps.
- Review fix 2: `src/StudentExamPage.reconnect.b1.report.test.tsx` (a card that cannot be displayed, as in the 21E.3 tests; the
  report's own save fails). With the page of the reviewed head `b8eedd6c`: **4 of 6 fail**, each with a `saveDraft` after the
  submit / the adoption (variant B: a check waiting for its retry while the student submits — after the submit `get, get, get,
  saveDraft`; variant A: a reconnect on the result screen; variant C legacy: another device submitted; variant C untimed: another
  device started attempt 2). With the page of `a37fd35b`: **3 of 6 fail** (A and both C; B needs the automatic retry, which did
  not exist there). The other 2 tests (no write while a submit is in flight; none while the time-up finalize runs after the
  server refused a late submit) pass on both and kill the mutants that drop the submit / finalize guard of the recovery.
- Mutation: first round 9 mutants of the new guards, all **KILLED**. Review fix 1: 20 mutants (the retry bound three ways, each
  retry guard — latest recovery, save context, online, unsaved, submit / finalize —, the re-check after the back-off, the
  retrying flag and its ownership, the online-flag copy, the chip and its single button): **19 KILLED**; 1 survived (submit
  setting the state reference at once): it is equivalent for answers only, not for writes — with an unconfirmed report a
  check could decide on the pre-submit state; kept as a defence. Review fix 2: 12 mutants (the submit not confirming its report, or
  confirming another; the generation and the attempt binding each dropped and inverted, or taken when the write is decided instead
  of when the recovery starts; the recovery's submit guard and its finalize guard each dropped; the retry's save-context guard
  dropped and inverted; the state-reference update above): **11 KILLED**; the state-reference mutant survives again and is now
  equivalent for writes too, because the submit confirms its report in the same step. Files restored byte-for-byte (SHA-256)
  after each.
- Browser matrix (real page bundle in Chromium against a simulated submission API, synthetic data, phone / tablet / desktop):
  see the phase report; not part of the repository.

## 4. Unconfirmed edits after the page is closed (owner decision — not changed here)

Answers confirmed by the server come back on any device after a refresh or a reopen (the server draft). Answers only in
the page's memory are lost when the page closes, **except** through the D1 device copy (`localStorage`, only while unsent,
3-day expiry, removed by a confirmed save, a submit, an adoption of the server draft or «تسجيل الخروج»). On a shared device
that copy is readable in the browser storage until one of those happens. Options for the owner, none enabled:

1. keep D1 as is (current);
2. shorten its lifetime to the attempt's own deadline (an expired attempt never accepts it anyway);
3. keep it only for the tab (`sessionStorage`): survives a refresh, not a close — safer on shared devices, loses the
   battery-died case;
4. store it encrypted with a key the server gives the same signed-in student (readable only after that student signs in
   again) — needs an API change and a key-handling review.

## 5. Limitations

- The automatic retry is bounded (three retries over 7 s). If the check still fails, the button waits for the student (or the
  next edit or reconnect). A timed attempt that ends during a longer outage is finalized with the last draft the server has —
  as before; the time-up finalize never uploads answers.
- A write whose response was lost (it reached the server) is followed, after reconnect, by a QA-8 stale-draft refusal and
  a merged save of the same answers: one extra round trip, no data change.
- Not changed here (21E.3, pre-existing): when the page adopts another attempt from a read (another device submitted and started
  the next attempt), the render-failure record of the previous attempt stays in the page, as it does until a question is shown
  again without failing. The student's next save of the adopted attempt carries it, so a question left blank there is held for
  the teacher (never a zero). Clearing it on adoption needs care — a card still failing on screen would not report again — and is
  left to a separate change.
