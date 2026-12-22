# Monitoring and alerts — runbook (D3)

What the platform reports by itself, and the alert rules the **repository owner** turns on. Agents never change Azure settings
(`AGENTS.md` §2, §11). Every Azure step below is the owner's.

## 1. What already reports (no setup)

| Signal | Where | What it tells you |
|---|---|---|
| **Production health probe** | GitHub → Actions → *Production health* (`production-health.yml`, scheduled every 30 min; it actually runs far less often, see section 6) | The API answers `/api/health`; the home page is served with the app shell, the Content-Security-Policy and the security headers. A failed run means the site is down, or a deployment lost the policy or headers. |
| **API request events** | API logs: one JSON line per request (`http.request.completed` / `http.request.failed`, with `route`, `status`, `durationMs`, `requestId`) | Errors and slow routes. Every response carries `X-Request-ID`, so a teacher's error report can be matched to its log line. |
| **Client errors** | API logs: `client.error` (kind `runtime` / `rejection` / `render` / `chunk`) | A crash in a teacher's or student's browser. Each event has the error class, the code location in the bundle, the UI area (`app`, `exam-question`, `global`) and the build id. It never contains a message, a stack, a URL query, an answer or a name. |
| **CSP violations** | API logs: `client.csp_violation` | The browser blocked something under the D2 policy (`directive`, `blocked` origin or keyword). After a deployment this means a feature needs a policy source, or something tried to inject a script. |
| **AI throttling** | API logs: `ai.rate_limited`, `ai.rate_limit.unavailable` | A teacher session hit an AI budget (`reason` = the policy), or AI was refused because the limiter's storage failed. |

**Getting notified of a failed probe:** in GitHub → your avatar → **Settings → Notifications → Actions**, choose
**"Notify me for failed workflows only"** (email and/or web). GitHub notifies the user who last changed the schedule in the
workflow file.

## 2. Turn on Application Insights (once)

The API's JSON lines go to the Functions host log. To keep, search and alert on them:

1. Azure Portal → the **Static Web App** → **Settings → Application Insights** → **Enable** → create a new Application
   Insights resource (same region) → **Save**. If your plan does not offer it on the Static Web App, use the linked Functions
   resource the same way.
2. Wait about 10 minutes, then in the Application Insights resource → **Logs** run:

```kusto
traces
| where timestamp > ago(1h)
| extend e = parse_json(message)
| summarize count() by tostring(e.event)
| order by count_ desc
```

You should see `http.request.completed` and, after you open the site, the other events.

## 3. Alert rules (Application Insights → Alerts → Create → Alert rule → Custom log search)

Create one **action group** first (Alerts → Action groups → Create): an email to the owner. Then one rule per row. Use a
5-minute evaluation frequency unless the row says otherwise.

| Rule | Query (the `where` part; `traces \| extend e = parse_json(message)` before it) | Fire when |
|---|---|---|
| API failures | `\| where tostring(e.event) == "http.request.failed"` | count > 5 in 15 min |
| Client error spike | `\| where tostring(e.event) == "client.error" \| summarize users = dcount(tostring(e.userref))` | users > 5 in 15 min |
| A deployment broke the policy | `\| where tostring(e.event) == "client.csp_violation"` | count > 0 in 1 h (every 15 min) |
| AI abuse or a runaway loop | `\| where tostring(e.event) == "ai.rate_limited"` | count > 10 in 1 h |
| AI limiter storage failing | `\| where tostring(e.event) == "ai.rate_limit.unavailable"` | count > 0 in 15 min |

**Availability test:** see section 8. It gives the options, what each costs, and the owner's step-by-step guide. The GitHub
probe is scheduled every 30 minutes, but its measured cadence is hours (section 6).

## 4. Useful queries

**Which client errors, where, since the last deployment:**

```kusto
traces
| where timestamp > ago(1d)
| extend e = parse_json(message)
| where tostring(e.event) == "client.error"
| summarize reports = count(), users = dcount(tostring(e.userref)) by kind = tostring(e.kind), errorName = tostring(e.errorName),
    location = tostring(e.location), area = tostring(e.area), build = tostring(e.build)
| order by users desc
```

`location` is in the minified bundle (`/assets/<chunk>-<hash>.js:line:col`). Build locally from the same commit to map it
to source.

**Slowest API routes today:**

```kusto
traces
| where timestamp > ago(1d)
| extend e = parse_json(message)
| where tostring(e.event) startswith "http.request."
| summarize p95 = percentile(todouble(e.durationMs), 95), failures = countif(toint(e.status) >= 500), requests = count() by route = tostring(e.route)
| order by p95 desc
```

