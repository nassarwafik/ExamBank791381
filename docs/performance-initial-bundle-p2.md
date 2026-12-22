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

## How the shell still appears without a loading step

`src/shell/teacherAppShellPreload.ts` loads the chunk once (single flight, never rejects, a failure can be retried by a later call).
It is a plain `import()` — never `lazyWithRetry` — so a failed preload never reloads the page by itself.

- **Sign-in screen:** once the browser is idle (`requestIdleCallback`, a 1.5 s timer where it is missing) the chunk preloads — the
  same bytes the initial JavaScript carried before, now after the first paint. The submit starts it if it has not started, and a
  teacher's sign-in waits for it before entering (the button keeps «جارٍ الدخول...»). App renders nothing but the sign-in screen
  without a token, so this never runs on an exam page or in the student portal.
- **Stored teacher session:** the preload starts while `/api/platform-session` is validating (nothing is sent to the API and nothing
  is rendered from the unverified stored role). A validated teacher session keeps the existing «جارٍ التحقق من الجلسة…» screen while
  the chunk is still on its way, so the shell renders directly. A **failed** preload does not hold that screen. The home page's chunk
  (`TeacherHome`) is warmed alongside when home is the landing view (`teacherView`'s own default), so both appear together as before.
- **The gate** chooses once per mount: the loaded shell is rendered directly; otherwise `React.lazy` with the one-shot stale-chunk
  recovery (`lazyWithRetry`, key `teacher-app-shell`, inventoried in `src/deploymentRecovery.inventory.11d.test.ts`) under a local
  `Suspense` with the status line «جارٍ تحميل مساحة المعلم...». A preload that lands later never remounts the workspace.
- A stored student session never loads the shell.

## Before / after (`npm run build`, gzip level 9)

| Measure | Baseline `907658d6` | Head | Change |
|---|---:|---:|---:|
| **Initial JS graph** | 5 files, **127,871 B** (124.9 KB) | 5 files, **121,095 B** (118.3 KB) | **−6,776 B** |
| Headroom under the 128,000 B budget | 129 B | **6,905 B** | +6,776 B |
| — `index-*.js` | 52,634 B | 48,494 B | −4,140 B |
| — `registerServiceWorker-*.js` (react-dom and shared startup code) | 67,975 B | 65,981 B | −1,994 B |
| — `useFocusTrap-*.js` → `icons-*.js` (the shared icon chunk; name chosen by Rolldown) | 3,803 B | 3,161 B | −642 B |
| — `react-*.js`, `rolldown-runtime-*.js` | 3,011 B, 448 B | unchanged | 0 |
| Initial CSS | 2 files, 53.0 KB | identical bytes | 0 |
| All CSS files | 99 stems | byte-identical | 0 |
| Offline lab page (`lab.html`) initial JS | 85,561 B | 85,610 B | +49 B (the catalog is its own chunk) |
| Student: initial + `StudentPortal` static closure | 59 files, 351,435 B | 65 files, 349,340 B | −2,095 B |
| Teacher first screen: initial + `TeacherAppShell` + `TeacherHome` closures | 6 files, 130,628 B | 13 files, 131,493 B | +865 B (chunk overhead) |
| Coding question chunks' static closure beyond the initial graph | 19 files, 51.8 KB | 22 files, 54.5 KB | the moved shared modules (no Monaco, no worker; completion unreachable — guard check unchanged) |
| Learning Reader first-load graph beyond the initial graph | 8 files, 42.3 KB | 9 files, 42.9 KB | the moved catalog |

The last two rows are not new code on those paths: the modules that left the initial graph (the catalog, `IconButton`,
`useFocusTrap`) are now counted beyond it.

## First-load timing (Chromium, local)

Both builds served gzip-encoded over local HTTP/2 + TLS, measured alternately (base, head, head, base, …) in headless Chrome with
the service worker blocked. Profiles: **desktop** (20 ms latency, 10 Mbps) and **mobile** (Lighthouse's slow 4G: 150 ms, 1.6 Mbps,
and 4× CPU). Medians in ms. «Sign-in» from navigation; «returning teacher» from navigation (stored session); the sign-in rows from the
submit. Mock API answers are immediate (only the emulated latency applies).

| Scenario (median, 7 runs) | Desktop base | Desktop head | Mobile base | Mobile head |
|---|---:|---:|---:|---:|
| Sign-in form visible | 242 | 239 | 1,376 | 1,358 |
| First contentful paint | — | — | 1,544 | 1,520 |
| JS transferred before the sign-in form | 129,371 B | 122,595 B | 129,371 B | 122,595 B |
| Returning teacher: sidebar / home page | 286 / 359 | 317 / 368 | 1,632 / 1,947 | 1,684 / 1,852 |
| Teacher sign-in → sidebar / home page | 544 / 593 | 561 / 610 | 665 / 971 | 666 / 968 |
| Student sign-in → portal | 1,277 * | 895 * | 2,438 | 2,710 ** |

\* Desktop sign-in API answers are bimodal on this host (~550 ms or ~1,000 ms for both builds); compare within a mode.
\*\* Re-measured with 15 runs: **2,578 vs 2,576** (submit at once) and **2,077 vs 2,104** (submit after 3 s of typing, when the idle
preload has finished); the 7-run difference was noise (base runs ranged 2,292–2,735). Teacher sign-in in the same 15-run sets:
955 vs 981 and 543 vs 549 ms.

The teacher's loading line («جارٍ تحميل مساحة المعلم...») appeared in **0 of all runs**. The first two measurement rounds showed
what the preload schedule above fixes: with a preload only after the sign-in answer, the teacher's sign-in waited one more round trip
(mobile +~400 ms); without the home page warm-up, a returning teacher's home page was held ~300 ms by React's Suspense reveal
throttle (its chunk was requested only after the shell rendered).

## Guards and tests

- `scripts/check-bundle-budget.mjs` (item 20, `startupHeadroomFailures`): a `TeacherAppShell-*.js` chunk must be emitted and stay out
  of the initial graph; no initial file may carry the shell's class names (each must be found in some chunk, so a stale list
  fails); no initial file may carry more than half of the catalog's production labels, read from `src/questionTypeCatalog.ts` (at
  least 10 must be read, and some chunk must carry all of them). **On the baseline build it fails** with all three findings; on the
  head it passes. Unit tests: `scripts/check-bundle-budget.p2.test.mjs`.
