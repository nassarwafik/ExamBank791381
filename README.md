# ExamBank 791381

Arabic, right-to-left exam and training platform for a communication-networks course. A **platform owner** runs the Owner
Console: teacher accounts, each teacher's access, schools, courses, the exam library and the decisions about legacy data.
**Teachers** each manage their own classes, students, assignments and exams, projects, messages and learning materials, within
the access the owner gave them. **Students** take exams, read and practise course content, follow their progress, and use the
app on phones as an installable PWA.

This README is for operators and developers. It contains no secret values; every variable below is configured in the
hosting environment, never in the repository.

## Architecture

| Layer | What it is | Where |
|---|---|---|
| Frontend | React 19 + TypeScript + Vite single-page app, RTL-first | `src/` |
| API | Azure Functions v4 (Node 22, CommonJS), one module per HTTP route | `api/src/functions/`, shared logic in `api/src/lib/` |
| Storage | Azure Blob Storage, JSON documents | containers `bank` (platform data), `assets` (images), `raw` (imports) |
| Hosting | Azure Static Web Apps (static `dist/` + managed API) | `.github/workflows/`, `public/staticwebapp.config.json` |
| PWA | network-first navigations, offline page, Web Push notifications, install flows | `public/sw.js`, `public/manifest.webmanifest`, `src/pwa/` |
| Owner Console | the platform owner's console (`#/owner`), owner session with TOTP step-up | `src/owner/`, `api/src/functions/owner-*.js`, `api/src/lib/identity/` |
| Access control | capabilities, presets, revisions, the access mode (legacy / observe / enforce), teacher tenancy | `api/src/lib/access/`, `api/src/lib/teacher-tenancy.js` |

Platform documents are flat JSON blobs, for example `platform/users/<id>.json`, `platform/classes/<id>.json`,
`platform/assignments/<id>.json` and `platform/submissions/<assignmentId>/<studentId>.json`. Contended writes use
ETag compare-and-swap (`mutateJsonWithRetry` in `api/src/lib/platform-storage.js`); attempt writes also take a
per-assignment blob lease (`api/src/lib/assignment-lock.js`).

The service worker never caches app code or API responses. It only answers failed navigations with `offline.html`
and shows push notifications.

## Platform owner, teachers and access (Tadris+)

The design record is `docs/enterprise-three-tier-p0-blueprint.md`, and the owner's decisions are in its §19.

- **Identity.**
  - The owner is created once, through a one-time, create-only bootstrap (`docs/enterprise-owner-identity-p1a.md`). There is no
    default owner and no default password.
  - Teachers have personal accounts: an invitation, their own password, and a session that a suspension or a password reset
    revokes from the next request.
  - The shared-password workspace is imported once into the account `t_legacy` (`docs/enterprise-legacy-import-p2b.md`).
- **Access.**
  - Every teacher route declares the capability it needs (`api/src/lib/access/route-capabilities.js`).
  - The owner gives each teacher a preset and, optionally, single capabilities and resources (courses, dashboard widgets, games,
    appearance). Each change is an immutable revision with a history and a rollback.
  - The **access mode** decides whether this is applied:
    - `legacy`: nothing is checked;
    - `observe`: what would be refused is recorded, and nothing is blocked;
    - `enforce`: the server refuses everything outside the teacher's access.
  - The owner switches the mode from the console, following `docs/operations-access-enforcement.md`.
  - Access fails closed: an unreadable mode or revision, or a storage error, is a refusal or 503, never access. Hiding a tool in the
    app is presentation only; the API refuses.
- **Tenancy.** A teacher reads and changes only their own classes and students, and what follows them: assignments, submissions,
  messages, projects.
  - Data from before tenancy has no owner. It follows `LEGACY_DATA_OWNER`, or stays shared, until the owner decides each class in
    «البيانات القديمة» (`docs/enterprise-legacy-ownership-p9a.md`).
  - Nothing is assigned automatically.
- **Protected content.** Answer keys, library items, learning modules and protected images are served only by the API. Images use
  short-lived signed URLs; nothing protected is in the static assets.