**One request a teacher reported** (they can read `X-Request-ID` from the error code shown on screen):

```kusto
traces | extend e = parse_json(message) | where tostring(e.requestId) == "<id>"
```

## 5. Privacy

The events carry pseudonymous references (`userref`, a truncated SHA-256), never names, answers, prompts, tokens or messages.
That is enforced by the API's redaction (`api/src/lib/observability.js`) and by the client report allowlists
(`api/src/functions/client-error-report.js`). Application Insights retention is the owner's choice (default 90 days).

## 6. Measured cadence of the scheduled workflows (O1)

Two workflows run on a GitHub Actions schedule. GitHub does not guarantee that schedule: "The `schedule` event can be delayed
during periods of high loads of GitHub Actions workflow runs. High load times include the start of every hour. If the load is
sufficiently high enough, some queued jobs may be dropped" ([GitHub Docs, events that trigger workflows → `schedule`][gh-schedule],
read 2026-12-22). The measurements below show how far the real cadence is from the schedule in this repository.

**Method.** Read only: the GitHub REST API lists the runs of each workflow with `event=schedule` created inside a 7-day window.
The expected count is the window length divided by the scheduled interval. A gap is the time between two consecutive scheduled runs.
Manual runs (`workflow_dispatch`) are not counted. Nothing is triggered, re-run or edited.

**Command** (from a clone of the repository, with the GitHub CLI signed in; it only reads; change `FROM` and `TO`):

```bash
FROM=2026-12-15T05:51:00Z TO=2026-12-22T05:51:00Z
for WF in production-health.yml:30 coding-grading-recovery.yml:10; do
  gh api --paginate "repos/{owner}/{repo}/actions/workflows/${WF%%:*}/runs?event=schedule&created=$FROM..$TO&per_page=100" \
    --jq '.workflow_runs[] | [.created_at, .conclusion] | @tsv' |
  node -e '
    const [wf, every, from, to] = process.argv.slice(1);
    const rows = require("fs").readFileSync(0, "utf8").trim().split("\n").filter(Boolean).map(l => l.split("\t")).sort();
    const t = rows.map(r => Date.parse(r[0]));
    const gaps = t.slice(1).map((x, i) => (x - t[i]) / 36e5).sort((a, b) => a - b);
    const mid = gaps.length / 2, median = gaps.length % 2 ? gaps[Math.floor(mid)] : (gaps[mid - 1] + gaps[mid]) / 2;
    const failed = rows.filter(r => r[1] !== "success").length;
    console.log(wf, "runs", rows.length, "of about", (Date.parse(to) - Date.parse(from)) / 6e4 / every,
      "| not successful", failed, "| median gap h", median.toFixed(1), "| largest gap h", Math.max(...gaps).toFixed(1));
  ' "${WF%%:*}" "${WF##*:}" "$FROM" "$TO"
done
```

**Results.**

| Workflow | Schedule | Window (UTC) | Runs / expected | Successful | Median gap | Largest gap between runs |
|---|---|---|---|---|---|---|
| Production health (`production-health.yml`) | `13,43 * * * *` (every 30 min) | 2026-12-15 05:51 → 2026-12-22 05:51 | 28 / 336 (8 %) | 28 | 5.3 h | 17.8 h |
| Production health | same | 2026-12-15 11:41 → 2026-12-22 11:41 | 28 / 336 (8 %) | 28 | 5.3 h | 10.8 h (plus 17.5 h with no run at the start of the window) |
| Coding Grading Recovery (`coding-grading-recovery.yml`) | `7,17,27,37,47,57 * * * *` (every 10 min) | 2026-12-15 05:51 → 2026-12-22 05:51 | 29 / 1008 (3 %) | 29 | 5.0 h | 17.4 h |
| Coding Grading Recovery | same | 2026-12-15 11:41 → 2026-12-22 11:41 | 30 / 1008 (3 %) | 30 | 5.1 h | 17.4 h |

The first window is the one in the quality scorecard (`docs/development/quality-scorecard-g.md`, OP-08 and OP-11). The scorecard
gives the recovery median as 5.1 h. The command above gives 5.0 h (5.02 h) for that window; the difference comes from the median
method and is under 0.1 h. Every run that did happen succeeded: the problem is how often they run, not that they fail.

**What a missed run means.**

- *Production health*: a missed run is a missed check, not an alert. An outage that starts after a run is noticed only at the
  next run that happens: at the measured cadence that is typically hours later, and up to about 18 hours. Section 8 adds an
  external probe on a fixed interval for this reason (decision 16).
