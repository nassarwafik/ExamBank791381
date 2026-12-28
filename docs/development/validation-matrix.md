# Validation matrix — which checks a change must pass before it is handed to independent review

Phase 18A. Companion to `AGENTS.md` §12. This matrix documents **when** each existing check is required; it does not add,
remove or weaken any workflow. CI remains the authority on the exact head; the local runs are how the implementation agent
proves readiness before pushing and how the reviewer re-verifies.

## 1. The checks

| # | Check | Command (repository root) | Runs in CI | What it proves |
|---|---|---|---|---|
| C1 | Root unit / API / UI tests | `npm test` (Vitest: `src/**`, `api/tests/**`, `scripts/**`) | Quality Gate, every push / PR | app, API handlers in-process against an in-memory blob container, script guards, the repository governance contract |
| C2 | Lint | `npm run lint` (oxlint; fails on error-level findings only) | Quality Gate | no rules-of-hooks or other error-level findings; warning baseline reported, not fatal |
| C3 | TypeScript build / typecheck | `npm run typecheck` (= `tsc -b` with a 4 GB Node heap, §10) | Quality Gate (inside `npm run build`) | the app and tooling type-check with the project references |
| C4 | Application build | `npm run build` (= `npm run typecheck` + `vite build` + bundle guard + CSP check) | Quality Gate | the production bundle builds |
| C5 | Bundle guard | `npm run check:bundle` (after a build) | Quality Gate (inside `npm run build`) | initial JavaScript graph within its gzip budget; heavy modules and learning visuals stay lazy |
| C6 | Runner unit suite | `npm --prefix runner test` | Runner security & smoke, every push / PR | gateway, auth, registry, queue, journal, target authority, admission; no Docker |
| C7 | Docker security / smoke tests | `npm --prefix runner run test:docker:security` | Runner security & smoke (after building the images) | real sandboxes: isolation, limits, cleanup, practice end-to-end |
| C8 | Official grading Docker tests | `npm --prefix runner run test:docker:official` | Runner security & smoke | compile once / fresh runtime per case, cross-case isolation, end-to-end through the real API handlers |
| C9 | Mutation tests | harness: `npm --prefix runner run test:load:mutation`; phase-specific campaigns as documented in the phase's design record | Load harness workflow (harness campaign only) | critical invariants are enforced by tests, not by luck; files restored byte-for-byte |
| C10 | Load / certification harness | `npm --prefix runner run test:load`; bounded local qualification `npm --prefix runner run load:qualify:local`; real-Docker load suite `npm --prefix runner run test:docker:load` | Load harness workflow (path-filtered; real-Docker load is manual `workflow_dispatch`) | admission, accounting identity, correctness gates, qualification verdicts; never against production |
| C11 | diff-check | `git diff --check` (and `git diff origin/main --check` before pushing) | not in CI | no trailing whitespace, no conflict markers |
| C12 | Shared-finalization drift | part of C1 (`api/tests/shared-finalization-drift-14a.test.js`) | Quality Gate | the generated CJS matches the TypeScript source; regenerate with `node scripts/build-shared-finalization.mjs` |
| C13 | Route authorization inventory | part of C1 (`api/tests/route-auth-inventory-11a.test.js`) | Quality Gate | no new anonymous route |
| C14 | Repository governance contract | part of C1 (`scripts/repo-governance-contract.test.mjs`) | Quality Gate | `AGENTS.md`, the development documents and the PR template exist and keep their non-negotiable rules |
| C15 | UX visual regression | `node scripts/ux-visual-gate.mjs` with `BASE_DIST` / `HEAD_DIST` (UX-R19b; see the script's header) | UX-R19b visual regression gate (`ux-visual-regression-r19b.yml`, path-filtered: `src/**`, `public/**`, the capture harness, the manifest), one job per viewport and theme (light and dark, UX-R18c2) | no page or scene the UX-R harness captures changes by more than 12 levels per channel unless the PR declares it in `docs/ux-r/visual-changes.json`; no harness check fails on the head only |
| C16 | Projects in real Chromium | each `node scripts/check-project-*-browser-*.mjs` with `PLAYWRIGHT_CORE_DIR` / `AXE_CORE_DIR` / `CHROMIUM_PATH` and `DIST` (see each script's header) | Projects Real Chromium Gate (`projects-browser-g.yml`, path-filtered: the project code and API, the app shell, `src/ui/**`, the browser harness, the checks), one job running every project check (each step runs even after an earlier one failed) | the project tracker's teacher and student journeys (P3, P4, P6, P7, P8, P10, G1, G3) in the production build over the real API: stored documents, keyboard and touch, no sideways scroll, axe without serious or critical violations; `scripts/projects-browser-ci.test.mjs` (part of C1) fails if a project check is not wired into the workflow |
| C17 | Content-Security-Policy of the built page | `npm run check:csp` (after a build; D2) | Quality Gate (inside `npm run build`) | the built `dist/index.html` carries exactly one policy meta, before every script and stylesheet, with no `'unsafe-eval'`, `script-src` limited to `'self'` + the exact hash of every inline script, `object-src 'none'` |
| C18 | Dependency audit | `npm audit --omit=dev --audit-level=high` and the same with `--prefix api` | Dependency audit (`dependency-audit.yml`: PRs that change a dependency manifest, every push to `main`, weekly) | no high or critical advisory in a dependency that ships (web bundle, API); development-only advisories are listed in the job summary |
| C19 | Automata lab in real Chromium | `node scripts/check-automata-lab-browser.mjs` with `PLAYWRIGHT_CORE_DIR` / `CHROMIUM_PATH` (optional `HARNESS_OUT`, `SHOT_DIR`; see the script's header) | Automata Lab Real Chromium Gate (`automata-lab-browser.yml`, path-filtered: the lab and the book's tools, `src/learning/**`, the exam's automaton and machine questions and their review, the exam's presentation, the design tokens (light and dark), the script's own pages, the script, the build's files) | «مختبر الآلات» on a desktop and a phone, built in production mode from its own pages: the lab's machines and runs, the studio in full screen (a real divider drag, real double-clicks, a word run on the drawing, the drawing's size, the medium screens), a book's «صمّم الآلة» activity, the exam's automaton and machine questions, and the question on the exam's paper under every presentation preset and exam theme; the desktop's journey in the light and in the dark look; measured in the page — every drawing's lines at 3:1 on their sheet and its words at 4.5:1, the exam's paper a light island in a dark page, a click under the pointer in a scrolled sheet, no sideways scroll on the phone; `scripts/automata-lab-browser-ci.test.mjs` (part of C1) fails if the workflow stops running the script, is softened, or stops covering a file the script's pages import |

## 2. Required set per change class

`R` = required locally before the handoff and must be green in CI on the exact head. `CI` = not required locally, but the
workflow runs on every PR anyway and must be green. `P` = required when the listed path is touched (the workflow's path
filter then runs it in CI too). `—` = not applicable; say so in the report.

| Change class | C1 tests | C2 lint | C3 tsc | C4 build | C5 bundle | C6 runner unit | C7 docker sec. | C8 docker official | C9 mutation | C10 harness | C11 diff-check |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Documentation only (`docs/**`, `*.md`, PR template) | R | R | R | R | R | CI | CI | CI | — | — | R |
| Frontend (`src/**` excluding shared finalization) | R | R | R | R | R | CI | CI | CI | R for grading / authority / concurrency logic | — | R |
| Shared finalization source (`src/**` compiled to API CJS) | R + regenerate | R | R | R | R | CI | CI | CI | R | — | R |
| API (`api/src/**`) | R | R | R | R | R | CI | CI | R when the official grading path is touched | R for grading / auth / durability / idempotency | — | R |
| Runner gateway or workers (`runner/gateway/**`, `runner/workers/**`) | R | R | R | R | R | R | R (local Docker when available; CI always) | R | R | P (gateway changes trigger the harness workflow) | R |
| Runner deployment material (`runner/deploy/**`) | R | R | R | R | R | R | CI | CI | — unless a preflight / readiness invariant changes | — | R |
| Load / certification harness (`runner/tests/load/**`, `runner/tests/mutation/**`) | R | R | R | R | R | R | CI | CI | R (campaign must be 100 % killed) | R | R |
| CI workflows (`.github/workflows/**`) | R | R | R | R | R | CI | CI | CI | — | P | R + a written justification that no gate was weakened |
| Scripts / tooling (`scripts/**`) | R | R | R | R | R | CI | CI | CI | R when the script is a guard | — | R |

Notes:

- **C15 (UX-R19b)** is required in CI (`P`) for any change that touches `src/**`, `public/**` or the capture harness. A PR whose
  pages change on purpose declares each change (page, viewport, reason) in `docs/ux-r/visual-changes.json`; the gate's artifact holds
  the before, after and diff images for the reviewer.
- **C16 (projects in Chromium)** is required in CI (`P`) for any change that touches the project code, its API, the app shell
  or `src/ui/**`. A new project browser check is added as its own step in `projects-browser-g.yml` (the C1 guard enforces it).
- **C19 (automata lab in Chromium)** is required in CI (`P`) for any change that touches the lab, the book's tools, `src/learning/**`,
  the exam's automaton and machine questions or the design tokens, and locally (`R`) when the change is to the lab, its drawing
  editor or the shared automaton drawing. The path filter follows the script's pages: the C1 guard reads what they import and
  fails when a file is outside the filter.
- **A browser gate's artifact keeps its harness folder (Phase G-CI2).** Every harness writes to a folder whose name starts with
  a dot, and `actions/upload-artifact@v4` leaves hidden paths out unless the step sets `include-hidden-files: true`. Every upload
  of a hidden path sets it; `scripts/workflow-artifacts.test.mjs` (part of C1) fails otherwise.
- A **documentation-only PR does not run Docker manually.** The Runner workflow still builds the images and runs the real
  Docker suites in CI on every PR; its result is reported like any other exact-head result.
- **Production Runner changes must satisfy the existing Runner CI.** A missing Docker daemon or a missing worker image fails
  that workflow; nothing is skipped. When local Docker is unavailable to the agent, the report says so and CI is the proof.
- The mutation column is about **new or changed critical invariants** (security, grading, concurrency, durability,
  authority). Pure refactors with unchanged tests do not need a new campaign but must keep the existing ones green.
- Any new dependency (root, `api/`, `runner/`) is itself a governance change: name it, justify it, and show the lockfile
  diff. Documentation and governance phases add none.
- **Production health probe (D3)** — `production-health.yml` is not a PR check: it runs on a schedule against the live site
  (two read-only GETs, no secret) and its failures notify the owner. A PR that changes the home page shell, the CSP meta or the
  security headers keeps `scripts/production-health-check.mjs` in step (its unit tests are part of C1).
- **Dependabot pull requests (D2)** are ordinary PRs: C1–C5 and C18 must be green on their head and the owner merges them by
  hand. GitHub gives Dependabot runs no repository secrets, so their `Build and Deploy Job` (PR preview) fails unless the owner
  stores the Static Web Apps token as a Dependabot secret; report it as "no preview — job failed (no secret for Dependabot)", not
  as a code failure. A new policy source the app needs (another origin, a worker type) is added in
  `scripts/content-security-policy.ts` with its reason, never by loosening `script-src`.

## 3. Order of operations before the handoff

1. Focused tests for the change (fail-first first, when fixing a defect).
2. `npm test` (full root suite), `npm run lint`, `npm run typecheck`, `npm run build`.
3. Runner suites per the matrix.
4. Mutation campaign per the matrix, in isolation, then `git status` must be clean.
5. `git diff --check`, review the diff adversarially: what would make CI reject it?
6. Commit (normal), push, open or update the PR, wait for every workflow on the exact head.
7. Fetch; if `origin/main` advanced, normal merge and repeat 2–6 on the reconciled head.

## 4. Known timing-sensitive test — none (GovernancePanel.14b root-caused and fixed)

`src/GovernancePanel.14b.test.tsx` used to fail occasionally under CI load: the 409 case ("Unable to find … role alert") and
the assignment-dialog case ("Unable to find role=dialog … تعيين دورة المراجعة", ≈1.7 s). Root cause: a dialog opened through
the panel's `guard()` first renders while `busy` is still true, so its «متابعة» / decision-confirm button is disabled; React
re-enables it with a render scheduled by `setImmediate`, while Testing Library's `findBy*` returns after a `setTimeout(0)`
drain. When the timer ran first, the test clicked the disabled button, the click was dropped and the dialog / alert never
came. Delaying `setImmediate` by 5 ms in a scratch setup file reproduces exactly those two failures every run. The test now
waits until the button is enabled before clicking (`clickEnabled`); no assertion and no timeout changed. The file is no longer
timing-sensitive: a failure there is real (`AGENTS.md` §12). The general policy for a failure an unrelated PR did not cause
is unchanged: not patched inside that PR; one re-run (owner-triggered when the agent lacks permission); a second failure on
the same head is real.

`src/qrLogin/linkedDevices.qr3.test.tsx`, «ending an owner device asks for the authenticator code…», failed once in a loaded
local full run, during 899371 P9 (plan §22.9). The assertion was «expected [ …(4) ] to deeply equal [ …(5) ]»: 4 requests
seen instead of 5. The test then passed in isolation and on the re-run. Root cause: «انتهت جلسة» renders in the same commit
that bumps the list's nonce, and the list refresh (the 5th request) is sent by the `useEffect` that runs after that commit.
The test read the request list as soon as the notice appeared, so it raced that effect. 25 runs under a 4-core CPU load did
not force it, so there is no reproducing run, only the recorded failure. The test now waits for the refreshed list (one device
left) before reading the requests, exactly as its teacher / student sibling already did. No assertion and no timeout changed.
A mutant that drops the refresh after ending a device still fails both tests.

`src/StudentExamPage.attemptPolicy.7a.test.tsx`, «an ordinary submit stays «submitted»; hiding afterwards sends no exit», failed
once on `main` in the Quality Gate after #638 (2026-11-15, attempt 1: «expected [ … ] to have a length of +0 but got 1»), with a
tree byte-identical to the PR head where it had passed; 12 isolated local runs passed, and the owner's re-run passed. Root
cause — a defect of the **page**, not of the test: after a submit the server accepted, the page released `submittingRef` in
`finally` at once, but the strict-exit flag (`strictArmedRef`) was disarmed only by the effect of the next render. A
`visibilitychange → hidden` between the two sent `finalizeIntegrityExit` for an attempt that had just been submitted. The test
hides the page as soon as the server recorded the submit, so it sometimes landed in that window. The server kept the attempt
«submitted» and the student saw the result (observed in the reproduction), so no grade was ever affected; the request was
spurious. Reproduced deterministically, with no wait: the page's last step of a successful submit is `scrollTop()`, and a
microtask queued from it runs after the submit handler finished and before any re-render — the new test «hiding in the instant
a submit succeeded — before the page re-rendered — sends no exit and shows the result» fails on `b452e8e6` 5 runs of 5 with
the same assertion as the CI failure. Fix: the page disarms the flag as soon as the submit's response is in hand
(`StudentExamPage.tsx`, one statement). No existing assertion and no timeout changed. Two pins were added beside it (they pass
on the baseline too): a submit that failed leaves the attempt armed, and hiding while the submit is in flight sends no exit —
the second one because a mutant that removed the `submittingRef` check from the exit guard survived the existing suite.
Mutants: the disarm removed; the disarm moved before the request; the disarm moved to `finally`; the `submittingRef` check
removed — 4 KILLED.

`src/learning/lab/networkBuild.contract.test.ts`, «book 791381 has the seven exercises of m29 …», timed out once on `main` in the
Quality Gate after #815 (2026-12-01, `b4dd9060`, attempt 1: `TestTimeoutError: Test timed out in 5000ms`, the case at 5013 ms), with
a tree byte-identical to the PR head `4667be00` where it had passed (3449 ms for the file). Root cause — the TEST's own work, not
the product: every case called `allBuilds()`, which awaited the 129 module bodies of every registered course ONE AFTER ANOTHER
(`await import()` in a loop), and the first case paid the whole load inside its own 5 s. That load grew with the runner's load
(file 2.8–4.6 s on recent green runs) until it crossed the limit. Reproduced locally under CPU contention (24 busy processes on 4
cores): the unchanged test's first case took 3426–4922 ms in 7 runs and failed once (5038 ms, the same timeout). Fix: the module
bodies are loaded ONCE per file, in parallel (`Promise.all`, which keeps the registry's order the first case pins), in a
`beforeAll` that runs under the default hook timeout (unchanged); every case reads the same list. Under the same contention the
first case takes 3–39 ms and the whole file 0.85–1.44 s (9 runs, all 17 pass). No assertion and no timeout changed. Mutants on
the new loader: only the first course read; the modules returned in another order; the filter keeping no exercise — 3 KILLED; a
module skipped (the last of the list) — SURVIVED, equivalent for today's content (that module holds no «ابنِ الشبكة» exercise,
and the old loop could not see it either).

`src/AppShell.lazyDashboard.8e.test.tsx` (8E-2) failed every local run from 2026-12-23 on `main` `596f3a7d` (and on `53eaf94f`,
where the file, `App.tsx` and `TeacherPlatform.tsx` are the same): «Unable to find an element with the text: جارٍ تحميل لوحة
المتابعة...». The truncated DOM dump showed the top bar's «الرئيسية» button, which read like the welcome page; an instrumented copy
showed the title «لوحة المتابعة» and the PLATFORM's fallback «جارٍ تحميل منصة المعلم...» on screen. It is not a clock, time-zone
or date dependency: the same failure at 12:00 and 12:40 UTC and on another day, under `TZ=UTC` and `TZ=Asia/Jerusalem` (Date pinned
with fake timers). Root cause — the TEST, the mechanism of §11 and §12: since 8E-4, TeacherPlatform is a lazy chunk, and the test
runner loads its module graph on first use, inside the test's `findByText` (default 1 s wait). With the file run alone that load
took 1.1–1.3 s (transform cache warm) to 3 s (cold), and the Dashboard's fallback came 1.1–1.75 s after the click. On CI the
full suite has usually loaded those modules already (494 ms for the test on `main` `596f3a7d`). Proof: a scratch copy that delays
only TeacherPlatform's module by 0, 0.4, 1.2 or 2 s fails 12 of 12 runs with the unchanged test and passes 12 of 12 with the fix.
Fix: the file loads TeacherPlatform and the welcome page once in `beforeAll`; the Dashboard chunk stays gated, and the click now
reaches its fallback in one of two modes: about 22–30 ms, or about 301–305 ms when React's Suspense reveal throttle applies
(independent review: 9 runs, five of 27–30 ms and four of 301–305 ms), a margin of about 0.7 s to the 1 s wait. No assertion, wait or timeout changed; the application code is unchanged. Sweep: the 50 test
files that import `App` or `TeacherPlatform`, with TeacherPlatform delayed 1.5 s, all pass; at 3 s, only `src/AppShell.test.tsx`
«every sidebar destination…» fails, by its 5 s test limit.

Two siblings had the same mechanism under their 5 s test limit (their async waits are already 5 s, `asyncUtilTimeout`):
`src/AppShell.test.tsx` «every sidebar destination…» (six lazy pages; TeacherPlatform alone 4 s cold on the loaded host) and
`src/AppShell.lazyTeacherPlatform.8e.test.tsx` «C student login…» (the StudentPortal chunk, about 2 s cold). Same fix, same
measurement conditions (file alone, transform cache cleared before each run, host load 6–7):

| Test | Unchanged file (3 cold runs) | Fixed file (3 cold runs) | Forced delay of the chunk: 0 / 1.5 / 3 / 4 s, unchanged → fixed (2 runs each) |
|---|---|---|---|
| «every sidebar destination» (TeacherPlatform delayed) | **3/3 fail** `Test timed out in 5000ms` (5012–5017 ms) | pass, 1804–1864 ms | unchanged fails at 3 s and 4 s; fixed passes all (1721–1776 ms) |
| «C student login» (StudentPortal delayed) | pass, 4039–4401 ms | pass, 257–312 ms | unchanged fails at 4 s; fixed passes all (158–213 ms) |

The preloads run in `beforeAll` under the default 10 s hook timeout: 3.35–3.62 s cold on the same host. The first file preloads
TeacherHome, TeacherPlatform, TeacherDashboard, ReportsCenter, ImportQuestionsPanel and LearningMaterialsPage; the second only
StudentPortal — never TeacherPlatform, whose evaluation is what those tests check. If StudentPortal ever evaluated it without
waiting for it (an unawaited import), «B» now fails first by assertion and «C» still fails; with a static import, the preload
waits on the file's gated mock until the 10 s hook limit, «B», «C» and «D» are skipped, and «E»'s `gate.evaluated` assertion
catches it. Product mutants still caught: «التقارير» opening the import page (title assertion); the project catalog read for a
student (C's no-teacher-request assertion); StudentPortal evaluating TeacherPlatform, unawaited (B and C) or statically (E). No
assertion, wait or timeout changed; the lazy Dashboard and StudentPortal frames keep their own tests (`AppShell.lazyDashboard.8e`,
`AppShell.lazyStudentPortal.8e`).

Not fixed here (pre-existing, found by the independent review; a separate follow-up): in `src/AppShell.test.tsx` and
`src/AppShell.lazyTeacherPlatform.8e.test.tsx`, `configure({ asyncUtilTimeout: 5000 })` equals the 5 s test limit, so a query that
never matches ends as `Test timed out in 5000ms` rather than as an assertion error.

`src/bagrutScreens/bagrut.reviews.bgr57.test.tsx`, ««اطلب مراجعة» beside a grade opens the form on it…», failed intermittently under
load: in the Quality Gate of PR #1032 (job 161782989454, run 52308982498, head `fce39662`, which touches no bagrut file) and once in a
loaded local run, always at line 52, `expect(document.activeElement).toBe(paper)`, «expected <summary> to be <select>»; 9 of 9 isolated
runs passed. Root cause — a defect of the **component** (phase T3), not of the test: the card shows «اطلب مراجعة» at once, while
`StudentBagrutReviews` is still reading the student's list of requests. A press in that window opened the box on «جارٍ التحميل…»; the
focus effect, finding no form, focused the box's `<summary>` (its intended fallback), and nothing moved the focus when the form arrived.
A real student on a slow network was left on the summary in the same way. The test presses the button as soon as it appears; under
load the list's in-memory request had not finished by then. Reproduced deterministically: a scratch copy of the unchanged file that
delays only the list's GET by 30 ms or 200 ms fails 9 runs of 9 on `c8fa6d7c` with the CI assertion (the line moves to 54 in the
copy), and the same copy of the fixed file passes 9 runs of 9 (and with no delay). Under a parallel CPU load (4 busy loops, 4 concurrent runs of the file, 4 cores), the unchanged file on `c8fa6d7c` failed
**10 of 100** runs, every one at line 52 with `<summary>`; the fixed head passed **100 of 100**. Fix (`StudentBagrutReviews.tsx`): a
pick made before its form was on screen waits, and the form's first field takes the focus in a layout effect — in the same commit that
shows the form — unless the student moved the focus elsewhere or closed the box meanwhile; decided by default (recommended): the
conservative choice that never takes the focus from where the student put it. The existing test is unchanged and stays strict. New
tests hold the list until after the press: «pressed before the list is read…» fails on `c8fa6d7c` («expected <summary> to be
<select>») and checks, through a mutation record, that the focus is on the field the moment the form is on screen (a passive effect
would leave a window after it, which is how a `useEffect` version fails); «…then the student moves on or closes the box…» pins that
the focus is left where the student put it (it passes on the baseline too). Mutants M56–M61 of `scripts/mutate-bgr57.mjs` (the pick
never waits; the form's arrival not watched; `useEffect` instead of the layout effect; the focus taken from where the student moved
it; closing keeps the waiting pick; the focus taken with no pick waiting) — 6 KILLED. No assertion, wait or timeout changed.

### 4.1 Known capture flake — `studio-home`, the «الموديل» select (visual gate)

The visual gate (`ux-visual-regression-r19b.yml`, `scripts/ux-visual-gate.mjs`) occasionally reports an **undeclared**
`studio-home` change of about 850 pixels on one viewport / theme job. Seen twice in 19 runs after UX-R19b-fix2:
G2 (phone, light, run 40075521642) and the `App.credentialsLeave.s3` fix (tablet, dark, run 40271501859). Both passed on the
job's one re-run.

- **What moves:** only the text «GLM-5.3-Flash — افتراضي» inside the native `<select>` of the builder's AI request card
  (`.model-picker select` in `src/App.css`), drawn exactly 1 px higher or lower. Every other pixel is identical, and shifting the
  image by that 1 px leaves no difference. The direction differed between the two runs.
- **What it is not** (checked when it was investigated):
  - not a code change: the production build is byte-identical across rebuilds and across a second checkout, as CI builds the base;
  - not web-font timing: delaying either font subset or both does not move the text, and the Arabic and Latin subsets have
    identical vertical metrics;
  - not Chrome field trials: Playwright disables them.
- **Likely cause:** the select sits on a fractional page offset and centres its text with fractional metrics, so the glyph
  baseline is rounded either way by Google Chrome stable on some CI runners. It never reproduced with Playwright's Chromium
  (14 local captures, identical).
- **Policy (same as above):**
  - not patched inside unrelated PRs;
  - when the report shows only this text moving by 1 px, one re-run of that job;
  - a second failure on the same head is real, as is any other `studio-home` change.
  - The PR names the job, the run attempt and this section.
- **Not done:** the gate's threshold and rules are unchanged (no tolerance for 1 px text shifts). A CSS change to the select
  was not made either, because it cannot be shown to help while the shift does not reproduce outside CI.

### 4.2 Runner real-Docker content proofs — a «technical» outcome on a loaded CI runner (root cause; one logged retry since RX1)

`runner/tests/docker-official/learning-solve-899371.rtest.js` failed three times in the last 300 runs of «Coding Runner Security &
Smoke Tests», each time on a REFERENCE program and only on attempt 1: `899371-m06` `c06-p-q5` (run 46662255099, PR #816, 2026-12-01),
`899371-m06` `c06-p-q4` (run 46005598613) and `899371-m10` `c10-p-q4` (run 45642955160) — `expected 'complete'`, `actual 'technical'`.
Its siblings in the same jobs failed the same way: a book program's compile ended in `timeout` (`learning-run-899371`, run
45475347264), RF6 compiled to `timeout` (run 46303653581), RF7 saw `timeout` for a memory failure (run 45757871432).

**Mechanism (code).** An official case runs in a new container whose hard wall clock starts at `docker run`: the program's time
limit (2 s here) plus `STARTUP_SLACK_MS` = 10 s for the start-up (`runner/gateway/registry.js`). When the wall clock fires before the
in-sandbox exec marker, `officialStatus` reports `internal-error` — «student code never started» — and `evaluateOfficialCodingRun`
returns `technical / CASE_INTERNAL_ERROR`. Nothing about the program or the hidden tests is involved; the platform treats it as a
technical outcome, never a zero (`AGENTS.md` §10).

**Reproduction (real Docker, the worker images built as CI builds them, the c06-p-q5 reference through `runOfficialSuite`).**
Start-up (from `docker run` to the program's first bytes): ~0.25 s unloaded; under CPU contention (16 and 48 busy processes on 4
cores) at most 0.8 s — CPU is not the cause; under DISK write load (4 writers looping `dd … conv=fsync`) 6.1–7.7 s, and with 8
writers **10.8 s: cases became `internal-error`** and the compile sandbox itself failed — the very pattern of the CI failures. Root
cause: disk stalls on the shared runner delay container start-up past the 10 s allowance.

**What was done.** The proofs' assertion message now names the cause (`runner/tests/docker-official/why-not-complete.js`: the
evaluation's code, the compile status, each case's status and time, the suite's wall clock, and that an internal-error is an
infrastructure outcome); before, it was only the question id (`c06-p-q5`). No timeout and no assertion changed; the allowance is
the production Runner's own setting, and widening it is the owner's decision with a Runner deployment, not a way to get green.
Policy unchanged: one re-run of the failed job; a second failure on the same head is investigated with the message above.