- **Audit.**
  - Teacher actions go to `platform/audit/`, and owner actions to `platform/owner-audit/`.
  - Records are kept at least 400 days and never deleted automatically (`docs/operations-audit-retention.md`).
- **Evidence.**
  - The 15 acceptance tests and their tests: `docs/enterprise-certification-p9b1.md`.
  - The security review: `docs/enterprise-security-review-p9b3.md`.

## Local development

Requirements: Node.js 22.12 or newer, npm.

```bash
npm ci                 # frontend dependencies
npm ci --prefix api    # API dependencies
npm run dev            # Vite dev server for the frontend
```

There is no Vite proxy for `/api`. To run the UI against a local API, use the Azure Functions Core Tools
(`npm start --prefix api`, which runs `func start`) with a local `api/local.settings.json` holding the variables below
(the file is git-ignored), behind the Azure Static Web Apps CLI. The test suite exercises API handlers in-process with
an in-memory blob container, so most work needs neither.

## Commands

| Purpose | Command |
|---|---|
| Full test suite (frontend + API, Vitest) | `npm test` |
| Typecheck (`tsc -b` with a 4 GB Node heap) | `npm run typecheck` |
| Production build: typecheck, Vite build, bundle guard | `npm run build` |
| Bundle guard only (after a build) | `npm run check:bundle` |
| Lint (oxlint; fails on any error, or when the warnings exceed the number recorded in the script) | `npm run lint` |

The bundle guard (`scripts/check-bundle-budget.mjs`) fails the build when the initial JavaScript graph exceeds its
gzip budget, when a heavy module leaks into the initial graph, or when learning visuals stop being lazy.

## Deployment

`.github/workflows/azure-static-web-apps-white-grass-0ce642c10.yml`:

1. **Quality Gate** (every push to `main` and every pull request): `npm ci` for app and API, `npm test`,
   `npm run build`, `npm run lint`. It never receives the deployment secret.
2. **Build and Deploy** runs only after the gate passes. Pull requests deploy to a preview environment; `main`
   deploys to production.
3. Closing a pull request removes its preview environment.

Deployment secret: `AZURE_STATIC_WEB_APPS_API_TOKEN_WHITE_GRASS_0CE642C10` (GitHub Actions secret).

`public/staticwebapp.config.json` serves `sw.js` and the manifest with `Cache-Control: no-cache`, so a new
deployment is picked up on the next launch.

## Environment variables (API)

Configured as application settings of the Static Web App's managed API. Derived from the code in `api/src`.

### Storage

| Variable | Status | Purpose |
|---|---|---|
| `AZURE_STORAGE_CONNECTION_STRING` | **required** | Blob Storage account holding the `bank`, `assets` and `raw` containers |

### Authentication and security

| Variable | Status | Purpose |
|---|---|---|
| `BUILDER_USER_CODE` | production-recommended | The teacher's login code. When set, login requires an exact match. |
| `BUILDER_PASSWORD` | **required** (or the fallback) | The teacher's shared password (single-password mode, `BUILDER_USERS` absent). Tadris+ P2-B (D6): it stops signing teachers in once a platform owner exists; the owner then imports that workspace into a personal teacher account. See `docs/enterprise-legacy-import-p2b.md` |
| `BUILDER_SESSION_SECRET` | **required** (or the fallback) | HMAC root for teacher session tokens (8 h lifetime) |
| `STUDENT_SESSION_SECRET` | production-recommended | HMAC root for student session tokens (12 h lifetime); falls back to `BUILDER_SESSION_SECRET` |
| `BUILDER_SESSION_VERSION` | optional, default `1` | Bump to revoke every teacher session at once |
| `BANK_SETUP_KEY` | fallback-compatible only | Legacy fallback for the three secrets above and for the number-conversion preview key |
| `TEACHER_DISPLAY_NAME` | optional | Display name used until the teacher sets one in their profile |
| `OWNER_BOOTSTRAP_TOKEN_SHA256` | temporary, owner setup only | SHA-256 (hex) of the one-time owner bootstrap token printed by `node scripts/owner-bootstrap-token.mjs` on the owner's computer. Remove after the owner account exists (the route stays closed anyway). See `docs/enterprise-owner-identity-p1a.md` |
| `OWNER_BOOTSTRAP_EXPIRES_AT` | temporary, owner setup only | ISO-8601 end of the bootstrap window, at most 24 h ahead |
| `OWNER_SESSION_SECRET` | production-recommended | HMAC root for platform-owner sessions (2 h) and the owner's sealed TOTP secret; falls back to `BUILDER_SESSION_SECRET`, then `BANK_SETUP_KEY`. Rotating it requires the owner to re-enrol TOTP with a recovery code |
| `LEGACY_DATA_OWNER` | optional (multi-user mode) | The `BUILDER_USERS` key of the teacher who owns data created before teacher tenancy (Phase 21G.0). Unset: that data stays shared by every teacher. See `docs/enterprise-assignments-21g-plan.md` §3 |