- *Coding Grading Recovery*: a missed run delays the automatic recovery of a coding answer whose grading chain was interrupted.
  It never produces a zero or a wrong mark (section 7).

Re-measure **once a month** with the command (new `FROM`/`TO`) and add a row to the table above in a documentation pull request.

[gh-schedule]: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows

## 7. Coding grading recovery at the measured cadence — runbook (decision 15)

**Owner decision 15 (2026-12-22):** accept the actual cadence of the recovery sweep and document it. No workflow change. The
teacher's bulk retry is the fallback. Re-measure monthly (section 6).

**Changing the sweep needs the owner's written authorisation.** `AGENTS.md` §11: "do not edit [`coding-grading-recovery.yml`'s]
schedule, URL or key handling without owner authorization". The same applies to its secret, its repository variable and the
sweep limits in `api/src/lib/coding/grading-recovery.js`. An agent never triggers or re-runs the workflow.

### 7.1 What the sweep is for

A coding answer is normally graded **without the sweep**: the API dispatches it to the Runner right after the attempt is
committed, and applies the Runner's signed callback. The sweep only repairs an interrupted chain: the function host stopped
between the commit and the dispatch, the Runner was down, or a callback was lost. Then the target stays `pending`, `dispatched`
or `retryable` until a sweep or a teacher retry dispatches it again.

### 7.2 Real capacity

Limits per sweep run (`SWEEP_LIMITS` in `api/src/lib/coding/grading-recovery.js`): at most 200 submission files scanned (pages of
100), 12 dispatches, 4 in flight, a 25-second deadline, one sweep at a time (a 3-minute lease).

| | Runs per day | Re-dispatches per day (× 12) | Submission files scanned per day (× 200) |
|---|---|---|---|
| As scheduled (every 10 min) | 144 | about 1,728 | about 28,800 |
| As measured (29–30 runs in 7 days) | about 4.1–4.3 | about 50 (49.7–51.4) | about 830–860 (829–857) |

These are maximum capacities, not the number of dispatches that actually happened. Two consequences:

- **One full pass is slow.** The sweep walks *every* file under `platform/submissions/` with a durable cursor, 200 per run. A
  full pass over N files needs at least N / 200 runs. For example, 2,000 files need 10 runs: about 100 minutes as scheduled,
  about 2.4 days at the measured cadence. A stuck answer waits until the cursor reaches it.
- **Retries are spaced by the runs, not the policy.** The policy re-dispatches a `pending` target after 2 minutes, a
  `dispatched` target after 30 minutes without a result, and a `retryable` target after 5, 10, 20, 40, then 60 minutes, at most
  8 automatic times. At the measured cadence the time between runs (median about 5 hours) dominates. After 8 automatic attempts
  the target is flagged *exhausted*: it stays open for the teacher, never a zero.

**Effect on marks: delay only.** A target that is not complete keeps the answer open. Technical-pending results are left out of
averages (scorecard GR-10). No zero, no wrong mark, no lost answer. A repeated or late callback never changes a mark already
applied.

### 7.3 How a teacher notices a stuck coding result

In the assignment's gradebook, the coding summary card shows counts:

- `قيد التصحيح` (in grading): pending (not yet dispatched) for less than 10 minutes, or dispatched less than 30 minutes ago;
- `بحاجة لإعادة محاولة` (needs a retry): retryable, dispatched more than 30 minutes ago without a result, or pending without a
  dispatch for 10 minutes or more (Phase R1, owner decision 2026-12-22);
- `متأخر` (delayed): automatic recovery exhausted;
- each student's row carries a badge, for example `التصحيح البرمجي جارٍ` or `إعادة المحاولة جارية`.

The server classifies every target (`overdueTarget` and `codingGradingStatus`, `api/src/lib/coding/official-grading.js:83-91`,
`:322-333`); the gradebook only shows its counts. A student sees the answer as still being graded (or delayed), never as zero.

**Rule of thumb:** a coding result normally completes within minutes of submission. If `بحاجة لإعادة محاولة` or `متأخر` is
above zero, the button `إعادة محاولة التصحيح البرمجي` is shown: use it (7.4). Once the gradebook is reloaded, it is shown for
every stuck target, a never-dispatched one included, at most 10 minutes (pending) or 30 minutes (dispatched) after the target
stopped moving. Two more conditions apply: the teacher holds the grading capability (`assignments.grading.grade`), and the
assignment is not archived.

The row badge may still read `التصحيح البرمجي جارٍ` for a target the card counts under `بحاجة لإعادة محاولة`. This was already
so for a target dispatched more than 30 minutes ago; aligning the badge is left for an owner decision.

