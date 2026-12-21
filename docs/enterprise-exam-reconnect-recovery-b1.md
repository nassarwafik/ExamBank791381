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

The server guards (attempt identity, epoch, `canWrite`, `expectedDraftRevision`) were never bypassed: an unchecked write
of a stale context is refused there. The defects are a lost-answer window (1, 4) and duplicate / unchecked requests (2, 3).

## 2. Change

- **Failed check → the save error and its retry.** A failed reconnect read while answers (or the render-failure report)
  are unsaved sets the existing exhausted-save state: «تعذر حفظ التغييرات» with «إعادة محاولة الحفظ» and the last confirmed
  server time (E6). The retry is the existing `manualSave` (check, then save). A failure never writes and never shows «تم الحفظ».
- **Only the latest recovery decides, in its own context.** Each recovery takes a ticket (`recoverSeq`); an older check's late
  failure or success is dropped. A failure is shown only for the save context it started in (`saveEpoch`), only while online,
  and only with something unsaved.
- **A check overtaken by a newer applied read** decides on that newer authoritative state (`stateRef`) instead of giving up.
- **No unchecked write after reconnect.** The autosave debounce scheduled while offline is cancelled when the connection
  returns; the recovery saves the latest answers after the check.
- **No duplicate send.** `saveDraftSnapshot` does not send a revision the server already confirmed in this context (with the
  report it holds); a newer revision or a changed report is still sent.

"Online" (`navigator.onLine` / the `online` event) is still only a hint: the state is «تم الحفظ» only when the server
confirmed the latest local revision (`deriveSaveState`, unchanged).

## 3. Evidence

- Fail-first: `src/StudentExamPage.reconnect.b1.test.tsx` on `a37fd35b`: **13 of 17 fail** (the 4 others guard the new
  behaviour and are pins there). All pass on the head. Existing suites unchanged.
- Mutation: 9 mutants of the new guards, all **KILLED** (stale-check ticket, epoch, offline, nothing-unsaved, duplicate-send,
  report-aware duplicate check, debounce cancel, overtaken read, retry exposure).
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

- The retry is manual: a failed check is not retried automatically. If the student neither retries nor edits again before
  a timed attempt ends, the answers typed offline are still not part of the finalized draft (a pre-deadline automatic
  retry with back-off is the recommended follow-up).
- A write whose response was lost (it reached the server) is followed, after reconnect, by a QA-8 stale-draft refusal and
  a merged save of the same answers: one extra round trip, no data change.
