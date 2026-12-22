# Initial bundle headroom (Phase P2)

The initial JavaScript graph (the `index.html` entry and its static-import closure, gzip level 9, measured by
`scripts/check-bundle-budget.mjs`) stood at **127,871 B against its 128,000 B budget** (`INITIAL_JS_GZIP_BUDGET_KB = 125`):
129 B of headroom, so the next change adding anything to the first load would fail the guard. This phase moves two modules the
first paint does not need out of that graph. **The budget, the guard's other checks, the CSP and the protected-asset checks are
unchanged.** No teacher or student behaviour changes, and nothing changes in what an exam page loads.

Baseline: `origin/main` `907658d6`. Measurements: `npm run build` (Vite 8 / Rolldown) on the baseline and on the branch head.

## What moved

| Module | Why it was in the initial graph | Where it is now |
|---|---|---|
| The teacher's app shell (`src/shell/TeacherAppShell.tsx`: sidebar, header, identity, bottom bar) | a static import in `App.tsx` | its own lazy chunk `TeacherAppShell-*.js`, loaded through `src/shell/TeacherAppShellGate.tsx` |
| The Question Type Catalog (`src/questionTypeCatalog.ts`) | `App.tsx` imported `isStructuredExam` from `examTypes.ts`, whose module-level frozen snapshots are built from the catalog | `isStructuredExam` lives in `src/examShape.ts` (no runtime imports); `examTypes` re-exports it, so every other caller is unchanged. The catalog now loads with the screens that use it |

The shell's stylesheets stay eager in `App.tsx`, at the shell's former place in the import order: **every emitted CSS file is
byte-identical to the baseline** (99 CSS stems; the concatenated CSS has the same SHA-256), so the cascade cannot have changed.

Two small modules the shell used to bring into the initial graph **stay there** (bare imports in `App.tsx`, review fix 1):
`useFocusTrap` and `IconButton`. As chunks of their own, the Learning Reader's first load paid for `useFocusTrap` alone (540 B
gzip) and its headroom under `LEARNING_BUDGETS_KB.readerFirstLoad` fell from 739 B to 106 B; keeping them costs the initial graph
about 600 B. `src/startupBundle.p2.test.ts` pins the reason, since the Reader's budget alone would not notice their removal.

## How the shell still appears without a loading step

`src/shell/teacherAppShellPreload.ts` loads the chunk once (single flight, never rejects, a failure can be retried by a later call).
It is a plain `import()` — never `lazyWithRetry` — so a failed preload never reloads the page by itself.

- **Sign-in screen:** once the browser is idle (`requestIdleCallback`, a 1.5 s timer where it is missing) the chunk preloads — the
  same bytes the initial JavaScript carried before, now after the first paint. The submit starts it if it has not started. A
  teacher's sign-in stores the session, then waits for the chunk **at most `TEACHER_SHELL_WAIT_MS` (2 s)** before entering (the
  button keeps «جارٍ الدخول...»). App renders nothing but the sign-in screen without a token, so this never runs on an exam page or
  in the student portal.
- **Stored teacher session:** the preload starts when App's module runs, before React's first render (and from App's effect when the
  server establishes a teacher role the stored one did not say); nothing is sent to the API and nothing is rendered from the
  unverified stored role. A validated teacher session keeps the existing «جارٍ التحقق من الجلسة…» screen while the chunk is still on
  its way, **at most 2 s, and only until a first attempt settles**, so the shell usually renders directly. A **failed** preload ends
  that screen at once, and a later attempt never brings it back over the workspace. The home page's chunk (`TeacherHome`) is warmed
  alongside when home is the landing view (`teacherView`'s own default), so both appear together as before.
- **A slow or hung chunk** (review fix 1): after the 2 s cap the sign-in and the session check go on exactly as without a preload —
  the gate's lazy path with its status line «جارٍ تحميل مساحة المعلم...» and its one-shot recovery. Before the cap existed, a chunk
  delayed 6 s held the sign-in button or the session-check screen for the whole 6.6 s.
- **The gate** chooses once per mount: the loaded shell is rendered directly; otherwise `React.lazy` with the one-shot stale-chunk
  recovery (`lazyWithRetry`, key `teacher-app-shell`, inventoried in `src/deploymentRecovery.inventory.11d.test.ts`) under a local
  `Suspense` with the status line «جارٍ تحميل مساحة المعلم...». A preload that lands later never remounts the workspace.
- A stored student session never loads the shell.

## Before / after (`npm run build`, gzip level 9)

### Every budget the bundle guard checks

Bytes from the guard's own measures (its KB figures at three decimals, ±1 B). «First head» is `282c190b`, before review fix 1.

| Budget (`scripts/check-bundle-budget.mjs`) | Limit | Baseline `907658d6` | First head `282c190b` | Head (review fix 1) |
|---|---:|---:|---:|---:|
| **Initial JS graph** (`INITIAL_JS_GZIP_BUDGET_KB`) | 128,000 B | 127,871 B — **129 B** left | 121,095 B — 6,905 B left | **121,765 B — 6,235 B left** |
| **Learning Reader first load** (`readerFirstLoad`) | 44,032 B | 43,293 B — **739 B** left | 43,926 B — **106 B** left | **43,311 B — 721 B left** |
| Chart engine, common kinds | 199,680 B | 189,493 B — 10,187 B left | same | same |
| Chart engine, advanced kinds | 22,528 B | 18,161 B — 4,367 B left | same | same |
| Scene engine chunk | 8,192 B | 4,113 B — 4,079 B left | 4,112 B — 4,080 B left | 4,112 B — 4,080 B left |
| Course manifest chunk (largest) | 15,360 B | 13,263 B — 2,097 B left | same | same |
| Learning visual group (largest) | 9,216 B | 6,670 B — 2,546 B left | 6,671 B — 2,545 B left | 6,671 B — 2,545 B left |
| Learning visuals, total | 76,800 B | 74,539 B — 2,261 B left | 74,541 B — 2,259 B left | 74,541 B — 2,259 B left |

No budget changed. The Reader's first load is **18 B** above its baseline: one more file name (`questionTypeCatalog-*.js`, now a
chunk of its own) in the preload lists of three of the Reader's lazy parts (the exam item view, the course tool dock and the training
runner); the catalog itself is not in the Reader's first load. The first head's 633 B came mostly from `useFocusTrap` (540 B), not
from the catalog.