If the retries keep failing (the Runner is down), or `قيد التصحيح` stays above zero for more than an hour with no button:

1. for C# and Python answers on a desktop computer, use the teacher's on-device grading, `صحّح جميع الطلاب على جهازي` (7.4);
2. for other languages, or when that is not possible, ask the owner for a manual dispatch of the recovery workflow (7.4).

### 7.4 Bulk retry (the fallback)

In the gradebook of the assignment: **`إعادة محاولة التصحيح البرمجي`**. It calls `POST /api/coding/bulk-retry` with
`{ "assignmentId": ... }`.

- Who: a teacher with the grading capability (`assignments.grading.grade`) for that class. The server checks it; hiding the
  button is presentation only. The button is not shown on an archived assignment.
- What one click does: at most 100 submission files read, 12 targets re-dispatched, 4 in flight, a 20-second deadline. The same
  revision and job are re-sent (the Runner deduplicates). It never re-grades a completed answer and never decides a mark.
- If more remains, the notice says so (`أعد تنفيذ الإجراء لمتابعتها`). Click again until it reports nothing left; the server
  keeps the place between clicks. A target retried less than 2 minutes ago is skipped, and two clicks at once get
  `BULK_RETRY_BUSY`. Both are normal.
- **Which targets one click re-sends:** retryable ones, dispatched ones with no result for more than 30 minutes, and `pending` ones
  never dispatched for 10 minutes or more (`bulkEligible`, `api/src/lib/coding/grading-recovery.js:450-459`). This is the same
  rule, per target, as the gradebook's `بحاجة لإعادة محاولة` and `متأخر`, down to the 10-minute boundary. A target saved or
  dispatched more recently is left to the normal dispatch, so the button never races it.
- **Where the click and the card can differ (all of these predate R1):**
  - the click also re-sends targets of students moved out of the class, which the card does not count;
  - the card counts a corrupt target (no job id or revision), which the click skips;
  - the click skips a target retried less than 2 minutes ago (the cooldown below);
  - one click handles at most 12 targets and 100 submission files, so a large backlog needs several clicks.
- **Gap closed (Phase R1, owner decision 2026-12-22).** O1 found that the button was hidden when the only open targets were
  never-dispatched `pending` ones (the host stopped between saving the attempt and dispatching it), although the API accepted
  them. The server now counts such a target as stale once it has waited 10 minutes (`STUCK_PENDING_MS`, `overdueTarget`,
  `api/src/lib/coding/official-grading.js:83-91`), so the button appears (`needsCodingRetry`, `src/assignments/codingRecovery.ts:9-11`;
  `src/assignments/Gradebook.tsx:115`). The age is read from the target's server-set `updatedAt`. Grading, marks and the server's
  authority are unchanged. Design record: `docs/enterprise-coding-assessment-17d-a.md` §24.

The two ways out below remain for retries that keep failing, for example while the Runner is down.

**Teacher's way out for C# and Python: `صحّح جميع الطلاب على جهازي`.** The gradebook shows this button whenever any coding target
is open, `pending` included (`assignmentCodingOpen`, `src/assignments/codingRecovery.ts:31-33`; `src/assignments/Gradebook.tsx:116`).
The server accepts `pending`, `dispatched` and `retryable` targets for it (`ACTIVE_STATES`, `api/src/lib/coding/official-grading.js:68`,
used at `api/src/lib/coding/device-grading.js:61`). Limits:

- C# and Python answers only (`DEVICE_LANGUAGES`, `api/src/lib/coding/device-grading.js:51-52`);
- on a desktop computer only (`isDesktopViewport`, `src/assignments/Gradebook.tsx:77`, `:116`);
- the device reports raw evidence and the API decides the mark (`AGENTS.md` §1, §10).

**Owner's way out for any language: a manual dispatch of the recovery workflow.** GitHub → Actions → *Coding Grading Recovery*
→ **Run workflow**. This is the owner's action, never an agent's. What it does:

- **It changes no configuration:** not the schedule, the URL, the key or the limits.
- **It acts on production data.** It re-sends due `pending`, stale `dispatched` and `retryable` targets to the Runner, and flags
  targets whose automatic attempts are used up as *exhausted*.
- **It never re-grades or zeroes anything.**
  - It re-sends the **same** revision with the **same** deterministic job id and grading key, and the Runner deduplicates them
    (`api/src/lib/coding/grading-recovery.js:9-10`).
  - Each re-send is first claimed with a compare-and-set on the submission. A teacher retry, a callback or an override that
    lands in between wins (`:14-17`, `:140`).
  - Complete targets are never touched (`:13`, `:62`).
  - A repeated callback never changes a mark already applied (`AGENTS.md` §10).