- `src/startupBundle.p2.test.ts`: no static shell import; the shell's stylesheets in their own order before `App.css`; no runtime
  `./examTypes` import in `App.tsx`; `examShape.ts` has no runtime imports. Fails 3/3 on the baseline source.
- `src/shell/TeacherAppShellGate.p2.test.tsx`, `src/shell/teacherShellPreload.p2.test.tsx`, `src/shell/teacherShellHold.p2.test.tsx`:
  direct render after a preload; the lazy path's status line; no remount; single flight / never rejects / retry; a teacher's sign-in
  without a loading step and without the session-check screen (a **pin**: the baseline behaves the same); the stored-session preload
  and home warm-up; the idle preload on the sign-in screen; the hold while loading and no hold after a failure; a stored student
  session never loads the shell.

## Risks and limits

- **Recovery list:** `IconButton`, `ProfileAvatar`, `questionTypeCatalog`, `SchoolBadge` and `VisuallyHidden` are now separate chunks
  in the student portal's static closure. Like `registerServiceWorker` and `useFocusTrap` before them, they load with the portal,
  before any exam, so the exam's in-place recovery deny-list (`NEVER_REMAP`, `src/recoverableLazy.ts`) is not changed.
- A failed shell preload on a stored session falls through to the gate's lazy path (status line, then the shell, with the one-shot
  recovery) — the same path a stale deployment already takes for every other lazy teacher view.
- The timings come from a local server with immediate API answers; production latency adds to both builds alike.