**RX1 — one logged retry of an infrastructure outcome (owner request «عالج مشكلة اختبار Docker المتقطع»).** The failures kept
coming, each time on an unrelated head and on a different case:
- `3a19a084` (`main`): `899371-m02`;
- `bed725fb` (#855): D4-b, where a hidden case on the per-input path read `timeout`;
- `e286229a` (#856): `899371-m04` `c04-h-q9`, `CASE_INTERNAL_ERROR`.

Each passed on a re-run of the job.

- **Reproduction, in a cloud container with real Docker and the csharp worker image built from `runner/workers`.** Eight writers
  looped `dd … conv=fsync` for 30 s, starting 8 s into `899371-m04`.
  - Container start-up rose from 0.33–0.42 s idle to 19.7–22.6 s.
  - On `main` `8997c66f` the module failed 3 runs of 3 with the CI message: `c04-h-q7 — not complete: technical
    CASE_INTERNAL_ERROR; … #2 internal-error, #3 internal-error, #4 internal-error …`.
  - On the RX1 head it passed 3 runs of 3, each with one printed retry.
- **The fix (tests only).** `runner/tests/docker-official/infra-retry.js` runs an outcome ONCE more, and only when it may be the
  infrastructure's:
  - an official evaluation `technical` (a case's sandbox never reached the program, or the suite came back incomplete);
  - a compile sandbox that failed;
  - a practice-path `timeout` or `internal-error` (that path has no exec marker, so a stalled start-up reads as a time-out — the
    D4-b failure);
  - a route's 503 `EXECUTION_FAILED` / `EXECUTION_UNAVAILABLE` on a check expected to pass;
  - a reference program's case `timeout` on the official path (see the finding below).

  A verdict is never retried: wrong output, a compile error, a known-wrong program that passes. A second outcome stands, whatever it
  is. At most 3 retries per test file, so an infrastructure that keeps failing still fails. Every retry is printed with the first
  outcome's cause, so CI shows it.

  `learning-solve-899371`, `coding-lab-899371` and `learning-run-899371` use the helper. Its rules are pinned without Docker by
  `runner/tests/unit/infra-retry.rtest.js`. No timeout, allowance or assertion of the proofs changed, and no Runner code changed.
- **Finding for the owner (not changed here).** In the reproduction, two cases of a reference program that ends in 60–280 ms came
  back on the OFFICIAL path as `timeout 2004 ms`.
  - The program's time starts at the exec marker, before the .NET runtime has loaded its own files, so a disk stall after the marker
    is counted as the program's time.
  - In official grading such a case is a failed case, not a technical outcome. It does not become a zero, but it can cost a correct
    answer marks because of the infrastructure (`AGENTS.md` §10, grading safety).
  - Changing where the program's time starts, or the allowance, is a Runner change with a deployment: the owner's decision.

**OT1 — an official time-out is the program's only on a healthy host (owner request «عالج مشكلة تجاوز الوقت في التصحيح الرسمي»).**
The finding above, fixed in the Runner (`runner/gateway/sandbox.js` `runOfficialSuite`); the time limit, the allowance and where
the program's time starts are unchanged.
- **Confirmation.** A case whose status is `timeout` runs ONCE more in a brand-new sandbox, and that observation replaces the
  first: a program that completes within its limit once cannot have looped, and an infrastructure stall cannot make a program
  finish. At most `OFFICIAL_TIMEOUT_CONFIRMATIONS` = 3 per suite (`runner/gateway/registry.js`), so a program that loops on
  every case costs at most three extra runs. Nothing but a time-out is ever re-run.
- **Stall evidence.** The gateway measures each runtime's start-up, from `docker run` to the exec marker (0.3–0.4 s idle, at most
  0.8 s under CPU contention, 6–22 s under the disk stall above). A time-out that stands, observed on a container whose start-up
  exceeded `OFFICIAL_STALL_STARTUP_MS` = 3000 ms, is reported as `internal-error`: the API's technical `CASE_INTERNAL_ERROR`
  (retry, recovery or teacher review), never a failed case. A slow start-up alone changes nothing: a case that completes stands.
- **Unchanged.** The case evidence keys sent to the API (no start-up time leaves the Runner), every other status, the API. The
  official job's hard wall (`officialJobWallMs`) adds one case allowance per possible confirmation, so a confirmation never
  turns a suite into `SUITE_TIMEOUT`; it stays capped at `OFFICIAL_JOB_MAX_MS`.
- **Evidence.** `runner/tests/unit/official-timeout-ot1.rtest.js` (OT1-1…7, fake Docker CLI). Fail-first on `main` `a9e5b7b8`:
  OT1-1, -2, -3, -5 and -7 fail; OT1-4 and OT1-6 pass there (pins).
- **Real Docker (the csharp worker image).** A correct C# answer, 12 cases (60–70 ms each idle), through `runOfficialSuite`, with
  eight `dd … conv=fsync` writers for 30 s from 2 s in, three runs on each side:
  - `main` `a9e5b7b8`: 3 of 3 runs gave the correct answer failed cases, `timeout` ~2005 ms (2, 5 and 2 cases);
  - the OT1 head: 0 of 3. The stalled cases came back `internal-error` (technical), every other case `success` (up to 1169 ms).
- **Mutations** (`runner/gateway/sandbox.js`, `official.js`; files restored by SHA-256), all KILLED by OT1-1…7: no confirmation;
  the confirmation's evidence ignored; no stall rule; the stall comparison inverted; no budget; start-up never measured; the stall
  rule on every status; non-time-outs re-run; the job wall without confirmations; start-up measured from the wrong origin.
- **Deployment.** The live Runner VM gets this only with the owner's written authorization (`AGENTS.md` §11, tier 5).

## 5. Phase G-CI2 — browser-gate artifacts

**The defect.** Six browser gates uploaded their harness folder without `include-hidden-files: true`: L8, U1, 21a2, 21b, 21c and
21d. The upload step only warned «No files were found», and no artifact was created. The L8 gate's red run `39982297641`, for
example, left no artifact, so there was no record or screenshot to look at. G-CI found the same fault in its own gate and fixed
it there.

**The fix.** Each of the six upload steps sets `include-hidden-files: true`. So does the UX-R19b visual gate, whose step names
its files inside `.harness-visual/`. That gate's upload already worked; the setting keeps one rule for every gate and changes
nothing it uploads. No step, job, trigger, threshold or test changed.

**The guard.** `scripts/workflow-artifacts.test.mjs` reads every workflow and fails when an upload step names a hidden path
without the setting.
- **Fail-first:** on `main` `38db902e` it lists the 7 steps.
- **Mutation:** dropping the setting from L8 or from the visual gate, setting it to `false` on U1, or dropping it from 21d is
  killed in each case. The workflows were restored by SHA-256.

## 6. What is intentionally not in this matrix

- Browser-driven visual checks (`browser-harness/`, `scripts/check-code-editor-browser.mjs`) are phase-specific evidence
  requested by the owner, not a standing gate.
- Production smoke checks are **read-only** and performed by the owner after a merge; an agent performs one only when the
  phase instruction asks and never with write operations.
- The scheduled recovery sweep workflow is an operational job, not validation.

## 7. QA round 2, phase 4c — four stale browser checks and the worktree exclude

Baseline `5f4e6cb2`. The QA round 2 run of every browser check found four that no longer matched the product they certify. Each was
brought back to what it certifies, never loosened:

- `check-builder-overlay-browser.mjs`, `check-shared-confirm-browser-21e1.mjs`: their stylesheet-fidelity check requires the harness to
  load every App stylesheet whose rules name the builder's menus or dialogs. Since UX-R6 `assignments-pro.css` does (touch targets
  scoped to `.eb-assignments`, which never reach the builder), so both harnesses now load it after `shell.css`, in App's order. The
  fidelity rule is unchanged.
- `check-exam-focus-ring-browser-21e0-rf1.mjs`: the canonical platform ring outside the exam was a hard-coded `rgb(37, 99, 235)`, the
  pre-UX-R17 blue. The check now resolves the colour from the production `--eb-primary` token on the page, asserts it is an opaque
  colour different from every preset primary, and still requires the outside ring to be exactly `2px solid` that colour.
- `check-review-fix1-browser-21e1s2.mjs`: the teacher now lands on the dashboard and the builder opens on the Exam Studio home (21F.7).
  The check reaches the builder from the sidebar (the drawer on phone and zoomed layouts), switches to «الواجهة الكلاسيكية» (the classic
  builder it certifies), and continues through «الامتحانات المحفوظة» as before; its measurements are unchanged.
- Vitest (`vite.config.ts`): `test.exclude` = Vitest's defaults plus `**/.claude/worktrees/**`, so an agent's scratch git worktree is
  never collected as a second, stale copy of the suite (it was, during QA round 2). Proof: a failing test planted in
  `.claude/worktrees/qa-probe/` fails the run with the baseline config and is not collected with this one.

## 8. `App.credentialsLeave.s3` — a lazy-dialog reveal raced the default wait (fixed at the root)

During QA round 2 phase 4c, one full local run failed `src/App.credentialsLeave.s3.test.tsx` («another page or the logout asks…»)
with `no leave confirm`; it passed in isolation and on the re-run. Root cause: the App's confirmations use `useDeferredConfirm`,
whose dialog is a lazy chunk prefetched only when the browser is idle after sign-in. The test navigates right after sign-in, so the
leave guard's confirm rendered the lazy dialog on demand; it suspends once and React reveals it only after its Suspense throttle
(~300 ms), which under a fully loaded parallel run outlived the default 1 s `waitFor`. Proof: delaying only that lazy loader
(`lazyWithRetry` key `shared-confirm-dialog`) by 3 s makes the old test fail at the same step every time.

Fix: the test gives the App the eager `useConfirm` (identical contract and return shape, see `src/ui/useDeferredConfirm.tsx`), so
the guard's dialog renders in the same commit. No assertion and no timeout changed; the lazy path keeps its own tests
(`App.sharedConfirm.21e1`, `App.confirmPrefetch.21e1s2`, `deferredConfirmPrefetched.21e1s2`). The test still fails when the guard
never asks, or when «البقاء في الصفحة» leaves anyway (both planted and caught). It is not added to §4: it is no longer timing-sensitive.

## 9. SmartSim real-browser fixture — a Chromium start that never became ready (P9-B2)

**What was seen.** Run 41858886186 (#541), Quality Gate, attempt 1:
- `api/tests/smartsim-browser-16b-a-rf.test.js` failed with «Chromium did not start» after the fixture's 30 s. The output was four
  `dbus/bus.cc:405 Failed to connect to the bus` lines, 15:37:18 → :23 → :25.
- At job end the runner had to kill what the fixture left behind: «Terminate orphan process: pid (5606) (chrome)», plus a `cat`
  child and two crashpad handlers.
- The owner's re-run (attempt 2) passed.

**What it is not** (each checked locally against the same Chromium, start-up 130–1,120 ms in every case):
- not D-Bus blocking the start: an invalid `DBUS_SESSION_BUS_ADDRESS`, and a bus that accepts the connection and never answers;
- not CPU starvation alone: three busy processes per core.

The slow start did **not** reproduce. Its cause is not proven, so no browser flag was added on speculation.

**What was proven and fixed** (`api/tests/fixtures/smartsim-browser.js`; fail-first on `29e80a3f` in
`api/tests/smartsim-browser-startup-p9b2.test.js`, with a fake browser that never gets ready):
- **The leak.** A start that times out used to leave the browser, its helper children and its profile running. The baseline test
  reads `{ browser: true, helper: true, … }`. My four baseline runs also left four profiles in `/tmp`.
  - Chromium now runs in its own process group. A failed start (or a failed DevTools connection) kills the whole group and removes
    the profile.
  - `close()` also kills the group.
- **A second readiness signal.** Besides the «DevTools listening on» stderr line, the fixture now accepts the `DevToolsActivePort`
  file Chrome writes into its profile, whichever comes first. This is hardening: it is not proven to be the cause.
- **Diagnostics.** A failed start now reports:
  - the budget and the elapsed time;
  - whether the process is still running;
  - whether `DevToolsActivePort` exists;
  - the load average and free memory;
  - Chrome's last output.

  A recurrence can then be classified: a browser that never got ready, or ready without any signal reaching the fixture.

**Not done:** the start budget stays 30 s (a test pins it), and nothing is retried. `scripts/mutate-p9b2.mjs`: 6/6 KILLED.

**Policy if it recurs:** the same as §4.
- Record the run and the new diagnostic line, re-run the job once, and treat a second failure on the same head as real.
- If the diagnostics show `DevToolsActivePort: present` with no stderr line, the second signal should have caught it, so that is a
  defect in the fixture.
- If they show `absent` with the process running, the browser itself did not get ready. Then compare the load figures before
  changing anything.

## 10. The typecheck names its Node heap (`npm run typecheck`)

**The defect.** `tsc -b` over the project references needs about as much memory as Node's default old-space limit, so it
aborted now and then with exit 134 («JavaScript heap out of memory») and **no type error**. A build that dies this way fails the
Quality Gate, and the visual and access gates that build the app, for a reason no change caused.

**Measured on `main` `84574ff4`** (Node 22.23.4, TypeScript 6.0.3, `tsc -b --force`; default limit 2096 MB by
`v8.getHeapStatistics().heap_size_limit`):

| Heap limit | Result |
|---|---|
| 1800 MB | exit 134, «Ineffective mark-compacts near heap limit» |
| 1950 MB | exit 134, «Reached heap limit» |
| 2048 MB | exit 0 |
| 2096 MB (default) | exit 0 in 4 of 4 runs |
| 6144 MB, `--extendedDiagnostics` | exit 0; 793,558 types, «Memory used» 2,567,470 K |

- The default limit is less than 146 MB (7 %) above a limit that always aborts. Every phase that adds types narrows it.
- Seen in practice before this fix: on two later branches of the reports series (about 5,000 and 6,000 more types than
  `main` then) the default-heap typecheck aborted in 1 of 4 forced runs each, and passed every time with a 4 GB heap.

**The fix.** `package.json` only:
- `typecheck` = `node --max-old-space-size=4096 node_modules/typescript/bin/tsc -b`: the same compiler, the same project
  references, the same errors; only Node's limit is named. 4096 MB is about twice the default and 1.6 times the memory
  measured with a relaxed heap; a GitHub-hosted runner has more than that.
- `build` starts with `npm run typecheck` in place of the bare `tsc -b`. Every workflow that builds the app calls
  `npm run build`, so no workflow changed.

No step, job, trigger, threshold or rule changed, and nothing is skipped: a type error still fails the build.

**The guard.** `scripts/typecheck-heap.test.mjs` (part of C1) reads `package.json` and fails when the typecheck loses its heap
setting or drops below 4096 MB, when the build goes back to a bare `tsc`, or when another script calls the compiler directly.
- **Fail-first:** on `84574ff4` its five tests fail (the first: «package.json has no `typecheck` script»).
- **Mutation:** seven mutants of `package.json`, one at a time, each killed: the heap setting dropped, lowered to 2048 MB, the
  build back to a bare `tsc -b`, the typecheck a bare `tsc -b`, the typecheck step dropped from the build, another script
  calling the compiler directly, `-b` dropped. `package.json` restored by SHA-256.

**Three existing pins were updated**, because they quote the build script word for word (as D2 and P5-C did when they appended
their gates): `src/ciQualityGate.11a.test.ts`, `src/AppShell.lazyStudentPortal.8e.test.tsx`,
`src/AppShell.lazyTeacherPlatform.8e.test.tsx`. Each still requires the typecheck as the first build step and every guard after
it; `ciQualityGate` now also pins what the typecheck step is.

**Not done.**
- `AGENTS.md` §12 and §14 still name `npx tsc -b`: the contract is the owner's to edit. That command still type-checks, at the
  default heap; `npm run typecheck` is the form that does not abort.
- The amount of types was not reduced (no `skipLibCheck` change, no project split): that would be a different, larger change.
- If the typecheck ever aborts at 4096 MB, that is a new finding (measure as above), not a reason to raise the number silently.

## 11. `networkTopology2.20c` authoring — cold lazy modules inside a timed test (fixed at the root)

**The failure.** The Quality Gate on `main` `a37fd35b` (run 50813622826, attempt 1) failed one test of 24,729:
`src/questionTypes/networkTopology2.20c.test.tsx` › «adds every device kind and a cable…», `Test timed out in 5000ms` (5052 ms).
The owner's re-run of the same commit passed (attempt 2, 1574 ms). The same test took 1170–1631 ms on four earlier Quality Gate
runs. In an independent reviewer's local four-worker full run, both authoring tests of the file failed instead with «Unable to
find role="dialog" and name "إضافة سؤال"», and passed when re-run alone.

**Root cause.** The authoring path opens three lazy modules: the add-question palette (`src/questionTypes/QuestionTypePalette`),
the smartSim editor (`editors/SmartSimEditor`) and the networkTopology@2 editor (`src/networkTopology2/Net2Editor`). The test
runner transforms a lazily imported module graph on first use, inside whichever test reaches it first. Here that is the first
authoring test. On a quiet host the cost is small: the independent review measured 12–53 ms per module, about 70–120 ms for the
three, under a tenth of the test. When the shared transformer is slow, the cost has no bound:
- a late palette misses `findByRole`'s default 1 s wait (the local failure);
- late editors push the test past its 5 s limit (the CI failure).

That a slow transformer is what happened on CI is an inference, not a proof. The forced delay below shows the mechanism is enough to
produce both symptoms, and the failing CI log fits it: the same file's student tests took 180–369 ms and the second authoring test
1192 ms, so the runner was not slow in general.

The first authoring test also opens the dialog more slowly than the second (485 ms against 124 ms in the author's run; 360–430 ms
on `main` and 360–400 ms with the fix in the review's). That gap is the dialog's first execution, not a transformation, and the
preload does not remove it (see «What is left»).

**Proof (forced delay).** A scratch copy of the test delays each of the three modules by `vi.mock(…, async o => { await delay;
return o(); })`, as a slow transformer would:

| Delay per module | Test file on `main` | Fixed test file |
|---|---|---|
| 0 | passes, 1.10 s | passes, 1.11 s |
| 0.4 s | passes, 1.96 s | passes, 1.07 s |
| 1.2 s | fails: «Unable to find role="dialog" … إضافة سؤال» | passes, 1.10 s |
| 2 s, without the two editor preloads | — | fails: `Test timed out in 5000ms` (5086 ms) |

Each preload is needed. Without the palette's at 1.2 s, the dialog failure returns. Without either editor's at 2 s, the test
takes 3.1 s; without both, it times out.

**The fix.** The test file only. The authoring `describe` loads the three modules once in `beforeAll`, as
`composite.20d`, `functionGraphFailFirst.21a2` and `autosave.21f8` already do. Every test now waits for React, never for the
transformer. The lazy boundaries still load through `React.lazy`. No assertion, wait or timeout changed. The application code is
unchanged.

**What is left.**
- **Quiet host:** the preload does not make the file measurably faster (review, three runs each: `main` 1122–1215 ms, fixed
  1196–1241 ms). The first authoring test is still about 0.35 s slower than the second: the dialog's first execution, its 32 type
  cards rendered for the first time, which scales with CPU like the rest of the test.
- **Heavy CPU contention:** the fix removes the transformer's share, not the test's own work. In the review, with the whole run
  pinned to one core next to four busy loops on a host already loaded by other jobs, `main`'s file failed one run of four
  (`Test timed out in 5000ms`, 5163 ms; the other runs 4540–4904 ms). The fixed file passed four of four at 3897–4650 ms, which is
  78–93 % of the limit. An earlier run of the author's, under a lighter load, stayed at 4.0–4.6 s on `main`. So the test keeps a
  margin, not an immunity, on a starved machine.
- **A fourth lazy module:** the path also starts loading the version-1 `NetworkTopologyEditor` (the default smartSim plugin), which
  is not preloaded. Delaying it by 2–4 s changed nothing, because Suspense moves on to the version-2 editor.
- **If it fails again:** treat the failure as real (`AGENTS.md` §12). Measure where the test's time goes; never widen its timeout.

## 12. `simulatorToEditor.csb4` and `AppEvaluationFinish.9g` — two UI tests that timed out under host load (fixed at the root)

**The failures.** Both tests passed alone and on re-runs, and failed in full local runs on a host loaded by parallel jobs:
- `src/learning/activities/simulatorToEditor.csb4.test.tsx` › «the two books: 22 + 152 + 68 + 15 simulators…» took 5348 ms and
  5061 ms in two runs. It took 4.6–4.9 s alone on a loaded host.
- `src/AppEvaluationFinish.9g.test.tsx` › «G3/G5…», the first test of the file, took 5013 ms in one run and timed out in another
  (5027 ms). In that second run, the seven other tests of the file failed right after it, all within 30 ms, with «Unable to fire a
  "change" event - please provide a DOM element» at the first line of `login()`.

The two tests have three different causes.

**Cause 1: `csb4` — one test did the work of 257 tests.** The test renders every simulator of the two books (22 + 152 + 68 + 15). It
presses each simulator's «افتح في محرر C#» and asks the server's index about the place handed. Each simulator is a real render,
about 10 ms in this environment. On a quiet host the test took 2441–2495 ms (4 runs), half of its 5 s, and it grew with the load
and with the books' content.

A CPU profile of one run of the test (2.6 s) shows no slow path in the product. Self time by source:
- happy-dom: 1.1 s;
- React's development build: 0.84 s;
- garbage collection: 0.45 s;
- the simulators' own code (`src/learning/activities/ds.ts`, the trace view, the drawing) and the server's index: about 0.15 s.

Timed apart in another run, Testing Library's role queries took 0.45 s of the test; most of that is happy-dom time counted above.

**Cause 2: `9g` — cold lazy modules inside the first test.** This is the cause of §11. The first test of the file pays for the App's
lazy pages: `src/teacher/TeacherHome.tsx`, `src/TeacherPlatform.tsx` (813 ms by itself), `src/TeacherDashboard.tsx`,
`src/ui/ConfirmDialog.tsx` and `src/projects/ProjectTracker.tsx`. Their loads together took about 1.2 s. In an instrumented run on a quiet host the test
took 1951 ms; the same steps, repeated right after it in the same file, took 642 ms.

**Cause 3: `9g` — a timed-out test ran on into the next tests.** Vitest aborts a test's signal when the test times out. It cannot
stop the test's code. The file's `settle()` waits 120 ms inside `act(async …)`. If the time ran out during that wait, the act scope
stayed open while the next tests started. React commits only when the outermost act scope closes, so the next test's
`render(<App />)` was never committed. The login field was missing, which gives the error above. The same chain held for every test
that started inside those 120 ms.

Reproduced on `main` `57f7303e` with a scratch copy whose first `settle()` waits 6 s instead of 120 ms: **8 of 8 tests failed**, the
first by timeout and the seven others in 1–2 ms with the same error. The same injection on the fixed file: the first test fails, and
the other **7 pass**.

**The fixes.** Test files only. No assertion, wait or timeout changed, and the application code is unchanged.
- **`csb4`.** The test is split into one test per kind and module (32 tests). Each test runs the same loop with the same two
  assertions, so the largest test now renders 28 simulators. A first test keeps the counts (22, 152, 68 and 15). It also proves that
  the split covers each of the 257 simulators exactly once.
- **`9g`, the lazy modules.** The five modules are loaded once, in a `beforeAll`, as in §11. The lazy boundaries still load through
  `React.lazy`.
- **`9g`, the isolation.** Each test step is bound to the test that started it (`ownStep`). This covers `settle()` and every
  `waitFor` / `findBy*`, through Testing Library's `asyncWrapper`. When the test's signal aborts, the step in flight rejects at once.
  Its act scope closes, and the timed-out test stops there. It can no longer click on the next test's page. A step of a test that
  has not timed out is unchanged.

  A new test pins this behaviour without a real timeout: it uses its own controller in place of the test's signal. Mutants on the
  binding: `settle` without it; the waits without it; no abort listener; the signal never captured; a step started after the abort
  still running. All 5 KILLED. Mutants on the `csb4` split: one simulator per module dropped; a whole kind dropped; the server
  asked about the wrong book. All 3 KILLED. Two product mutants were also KILLED by the split tests: the server refusing a lab's
  place, and a traced solution handing no place.

**Measurements.** Each condition: 4 runs of the two files together, under the shared lock. Contention is N CPU-burning processes
(`node -e 'for(;;){}'`) on the 4-core host, beside the run.

| Condition | `9g` «G3/G5» on `main` | `9g` «G3/G5» fixed | «the two books» on `main` | Fixed: largest of the 32 tests (sum of the 32) |
|---|---|---|---|---|
| no burner | 2384–2401 ms (first run 3999), 4/4 pass | 895–918 ms, 4/4 pass | 2441–2495 ms, 4/4 pass | 241–253 ms (2341–2539 ms), all pass |
| 3 burners | 3664–4906 ms, 4/4 pass | 1193–1464 ms, 4/4 pass | **4/4 fail**: `Test timed out in 5000ms` (5322–6216 ms) | 310–390 ms (3117–3435 ms), all pass |
| 7 burners | **4/4 fail**: `Test timed out in 5000ms` (5040–5089 ms) | 1672–2048 ms, 4/4 pass | **4/4 fail** (9722–11784 ms) | 536–596 ms (5296–6495 ms), all pass |

With the fix, every run passed: 56 of 56 tests in each of the 12 runs.

**What is left.**
- **`9g`: a margin, not an immunity.** «G3/G5» is no longer an outlier: it takes as long as «G6» (943–1020 ms on a quiet host).
  Every test of the file is still a whole App flow of about 0.5–1.1 s. On a host about five times slower than the 7-burner case,
  any of them could reach 5 s.
- **`csb4`: the total work is unchanged.** Under 7 burners, the 257 renders take 5.3–6.5 s in all, which a single test could no
  longer hold. The split bounds each test by one module's simulators. A module that grows past a few hundred simulators would bring
  the problem back to that test.
- **If either fails again:** treat the failure as real (`AGENTS.md` §12). Measure where the test's time goes, as above. Never widen
  its timeout, add a retry or skip it.