- **One run is not one full pass.** Each run continues from the durable cursor over **all** submission files and advances it
  by at most 200 files (`SWEEP_LIMITS`, `:33`). It can stop sooner, at 12 re-dispatches or 25 seconds. The cursor then stays
  before the page it did not finish, so the next run resumes there (`:200-239`; `:233`).
- **Repeat the dispatch until the stuck count clears, or until the run's summary shows `cycleCompleted: true`** (7.5). A full
  pass needs about N / 200 runs for N submission files: about 10 runs for 2,000 files. Wait for each run to finish: two at
  once are serialised (one gets `SWEEP_BUSY`).

### 7.5 What the owner can read

- GitHub → Actions → *Coding Grading Recovery*: each run prints aggregate counts (`scanned`, `dispatched`, `retryable`,
  `exhausted`, `stoppedBy`, `cycleCompleted`). `stoppedBy: "scan-budget"` means the pass is not finished. `cycleCompleted: true`
  means it reached the end of the submissions.
- With Application Insights on (section 2), the same counts are in the log:

```kusto
traces
| where timestamp > ago(7d)
| extend e = parse_json(message)
| where tostring(e.event) in ("coding.autoGrade.recovery.completed", "coding.autoGrade.bulkRetry")
| project timestamp, event = tostring(e.event), scanned = toint(e.scanned), dispatched = toint(e.dispatched),
    exhausted = toint(e.exhausted), stoppedBy = tostring(e.stoppedBy), cycleCompleted = tobool(e.cycleCompleted)
| order by timestamp desc
```

### 7.6 Monthly re-measure

1. Run the command in section 6 for the last 7 days.
2. Add a row to the table in section 6.
3. If the median gap grows well beyond the 5-hour baseline, or teachers report stuck coding results, raise it with the owner.
   Any change to the schedule, the scheduler or the limits is a new phase, with the owner's written authorisation.

## 8. External availability probe — options and the owner's guide (decision 16)

**Owner decision 16 (2026-12-22):** add an external, fixed-interval availability probe of `/api/health` and the home page, from a
monitoring tool already available in the Azure subscription, configured **by the owner**. `production-health.yml` stays as it is:
it also checks the Content-Security-Policy and the security headers, which an availability test does not.

Agents never configure Azure (`AGENTS.md` §2, §11). Every step below is the owner's.

> ### Owner's choice (2026-12-22): the cheapest paid probe
>
> The research below showed that every probe option not being retired is billed. An Application Insights *standard* availability
> test is charged per test execution, with no free allowance. The only free kind, the classic URL ping test, is deprecated, and
> existing ping tests are removed on 30 September 2028. Azure Static Web Apps has no built-in availability probe.
>
> On **2026-12-22**, through the question window, the owner chose the recommended option: **the cheapest paid probe**. This is the
> owner's acceptance of a small paid probe, an **explicit exception, granted by the owner, to the earlier "no new paid service"
> condition** of decision 16. The exception covers this setup only:
>
> - **one** Application Insights *standard* availability test of **`/api/health` only**: the home page's shell, policy and headers
>   stay with the GitHub probe (`production-health.yml`);
> - **one** test location, every **10 or 15 minutes**, retries on;
> - an **email** alert to the owner through an action group (free at this volume: 8.2);
> - about **USD 1.5–3 a month** (8.2). That range holds **only in the regions listed in 8.2**: East US, East US 2, West US 2,
>   West US 3, North Europe, West Europe, UAE North and Qatar Central. Some regions cost more at a 10-minute interval: West India
>   about USD 3.02, Japan East 3.18, UAE Central 3.77, Brazil South 4.38, Brazil Southeast about 5.04. **Pick a region from
>   that list, or re-check the cost before configuring** (open point 2 below);
> - configured **by the owner** with the steps in 8.5. The owner checks the actual cost in Cost Management after the first day
>   (8.5, step 7).
>
> **Open points the owner checks while configuring** (8.5, step 1):
>
> 1. whether a workspace-based Application Insights resource already exists (section 2), or must be created, with its Log
>    Analytics workspace. Creating one adds a resource with no fixed fee; its data is billed per GB after a free allowance;
> 2. the region of that resource, which sets the price per execution [M4], [M6] and where results are stored;
> 3. the assumption that each location's request is one billed execution (8.2), confirmed in Cost Management after the first day.
>
> Anything beyond this setup (more locations, a shorter interval, a second test for the home page, SMS) is a new cost that needs
> the owner's own decision. The other options in 8.2 and the fallback in 8.6 stay documented as alternatives.