Fallback chains, exactly as the code resolves them:

| Secret | Resolution order |
|---|---|
| Teacher signing | `BUILDER_SESSION_SECRET`, then `BANK_SETUP_KEY` |
| Student signing | `STUDENT_SESSION_SECRET`, then `BUILDER_SESSION_SECRET`, then `BANK_SETUP_KEY` |
| Teacher password | `BUILDER_PASSWORD`, then `BANK_SETUP_KEY` |
| Owner signing / secret box | `OWNER_SESSION_SECRET`, then `BUILDER_SESSION_SECRET`, then `BANK_SETUP_KEY` |

**Recommended production configuration:** set `BUILDER_PASSWORD`, `BUILDER_SESSION_SECRET` and
`STUDENT_SESSION_SECRET` to three different strong random values. With only `BANK_SETUP_KEY`, one value is both the
teacher password and the root of every session signature.

To check which configuration is live, call `GET /api/health` after a deployment and search the API logs for the
event `auth.secret_configuration`. It is written once per process, only when a dedicated secret is missing, and
contains only status words per chain: `dedicated`, `shared-teacher-secret`, `fallback` or `missing`. It never
contains a value. The health response itself never includes it.

Student sessions are also revoked server-side: every student route re-loads the student and rejects the token when
the account is inactive, archived, or its `authVersion` changed (for example after a password reset). Login is
throttled per client and per identifier.

### Web Push (student message notifications)

| Variable | Status | Purpose |
|---|---|---|
| `WEB_PUSH_VAPID_PUBLIC_KEY` | optional (all three together) | VAPID public key, base64url, 65 bytes |
| `WEB_PUSH_VAPID_PRIVATE_KEY` | optional (all three together) | VAPID private key, base64url, 32 bytes |
| `WEB_PUSH_VAPID_SUBJECT` | optional (all three together) | `mailto:` address or `https://` URL |

If any of the three is missing or malformed, push is reported as unavailable and the app simply does not offer it.
A key pair can be generated with the `web-push` CLI (`generate-vapid-keys`). After a key rotation, a student's
existing subscription is detected as stale and the notifications card offers a one-click repair.

### AI providers (optional)