### The initial graph and the other measured paths

| Measure | Baseline `907658d6` | Head (review fix 1) | Change |
|---|---:|---:|---:|
| **Initial JS graph** | 5 files, **127,871 B** (124.9 KB) | 5 files, **121,765 B** (118.9 KB) | **−6,106 B** |
| — `index-*.js` | 52,634 B | 48,521 B | −4,113 B |
| — `registerServiceWorker-*.js` (react-dom and shared startup code) | 67,975 B | 65,981 B | −1,994 B |
| — shared icon chunk (`useFocusTrap-*.js` → `IconButton-*.js`; name chosen by Rolldown) | 3,803 B | 3,804 B | +1 B |
| — `react-*.js`, `rolldown-runtime-*.js` | 3,011 B, 448 B | unchanged | 0 |
| Initial CSS | 2 files, 53.0 KB | identical bytes | 0 |
| All CSS files | 99 stems | byte-identical | 0 |
| Offline lab page (`lab.html`) initial JS | 85,561 B | 85,609 B | +48 B (the catalog is its own chunk) |
| Student: initial + `StudentPortal` static closure | 59 files, 351,435 B | 63 files, 349,114 B | −2,321 B |
| Teacher first screen: initial + `TeacherAppShell` + `TeacherHome` closures | 6 files, 130,628 B | 11 files, 131,355 B | +727 B (chunk overhead) |
| Coding question chunks' static closure beyond the initial graph | 19 files, 51.8 KB | 20 files, 53.7 KB | the moved catalog (no Monaco, no worker; completion unreachable — guard check unchanged) |

The coding row is not new code on that path: the catalog left the initial graph and is now counted beyond it.

## First-load timing (Chromium, local)

Both builds served gzip-encoded over local HTTP/2 + TLS, measured alternately (base, head, head, base, …) in headless Chrome with
the service worker blocked. Profiles: **desktop** (20 ms latency, 10 Mbps) and **mobile** (Lighthouse's slow 4G: 150 ms, 1.6 Mbps,
and 4× CPU). Medians in ms. «Sign-in» from navigation; «returning teacher» from navigation (stored session); the sign-in rows from the
submit. Mock API answers are immediate (only the emulated latency applies).

Head after review fix 1, 7 runs per build (scenarios the fix touches):

| Scenario (median, 7 runs) | Desktop base | Desktop head | Mobile base | Mobile head |
|---|---:|---:|---:|---:|
| Sign-in form visible | 237 | 227 | 1,365 | 1,329 |
| First contentful paint | — | — | 1,500 | 1,464 |
| JS transferred before the sign-in form | 129,371 B | 123,265 B | 129,371 B | 123,265 B |
| Returning teacher: sidebar / home page | 267 / 333 | 276 / 318 | 1,606 / 1,917 | **1,600 / 1,891** |
| Teacher sign-in → sidebar / home page | 966 / 1,011 * | 984 / 1,031 * | 646 / 945 | 654 / 956 |