### 8.1 Sources (official Microsoft documentation, read 2026-12-22)

| Ref | Page | Last updated | Used for |
|---|---|---|---|
| [M1] | [Application Insights availability tests][ms-availability] | 2026-09-28 | Test types, settings, alerts, URL ping retirement |
| [M2] | [Monitor availability with URL ping tests (previous versions)][ms-ping] | 2024-07-16 | Classic test steps (the retirement date on this page is out of date) |
| [M3] | [Azure Monitor pricing][ms-pricing] | — | "Standard web tests: per scheduled test execution"; "Ping web tests: Free"; 10 metric alert time series and 1,000 emails a month free; first 5 GB of logs a month per billing account free. The page hides amounts, so prices come from [M4]. |
| [M4] | [Azure Retail Prices REST API][ms-retail-api] (`https://prices.azure.com/api/retail/prices`) | 2026-01-06 | Retail USD prices per meter and region |
| [M5] | [Azure Monitor cost and usage][ms-cost-usage] | 2026-09-22 | "There's a cost for standard web tests"; Activity log alerting has no charge |
| [M6] | [Azure Monitor billing meter names][ms-cost-meters] | 2026-11-18 | Meter `Standard Web Test Execution` (regional) |
| [M7] | [Monitor Azure Static Web Apps][ms-swa-monitor] | 2026-03-25 | Static Web Apps monitoring is Application Insights, with its own pricing |
| [M8] | [`Microsoft.Insights/webtests` template reference][ms-webtests-arm] | 2026-07-20 | One location is valid; frequency is in seconds (default 300) |
| [M9] | [Availability monitoring common issues FAQ][ms-availability-faq] | 2026-01-15 | A disabled test may run once more |

### 8.2 Options compared

| Option | What it is | Cost | Needs | Status |
|---|---|---|---|---|
| **A. Standard availability test** (**chosen 2026-12-22**, the cheapest setup below) | Application Insights → Availability → *Add Standard test*. One HTTPS request per interval from each chosen location, with retries, status and content checks, and TLS certificate checks [M1]. | **Billed per test execution** [M3], [M5]. Retail price per execution [M4]: **USD 0.0005** (East US, East US 2, West US 2, West US 3, the lowest), USD 0.0006 (North Europe), USD 0.000645 (West Europe, UAE North, Qatar Central and most of Europe), up to USD 0.00115 (Brazil Southeast). The meter is regional [M6]. | A workspace-based Application Insights resource [M1] | Current |
| **B. Classic URL ping test** (alternative, not chosen) | Application Insights → Availability → *Add Classic Test* → SKU *URL ping* [M2] | **Free** ("Ping web tests: Free" [M3]) | The same resource | **Deprecated.** "On September 30, 2028, existing URL ping tests are removed from your resources" [M1]. [M2] still shows the earlier 2026 date; [M1] is newer. Microsoft does not say whether new ping tests can still be created; check that *Add Classic Test* is offered. |
| Multi-step web test | Recorded multi-request test | USD 10 per test per month [M4] | the same | Deprecated [M5]; not needed for one GET |
| Azure Static Web Apps | — | — | — | No built-in availability probe. Its monitoring page only enables Application Insights, which "has an independent pricing model" [M7]. |
| Azure Monitor Activity log / Service Health alert | Alert on Azure's own incident notices | No charge for Activity log alerting [M5] | — | Not a probe: it reports Azure platform incidents, not whether this site answers. An optional free complement. |

**Monthly cost estimate for option A.** One month is 730 hours (43,800 minutes). The interval applies to each location: "Sets
how often the test is run from each test location" [M1]. This guide therefore assumes each location's request is one billed
execution, so executions = locations × 43,800 ÷ interval in minutes. Microsoft does not state the per-location count in words;
the owner confirms it in the Azure pricing calculator, or in Cost Management after the first day (8.5, step 7). These are retail
prices in USD, before tax and before any agreement discount [M4]. One URL is one test; testing both URLs doubles the cost.