Used by AI-assisted teacher features (exam generation and interpretation, question actions, imports, quality
fixes and analytics advice) and by the student assistant (`docs/enterprise-assistant-route-h73.md` §13, through the
quality-fix client). When a provider key is missing, only the feature that needs it returns an error.

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY`, `OPENAI_MODEL` | OpenAI client; the model has a code default |
| `ZAI_API_KEY`, `ZAI_BASE_URL`, `ZAI_MODEL` | Z.ai (OpenAI-compatible) client; URL and model have code defaults |
| `QWEN_API_KEY`, `QWEN_BASE_URL`, `QWEN_MODEL`, `QWEN_PLUS_MODEL` | Qwen (OpenAI-compatible) client; URL and models have code defaults |

The student assistant's cost cap (owner decision H7-ق4). Without both prices the assistant answers 503 and never calls the
provider: the cost could not be computed.

| Variable | Purpose |
|---|---|
| `ASSISTANT_PRICE_INPUT_USD_PER_MTOK`, `ASSISTANT_PRICE_OUTPUT_USD_PER_MTOK` | required, each above zero: the current provider's price in US dollars per million input / output tokens. **Do not set them in production before H7-3b-2 is merged**: without them every request is refused (503), which is the assistant's off switch until then |
| `ASSISTANT_MONTHLY_CAP_USD` | the platform-wide monthly cap in US dollars (default 20); reached, the assistant closes until the next month |

### Diagnostics

| Variable | Status | Purpose |
|---|---|---|
| `APP_VERSION` or `BUILD_VERSION` | optional | Short version token echoed by `/api/health` when it matches `[A-Za-z0-9._+-]{1,64}` |

The frontend reads no runtime environment variables.

## Operational warnings

- **Never commit secrets.** `local.settings.json` and `*.env` files are git-ignored; keep it that way.
- **Changing a signing secret logs everyone out** of that role. Bumping `BUILDER_SESSION_VERSION` logs out the teacher only.
- **Removing `BANK_SETUP_KEY`** while a dedicated variable is unset breaks login. Set the dedicated variables first,
  deploy, confirm no `auth.secret_configuration` warning, then remove the fallback.
- **Teacher tenancy and the access mode.**
  - Each teacher sees only their own data (`api/src/lib/teacher-tenancy.js`).
  - Enforcing access is the owner's switch in the console, never a deployment setting. Read `docs/operations-access-enforcement.md`
    before using it, and switch back to observe at any time.
- **Public routes.** Only `builder-login`, `platform-login` and `health` answer without a session; `question-image`
  requires a short-lived signed URL. `api/tests/route-auth-inventory-11a.test.js` fails CI if any other route
  answers an anonymous request.
- **Storage growth.** Some dashboards list every assignment document; keep an eye on latency as history grows.
- **Content-Security-Policy.** The built `index.html` carries a strict policy (`scripts/content-security-policy.ts`, checked
  by `npm run check:csp`); static security headers are in `public/staticwebapp.config.json`. A new external origin the app
  needs is added there with its reason (`docs/enterprise-security-headers-d2.md`).
- **Dependencies.** Dependabot opens weekly update PRs; `dependency-audit.yml` fails on high / critical advisories in shipped
  dependencies.
- **AI rate limits.** Every AI route has a per-teacher budget (`api/src/lib/ai-rate-limit.js`; 429 with `Retry-After` when it
  runs out); a new AI route registered without one fails `api/tests/ai-rate-limit-d3.test.js`.
- **Monitoring.** Browser errors and CSP violations of signed-in sessions reach the API logs (content-free); `production-health.yml`
  probes the live site every 30 minutes; alert rules to turn on are in `docs/operations-monitoring.md`.
- **Assignment notifications.** New assignments, extensions, reminders and released results are pushed to students' devices
  (generic text); an hourly signed sweep reminds students 24 hours before their deadline once its key is configured
  (`docs/enterprise-breakdown-push-d4.md` §4).
- **Exam printing.** The builder's tools menu prints the exam as a student paper or as a separate answer key (save as PDF);
  interactive questions print their prompt with a note (`docs/enterprise-print-late-d5.md` §1).
- **Late submissions.** Optional per assignment: a late window after each student's due date with a fixed percentage deduction,
  waivable per attempt by the teacher; off by default (`docs/enterprise-print-late-d5.md` §2).
- **Backups.** Blob soft delete, versioning and point-in-time restore are settings the owner turns on in Azure; the
  procedure, the restore steps and a drill are in `docs/operations-backup-restore.md`.
- **Rollback.** A bad web release is rolled back by a normal revert PR that the owner merges (no force push, no other deploy path);
  the decision, the storage-shape check, verification and the preview drill are in `docs/operations-web-rollback.md`.
- **Bagruti+ with real data.** Nothing exists in production until the owner creates the first layer. The gate before real data,
  the restore drill for its documents, one class for two weeks without Excel, the stop criteria and the production measure of a
  layer's report are in `docs/operations-bagrut-pilot.md` (owner, coordinator and homeroom teacher only; never an agent).

## Change workflow

The binding operating contract for every contributor and coding agent is the root `AGENTS.md`
(roles and review protocol: `docs/development/agentic-development-workflow.md`; required checks per change class:
`docs/development/validation-matrix.md`; PR body skeleton: `.github/pull_request_template.md`). In short, every change
ships as one phase on its own branch and one pull request:

1. Verify `origin/main` is at the expected SHA and the tree is clean before branching.
2. Implement, then run `npm test`, `npm run typecheck`, `npm run build` and `npm run lint` locally.
3. Open the pull request with the first line `⛔ DO NOT MERGE — INDEPENDENT REVIEW REQUIRED`.
4. Wait for the Quality Gate on the exact head commit, then an independent review.
5. Merge only on explicit approval, as a standard merge commit pinned to the reviewed head SHA. Never auto-merge.
6. After merge, confirm the push CI and a read-only production smoke check.

## Where things live

| Area | Location |
|---|---|
| App shell and routing between pages | `src/App.tsx` |
| Login page and session check screens | `src/signin/LoginPage.tsx` |
| Student entry | `src/session/StudentEntry.tsx` |
| Exam builder page (setup zone, open flat exam) | `src/flatExam/TeacherBuilderPage.tsx`, `src/flatExam/BuilderSetup.tsx`, `src/flatExam/FlatExamView.tsx` |
| Exam request (analysis, filters, availability, creation) | `src/flatExam/useExamRequest.ts` |
| Flat exam editor (questions, versions, marks, saving, repair, export) | `src/flatExam/useLegacyExamEditor.ts`, `src/flatExam/examEdits.ts` |
| Saved exams and templates (lists and actions) | `src/flatExam/useSavedExams.ts`, `src/flatExam/useExamTemplates.ts` |
| Question bank tools (exam import, batch classification) | `api/src/functions/import-html-exam.js`, `api/src/functions/classify-bank-batch.js`, `api/src/lib/bank-import/`, `api/src/lib/bank-classify/` |
| Boundaries of these folders, and how to undo each step | `docs/component-boundaries.md` |
| Session: sign-in, stored-session check, authenticated requests, sign-out | `src/session/useTeacherSession.ts` |
| Teacher workspace: students, assignments, dashboard | `src/TeacherPlatform.tsx`, `src/TeacherDashboard.tsx`, `src/students/`, `src/assignments/` |
| Teacher Today Hub | `src/teacher/` |
| Student portal and exam taking | `src/StudentPortal.tsx`, `src/StudentExamPage.tsx`, `src/student/` |
| Projects and project evaluation | `src/projects/`, `api/src/lib/project-tracker/` |
| Reports and CSV export | `src/reports/` (`csv.ts` is the one CSV encoder, with the formula-injection guard) |
| Exam bank | `src/bank/`, `api/src/functions/bank-*.js` |
| Learning content, Reader, visuals | `src/learning/` |
| Messages and notifications | `src/messages/`, `src/notifications/`, `api/src/lib/message-*.js`, `api/src/lib/notification-center.js` |
| PWA: install, push, service worker | `src/pwa/`, `public/sw.js` |
| Auth | `api/src/lib/builder-auth.js`, `api/src/lib/student-auth.js`, `api/src/lib/login-throttle.js` |
| Owner Console and identity | `src/owner/`, `api/src/functions/owner-*.js`, `api/src/lib/identity/` |
| Access control and tenancy | `api/src/lib/access/`, `api/src/lib/teacher-tenancy.js`, `src/shell/teacherAccess*.ts` |
| Legacy data decisions (ledger) | `api/src/lib/migrations/legacy-ownership.js`, `src/owner/OwnerLegacyClasses.tsx` |
| Observability (structured logs, request ids) | `api/src/lib/observability.js` |
| Design tokens and shell styles | `src/design-tokens.css`, `src/shell.css`, `src/ui/` |
| Further documentation | `docs/` |