A returning teacher's sidebar on mobile: ranges 1,547–1,644 (base) and 1,588–1,614 ms (head). On the first head (`282c190b`) it
appeared **a measurable 46–160 ms later** than on the baseline (the shell chunk was requested from App's first effect, after the
entry's evaluation and React's first render; the independent review measured +120 to +160 ms with immediate API answers and +46 ms
with 250 ms API latency), while the home page itself was level. Review fix 1 starts that preload when App's module runs: the shell
chunk then ends at 1,457 ms instead of 1,713 ms, and the sidebar is level with the baseline. This adds no `modulepreload` to
`index.html` (which would put the shell back into the first load, uncounted by the guard).

Earlier rounds (first head `282c190b`, other scenarios unchanged by the fix):

| Scenario | Base | Head |
|---|---:|---:|
| Student sign-in → portal, mobile, 15 runs, submit at once | 2,578 | 2,576 |
| Student sign-in → portal, mobile, 15 runs, submit after 3 s of typing | 2,077 | 2,104 |
| Teacher sign-in → home page, mobile, the same 15-run sets (submit at once / after 3 s) | 955 / 543 | 981 / 549 |

\* Desktop sign-in API answers are bimodal on this host (~550 ms or ~1,000 ms for both builds); compare within a mode.

The teacher's loading line («جارٍ تحميل مساحة المعلم...») appeared in **0 of all ordinary runs**. Earlier measurement rounds showed
what the preload schedule fixes: with a preload only after the sign-in answer, the teacher's sign-in waited one more round trip
(mobile +~400 ms); without the home page warm-up, a returning teacher's home page was held ~300 ms by React's Suspense reveal
throttle (its chunk was requested only after the shell rendered).

**A shell chunk delayed 6 s** (desktop, 3 runs each, first head → head after review fix 1):

| Scenario | First head `282c190b` | Head |
|---|---:|---:|
| Returning teacher: the session-check screen leaves / the sidebar | 6,262 / 6,262 | **2,270** (the status line from then) / 6,230 |
| Teacher sign-in (from the submit): the sign-in leaves / the sidebar | 6,002 / 6,002 | **2,991** (answer at 985 + the 2 s cap) / 6,001 |

The time to the workspace is the chunk's own; what changed is that nothing waits for it longer than the cap.

## Guards and tests

- `scripts/check-bundle-budget.mjs` (item 20, `startupHeadroomFailures`): a `TeacherAppShell-*.js` chunk must be emitted and stay out
  of the initial graph; no initial file may carry the shell's class names (each must be found in some chunk, so a stale list
  fails); no initial file may carry more than half of the catalog's production labels, read from `src/questionTypeCatalog.ts` (at
  least 10 must be read, and some chunk must carry all of them). **On the baseline build it fails** with all three findings; on the
  head it passes. Tests: `scripts/check-bundle-budget.p2.test.mjs` — the pure function, and the guard script itself on two synthetic
  builds (its `main()` reports item 20's findings).
- `src/startupBundle.p2.test.ts`: no static shell import; the shell's stylesheets in their own order before `App.css`; no runtime
  `./examTypes` import in `App.tsx`; `examShape.ts` has no runtime imports (fails 3/3 on the baseline source); `useFocusTrap` and
  `IconButton` kept in the initial graph.
- `src/shell/TeacherAppShellGate.p2.test.tsx`, `src/shell/teacherShellPreload.p2.test.tsx`, `src/shell/teacherShellHold.p2.test.tsx`:
  direct render after a preload; the lazy path's status line; no remount; single flight / never rejects / retry; a teacher's sign-in
  without a loading step and without the session-check screen (a **pin**: the baseline behaves the same); the stored-session preload
  and home warm-up; the preload at App's module start, and from the effect when the server corrects a stored role; the idle preload
  on the sign-in screen; the hold while loading, released at once by a failure and never brought back by a later attempt; a hung and
  a slow chunk at sign-in and on a stored session (at most 2 s, then the gate's lazy path; the session stored before the wait — these
  five fail on `282c190b`); a stored student session never loads the shell.

## Risks and limits

- **Recovery list:** four chunks are new and separate in the student portal's static closure: `ProfileAvatar`, `questionTypeCatalog`,
  `SchoolBadge` and `VisuallyHidden` (the first head had six: also `IconButton` and `useFocusTrap`, which review fix 1 keeps in the
  initial graph; the initial icon chunk is now named `IconButton-*.js` instead of `useFocusTrap-*.js`). Like `registerServiceWorker`
  before them, they load with the portal, before any exam, so the exam's in-place recovery deny-list (`NEVER_REMAP`,
  `src/recoverableLazy.ts`) is not changed; the guard's «NEVER_REMAP 12 names all present» still passes.
- **Reader budget:** 721 B of headroom (739 B on the baseline). The next change of about 700 B to the Reader's first load will need
  the owner's budget decision, as before this phase.
- A failed shell preload on a stored session falls through to the gate's lazy path (status line, then the shell, with the one-shot
  recovery) — the same path a stale deployment already takes for every other lazy teacher view.
- The timings come from a local server with immediate API answers; production latency adds to both builds alike.