| Setup | Executions a month (5 / 10 / 15 min) | At USD 0.0005: 5 / 10 / 15 min | At USD 0.000645: 5 / 10 / 15 min |
|---|---|---|---|
| 1 location, `/api/health` only (**the minimum**) | 8,760 / 4,380 / 2,920 | **4.38 / 2.19 / 1.46** | **5.65 / 2.83 / 1.88** |
| 1 location, `/api/health` and the home page | 17,520 / 8,760 / 5,840 | 8.76 / 4.38 / 2.92 | 11.30 / 5.65 / 3.77 |
| 5 locations (Microsoft's recommended minimum [M1]), `/api/health` only | 43,800 / 21,900 / 14,600 | 21.90 / 10.95 / 7.30 | 28.25 / 14.13 / 9.42 |
| 5 locations, both URLs | 87,600 / 43,800 / 29,200 | 43.80 / 21.90 / 14.60 | 56.50 / 28.25 / 18.83 |

Other charges, normally zero at this size:

- the alert rule created with the test is a metric alert: 10 monitored time series a month are free [M3], then USD 0.10 per time
  series a month [M4];
- email from an action group: 1,000 a month are free [M3], then USD 0.00002 each [M4]; SMS is billed per message, so use email;
- results are stored as one row per execution (`AppAvailabilityResults`) in the Log Analytics workspace: the first 5 GB a month per
  billing account are free [M3], then USD 2.30 per GB in East US [M4]. Measure the real volume (8.5, step 7) rather than guess it;
- retries run only after a failure (up to three attempts [M1]), so they add executions only during an outage.

**The chosen setup (owner, 2026-12-22): the cheapest one.** One standard test of `/api/health`, 1 location, every 10 or
15 minutes, retries on: about **USD 1.46–2.83 a month** in the regions above (first row of the table). `/api/health` is served through the same Static
Web App host as the home page, so it fails when the site is down. The home page's shell, policy and headers stay with the
GitHub probe. With one location, a network problem at that location alone can raise a false alarm; retries reduce that [M1].
Microsoft's recommended 5 locations with an alert at 3 of 5 [M1] costs about five times more; it is an alternative, not chosen.

### 8.3 The probe stays read-only

Configure every test as follows. These settings are part of the decision, not suggestions:

- verb **GET**, **no request body**, **no custom headers**: never a token, cookie, key or connection string;
- **Parse dependent requests: off**. The test loads only the one URL, not the page's scripts and images;
- `/api/health` performs no storage read or write (`api/src/functions/health.js`): one request per interval per location is
  negligible load;
- never point a test at a route that signs in, writes or grades, and never at the Runner.

### 8.4 Settings

| Setting | `/api/health`: the chosen setup | Home page (alternative, not chosen: doubles the cost) |
|---|---|---|
| Test name | `tadris-api-health` | `tadris-home` |
| URL | `https://<your site>/api/health` | `https://<your site>/` |
| Parse dependent requests | off | off |
| Enable retries for availability test failures | on | on |
| Enable SSL certificate validity | on | on |
| Test frequency | **10 or 15 minutes** (5 minutes is an alternative at two to three times the cost; 8.2) | same |
| Test locations | **1** (5 is Microsoft's recommendation, an alternative at five times the cost) | same |
| HTTP request verb | GET | GET |
| Request body / custom headers | none | none |
| Test timeout | 30 seconds | 30 seconds |
| HTTP response | 200 | 200 |
| Content match | `"ok":true` | `<div id="root"></div>` |
| Alert location threshold | **1 of 1** (3 of 5 only with 5 locations [M1]) | same |

`<your site>` is the production host shown in Azure Portal → the Static Web App → **Overview → URL**.

### 8.5 Step by step (the owner, in the Azure Portal)

These steps follow the chosen setup (the callout above, 8.4). The alternatives come after them.

1. **Check the open points** from the callout above: whether an Application Insights resource exists, its region, and the
   per-location execution count (confirmed at step 7).
2. **Application Insights resource.** If section 2 was done, reuse that resource. It must be *workspace-based* [M1]: its Overview
   shows a linked Log Analytics workspace. Otherwise: **Create a resource → Application Insights** → resource mode *workspace-based*
   → region (it sets the price per execution [M4], [M6] and where results are stored) → **Create**.
3. **Create the test.** Application Insights → **Availability → Add Standard test** [M1]. Enter the settings from the
   `/api/health` column of 8.4 → **Create**.
4. **Email route.** Monitor → **Alerts → Action groups → Create** (or reuse the one from section 3) → *Notifications*: **Email** to
   the owner's address. Do not add SMS or voice (billed per message).
5. **Attach the alert.** In **Availability**, open the test's context menu → **Open Rules (Alerts) page** → open the rule →
   **Edit** → set the severity, the location threshold (8.4) and the action group from step 4 → **Save**. Without this step the
   alert appears only in the portal [M1]. The rule sends one email when the site goes down and one when it is back [M1].
6. **Check it runs.** Configuration can take up to 20 minutes to reach every test agent [M1]. Then **Availability** shows a green
   result per location and interval. Do not take the site down to test the alert.
7. **Check the cost after one day.** Cost Management → **Cost analysis** → group by **Meter** → `Standard Web Test Execution`
   [M5], [M6]. In the workspace's **Logs**:

   ```kusto
   AppAvailabilityResults
   | where TimeGenerated > ago(1d)
   | summarize executions = count(), billedMB = sum(_BilledSize) / 1048576.0 by Name, Location
   ```

   Executions × the price in 8.2 must match the cost shown. If they do not, stop and review.
8. **Tell the programme** that the probe exists: the test name, interval and locations, never a key or an address. The scorecard
   (OP-08) is updated in its own documentation phase only after that.

**Pause or remove.** Availability → the test's context menu → **Edit** (disable) or **Delete**. A test may run once more after it
is disabled [M9]. During planned maintenance, disable the alert rule rather than the test [M1].

**Alternative B (not chosen).** A classic URL ping test is created at step 3 with **Add Classic Test**, SKU **URL ping** [M2],
if the portal still offers it. It is free but removed on 30 September 2028 [M1]; [M1] gives a migration procedure to a
standard test.

### 8.6 Fallback (alternative, not chosen): accept and document

This was the alternative if the owner accepted no cost. It applies again only if the probe is removed. Then:

- the GitHub probe stays the only availability check, at the cadence measured in section 6 (median gap 5.3 hours, largest 17.8
  hours in the first window);
- the owner keeps GitHub's failed-workflow notifications on (section 1);
- the cadence is re-measured monthly (section 6, 7.6);
- the scorecard criterion OP-08 stays `PARTIAL`.

[ms-availability]: https://learn.microsoft.com/en-us/azure/azure-monitor/app/availability
[ms-ping]: https://learn.microsoft.com/en-us/previous-versions/azure/azure-monitor/app/monitor-web-app-availability
[ms-pricing]: https://azure.microsoft.com/en-us/pricing/details/monitor/
[ms-retail-api]: https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices
[ms-cost-usage]: https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/cost-usage
[ms-cost-meters]: https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/cost-meters
[ms-swa-monitor]: https://learn.microsoft.com/en-us/azure/static-web-apps/monitor
[ms-webtests-arm]: https://learn.microsoft.com/en-us/azure/templates/microsoft.insights/webtests
[ms-availability-faq]: https://learn.microsoft.com/en-us/troubleshoot/azure/azure-monitor/app-insights/availability/availability-monitoring-common-issues-faq

## 9. What changed (O1, 2026-12-22)

- Section 6: the measured cadence of both scheduled workflows, with the read-only command to re-measure them.
- Section 7: decision 15. The recovery sweep's real capacity, how a stuck coding result shows, the bulk retry, the monthly
  re-measure, and the rule that changing the sweep needs the owner's written authorisation.
- Section 8: decision 16. The options for an external availability probe, with official sources, prices and costs, the owner's
  steps, and the fallback. It replaces the earlier "Availability test (recommended)" note in section 3, which gave no cost and
  used 3 locations against Microsoft's recommended 5.
- Section 8, follow-up: the owner's choice of 2026-12-22 is recorded: the cheapest paid probe (one standard test of
  `/api/health`, one location, every 10 or 15 minutes, email alert, about USD 1.5–3 a month), as an explicit exception to the
  earlier "no new paid service" condition. The steps now follow that setup; the other options stay as alternatives.
- Review fix 1:
  - 7.3 and 7.4 say what a manual sweep dispatch really does: it repeats until `cycleCompleted: true`, and it re-sends
    targets in production idempotently.
  - They add the teacher's on-device grading for never-dispatched targets (C# and Python, desktop only).
  - They record the hidden-button gap for a later owner decision.
  - The decision 16 cost range is conditioned on the region.
  - The daily capacity is corrected to about 50 (49.7–51.4).
- Section 1: the production health row now points to the measured cadence.
- **Not changed:** no workflow, script, setting, Azure resource or scorecard status. OP-08 and OP-11 stay `PARTIAL`. OP-08 is
  revisited only after the owner has configured a probe.

## 10. What changed (Phase R1, 2026-12-22)

- 7.3 and 7.4: the hidden-button gap recorded in O1 is fixed. A coding target that stayed `pending` without a dispatch for 10
  minutes or more is counted under `بحاجة لإعادة محاولة`, and the bulk retry button appears for it. Bulk retry takes a `pending`
  target only from that age. The on-device grading and the manual sweep dispatch stay as the ways out when retries keep failing.
- **Not changed:** the recovery sweep, its workflow, schedule, key and limits; grading, marks, revisions and job ids.
