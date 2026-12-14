# Code0 development log

How I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) while building PulseBoard.
For each activity, the important part is **what I checked or changed myself**.

**Setup:** Code0 connected to OpenRouter (model: `anthropic/claude-sonnet-4`), Auto mode.

---

### 1. Security review of the auth flow  (2026-12-13)
- **Goal:** Check the register/login code for security problems before building the rest of the app on top of it.
- **Code0 feature used:** Chat (Auto mode), reading and searching across the auth files
- **Prompt (short):** "Review the login code and write up what you find, including anything you decide not to change and why."

- **What Code0 produced:** A walkthrough of all seven auth files (routes, controller, service, `requireAuth` middleware, Zod validators, cookie helper, User model). It confirmed:
  - timing-safe login (a dummy bcrypt hash when the email doesn't exist, so response time doesn't reveal registered emails)
  - the password hash never leaves the database (`select: false` plus a `toJSON` transform)
  - rate limiting on `/register` and `/login`, and the same "Invalid email or password" message for both failure cases
  - the 72-character password cap, which matches bcrypt's limit

  It concluded **no changes were needed**, and claimed the cookie's SameSite setting protects against CSRF.

- **What was checked against Code0's output:**
  - **CSRF claim: wrong for this setup.** The cookie code shows otherwise: `authCookie.js` sets `sameSite: isProduction ? 'none' : 'lax'`. In production the client (Vercel) and API (Render) are on different domains, so the cookie has to be `SameSite=None`, and then the browser *does* attach it to requests other websites trigger. A malicious page could have sent POST requests as a logged-in user, for example to pause their monitors.
  - **"Short-lived JWT": inaccurate.** `JWT_EXPIRES_IN` is 7 days. That's kept as is: refresh tokens are out of scope here, and the cookie is httpOnly.
  - **Agreed** with Code0's other "deliberately not changed" points: no refresh tokens, no password-complexity rules beyond length, no per-account lockout (IP rate limiting covers the basics), no email verification, no session management. All are out of scope for this project.

- **Change made:**
  - New `server/src/middleware/csrf.js`: every POST/PUT/PATCH/DELETE must send `X-Requested-With: PulseBoard`, or it gets `403`. Forms and links on other sites can't add custom headers. A script on another site makes the browser ask first (a CORS preflight), and CORS only allows `CLIENT_ORIGIN`.
  - The axios client sends the header by default.
  - 6 new tests in `server/tests/csrf.test.js`: no header, a fake cross-site form, a wrong value, the correct header, and a preflight from another origin.
  - First tried requiring `Content-Type: application/json`. Dropped it because axios sends no Content-Type on bodyless requests (logout, pause), so those would have been blocked.

- **Outcome:** One real security fix in commit `e657a6a`. All 24 server tests pass. Lesson: an AI review that says "no changes needed" still needs checking against how the app is actually deployed.

- **Screenshot:** _To add: `docs/screenshots/code0-1.png`_

### 2. Monitor API review  (2026-12-13)
- **Goal:** The monitor CRUD API is built. Review it end to end — routes, service, security (SSRF/ownership), and tests — and record findings, including anything deliberately not changed and why.
- **Code0 feature used:** Chat (Auto mode), PR Reviewer and Security Reviewer agents reviewing in parallel, findings checked against the code
- **Prompt (short):** "the monitor api is built. Write up what u find in docs/CODE0_LOG.md as activity #2, including anything you decide not to change and why."

- **What Code0 produced:** A full map of the built surface plus findings:
  - **Built and wired:** 7 routes (`GET/POST /monitors`, `GET/PATCH/DELETE /monitors/:id`, `POST /:id/pause`, `/:id/resume`), all behind `requireAuth`, mounted at `/api/monitors`. Ownership-filtered queries, identical 404 for missing/foreign/bad ids, Zod whitelisting (mass-assignment fields stripped), 20-monitor cap (409 `LIMIT_REACHED`), URL-change resets status/counter and schedules immediately, resume schedules immediately, compound `{ isPaused, nextCheckAt }` index ready for the future scheduler query.
  - **Chief gap: nothing checks the monitors yet.** The scheduler is a stub (its cron callback is a TODO), there are no Check/Incident models and no `/check`, `/checks`, `/incidents`, `/stats` endpoints, so every monitor sits at `status: 'pending'` forever. This is the next planned step, not a defect in the CRUD code.
  - **SSRF is save-time only.** `isPrivateHost()` blocks private/local IPs and hostnames when a monitor is saved, but a public hostname whose DNS resolves to a private IP (DNS rebinding) slips through. Per `CLAUDE.md`, the checker must re-check the resolved IP before fetching — that code doesn't exist yet.
  - Minor: `deleteMonitor` has a TODO to cascade-delete checks/incidents (harmless until the checker exists); the URL validator's `!u ||` refine branch is redundant dead logic; `expectedStatus: 100` is allowed by the 100–599 range though no server returns it; the 20-cap is count-then-create, so two simultaneous creates could squeeze past it by one.
  - **Test gaps:** PATCH of a non-URL field preserving status/counter is untested; numeric min/max bounds other than `intervalSec` untested; max lengths (`name > 60`, `url > 2048`) untested; `nextCheckAt` default on create untested; `urlSafety` missing `fe80::1`, `::ffff:192.168.0.1`, uppercase `LOCALHOST`.

- **What was checked against Code0's output:**
  - Ran the tests myself: `monitors.test.js` + `urlSafety.test.js` — **47/47 pass**.
  - **Security Reviewer's "404 leaks existence" claim: wrong.** `monitorService.js` returns the same `Monitor not found` 404 for missing, foreign, and malformed ids — that indistinguishability is the deliberate design (`CLAUDE.md`: "Return 404, not 403… so IDs aren't leaked"). The reviewer's own residual-risk note contradicts its finding; the code already does the right thing.
  - **Security Reviewer listed the SSRF issue twice** (validation-time-only, and no runtime IP check) — same root cause, counted once.
  - **PR Reviewer said `0.0.0.0` was missing from `urlSafety.test.js` — it isn't** (line 16); the remaining listed gaps stand.
  - Agreed with both reviewers that mass assignment, ownership scoping, CSRF header enforcement, and the cap logic (409 on the 21st monitor, not the 20th) are correctly handled and tested.
  - `git status` shows all monitor files uncommitted on `main`; left for the author to commit (`CLAUDE.md` rule 4).

- **Change made:** None — this activity is the review and write-up. Deliberately **not** changed, and why:
  1. **No checker built.** Implementing `checkerService`, the Check/Incident models and the stats endpoints is the next feature, big enough to need its own planned step (`CLAUDE.md` rule 3); it doesn't belong inside a review.
  2. **No runtime SSRF/DNS check added.** Nothing fetches URLs yet, so there is nothing to protect today; the resolved-IP check must live in the checker when it's built (`CLAUDE.md` already mandates it). A save-time DNS lookup would still race (TOCTOU) and give false comfort.
  3. **No egress allowlist.** Monitoring arbitrary public URLs is the product's purpose; the control is blocking private destinations, which validation already does for literal IPs/hostnames.
  4. **404-not-403 kept.** Deliberate spec so monitor ids can't be probed; changing it would leak existence.
  5. **Count-then-create cap race left alone.** Worst case a user ends up with 21 monitors instead of 20 under concurrent requests; an atomic fix is over-engineering at this scale.
  6. **Test gaps documented, not filled.** They're small and listed above as follow-ups; this pass was review-only so they can be picked up one at a time (`CLAUDE.md` rule 2).

- **Outcome:** Monitor CRUD API verified solid: auth + ownership + validation + SSRF-at-save + cap all correct, 47 tests green, no code changes needed. The honest headline is what's missing next: the checker. Until it lands, monitors are stored but never actually checked — `status` stays `pending`. Auth (activity #1) + monitor CRUD are done; checker → checks/incidents/stats is the remaining server work.

- **Screenshot:** _To add: `docs/screenshots/code0-2.png`_

### 3. Bug hunt in the checker services  (2026-12-13)
- **Goal:** Hunt for bugs in `server/src/services/checkerService.js`, `httpProbe.js` and `incidentService.js` — race conditions, timeouts, and state that can get stuck — with a concrete triggering scenario for each bug.
- **Code0 feature used:** Chat (Auto mode), Bug Hunter agent
- **Prompt (short):** "Hunt for bugs in server/src/services/checkerService.js, httpProbe.js and incidentService.js. Focus on race conditions, timeouts, and state that can get stuck (e.g. an incident that never closes). For each bug, give a concrete scenario that triggers it."

- **What Code0 produced:** 7 ranked bugs (4 high, 2 medium-high, 1 medium), each with a triggering scenario:
  1. **Lost updates from concurrent checks** (`checkerService.js:15–31`, trigger `monitorService.js:64–73`): `applyResult` computes `consecutiveFailures + 1` from a snapshot and `$set`s absolute values — no `$inc` or conditional update, and the incident awaits sit between the re-read and the `$set`. Counter=1/threshold=3 with a scheduler failure and a manual failure landing together both write cf=2, so two failures count as one. A stale success can also overwrite a newer failure, or resolve an incident with `at < startedAt` (negative `durationMs`, `incidentService.js:16`).
  2. **Duplicate open incidents, spare never closes** (`incidentService.js:5–17`, no unique index in `Incident.js:24`): `openIncident` is `exists`-then-`create`. Two concurrent failures crossing the threshold both open incidents; `resolveIncident` closes one, the other stays open forever — success only resolves when `status === 'down'`, and a later outage "adopts" it with a stale `startedAt`/cause.
  3. **Incident write precedes the status write** (`checkerService.js:21, 26, 31, 43–44`): no transaction. Open succeeds but the `$set` doesn't (crash/deploy) → incident open while monitor shows `up`, and recovery never resolves it. Resolve succeeds but `$set` doesn't → monitor `down` with no incident, and failures can't re-open. `Check.create` before `applyResult` similarly persists a Check without `lastCheckedAt`, defeating the `checkNow` cooldown.
  4. **Stale probe result applied after a mid-probe edit** (`checkerService.js:36, 40–44`): the probe runs on the snapshot (old url/expectedStatus/timeout); a URL PATCH during the probe (which resolves the incident and resets state) then gets the old URL's result applied on top — or, in reverse order, the edit overwrites `down` → `pending` and orphans the just-opened incident.
  5. **Batch claimed before probing** (`checkerService.js:49–73`): all 50 due monitors get `nextCheckAt = now + intervalSec` before any probe starts. A crash/deploy/hang in between skips them for up to a full interval (max 3600s); restarts don't reclaim them. `server.js` shutdown also exits without draining the in-flight run, feeding bug 3.
  6. **DNS pre-check ignores the probe timeout** (`httpProbe.js:31, 85–90`): the AbortController is passed only to `fetch`; `dns.promises.lookup` takes no signal (Node's `dns.lookup` has no abort option at all), so `timeoutMs` doesn't bound `probe`. If a lookup never returns, `runDueChecks` never settles and the scheduler's `running` flag is never reset — no scheduled checks ever again until restart.
  7. **Manual check doesn't claim** (`monitorService.js:64–73`): `checkNow` never advances `nextCheckAt` and `runCheck` never checks `isPaused`, so manual + scheduler checks overlap (bug 1's trigger), a due monitor is probed twice seconds apart, and pause during claim/probe doesn't stop the in-flight check.

- **What was checked against Code0's output:**
  - Bug Hunter's report was **truncated mid-finding-#7** (the delivery cut off). Findings #1–6 arrived intact; I verified each against the code (`checkerService.js`, `httpProbe.js`, `incidentService.js`, plus `Monitor.js`, `Check.js`, `Incident.js`, `scheduler.js`, `monitorService.js`, `server.js`, `urlSafety.js`, `checker.test.js`).
  - **Correction to Bug Hunter on #6:** Node's `dns.lookup` (getaddrinfo) exposes no abort API, so passing the signal wouldn't fix it — the fix needs a `Promise.race` timeout around the lookup (bounds the await; the underlying lookup continues in the background).
  - **Finding #7 verified independently** (it was the truncated one): `runCheck` indeed never claims or checks `isPaused`.
  - Agreed it's otherwise correct and tested: atomic claim (tested `checker.test.js:260–267`), probe never throws, timer always cleared, per-hop SSRF re-check, `$set` only checker fields (tested `checker.test.js:218–227`), delete-during-probe (tested), delete cascade, scheduler skip-if-running.
  - Attempted to recover the truncated tail from the agent transcript file; the extraction returned nothing usable, so #7-onward beyond what I verified myself is not claimed as confirmed.

- **Change made:** fixed the three findings that can leave the system stuck. Each fix comes with **a regression test written first and seen failing** (7 of 8 new tests failed before the fixes; the 8th guards against over-fixing). They're in the "Bug Hunter findings" block of `server/tests/checker.test.js`.
  1. **#6, scheduler wedged by a hung DNS lookup.** `probe()` now races the whole check (DNS, every redirect hop, the requests) against one `timeoutMs` deadline. `dns.lookup` has no abort option, as noted above, so the race stops the *waiting* while the lookup finishes in the background. Test: a lookup that never resolves now returns "Timed out after 50 ms".
  2. **#2, duplicate open incidents.** A **partial unique index** on `Incident` (`{ monitor: 1 }`, only where `resolvedAt` is null) lets MongoDB itself reject a second open incident. `openIncident` now just creates and treats a duplicate-key error (11000) as "already open". That replaces the racy check-then-create. Also, a successful check now always closes any open incident, not only when status was `down`, so a stray incident left by a crash closes itself. Tests: two simultaneous `openIncident` calls leave exactly one open; a success closes a stray incident.
  3. **#7, "check now" overlapping the scheduler** (the trigger for #1). New `checkLockedUntil` field on `Monitor` plus `claimMonitor()`: one atomic `findOneAndUpdate` that only succeeds if nobody holds the lock or the lock has expired. The scheduler and "check now" both go through it. A failed claim returns `409 CHECK_IN_PROGRESS`. The lock expires after `timeoutMs + 30 s`, so a crashed check can't block a monitor forever, and the finished check releases it. Tests: two simultaneous "check now" requests give one 200, one 409 and a single HTTP request; the scheduler skips a locked monitor; an expired lock is taken over; the lock is released after a check.

  Deliberately **not** fixed:
  - **#1 and #4 (stale results / lost counter updates).** Their main trigger, overlapping checks of one monitor, is now prevented by the #7 lock. What remains needs a user edit to land inside the same few hundred milliseconds as a check; fully closing it would take optimistic versioning on every write.
  - **#3 (incident write and status write aren't atomic)** needs a MongoDB transaction, which requires a replica set (not available on the simplest local setup). The self-healing "success always closes open incidents" from fix 2 covers the stuck-incident half.
  - **#5 (batch claimed before probing)**: a crash mid-batch delays those monitors by one interval at most. Acceptable for an uptime monitor; listed under known limitations.
  - The truncated tail after #7 is not guessed at.

- **Outcome:** 7 findings checked against the code, the 3 that can leave the system stuck are fixed with regression tests, and the rest are documented with reasons. Server tests: 97 → 105, all passing, and the checker tests passed 5 runs in a row (they involve races).

- **Screenshot:** _To add: `docs/screenshots/code0-3.png`_

### 4. Review of the stats and public status page API  (2026-12-14)
- **Goal:** Review the new stats endpoints and the public `/api/status/:slug` page before committing: are the numbers right, does the public page leak anything, does it hold up with many checks? Then apply the fixes worth making.
- **Code0 feature used:** Chat (Auto mode), PR Reviewer and Security Reviewer agents, which also edited the code.
- **Prompt (short):** "Fix the highest-severity issues in the NEW uncommitted stats/status feature..."

- **What Code0 produced:** three code changes, with the tests updated to match:
  1. `status.routes.js`: `Cache-Control` from `public, max-age=30` to `private, max-age=30`.
  2. `statusService.js`: removed the internal MongoDB `id` from each monitor on the public page.
  3. `statsService.js`: `{ allowDiskUse: true }` on both stats aggregations.

- **What was checked against Code0's output:**
  - **Tests:** the full server suite, not only the 20 stats/status tests, passes: 125/125, lint clean. It also passed at the commit *before* Code0's changes (`f7b13d5`), so the review commit (`b45a2bf`) contains only Code0's changes.
  - **Caching: change kept, reason corrected.** Code0 said `public` let a shared cache "serve another user's status page". That's wrong: each status page has its own URL (`/api/status/<slug>`) and caches store each URL separately, so one user's page can never be served for another's. What `private` actually changes is that CDNs and proxies don't cache the page at all, only the visitor's browser does. Kept, because it's the safer default and the page is cheap to build, but it is not a privacy fix.
  - **Monitor ids: agreed.** MongoDB ObjectIds aren't secret and can't be used without logging in (all monitor routes check the owner), but visitors have no use for them, so leaving them out is tidier. A test checks the exact set of keys on the public page, so a field added later by accident fails it.
  - **`allowDiskUse`: kept, but its benefit is small.** Code0 said it prevents memory errors "under heavy check volumes". MongoDB's 100 MB limit applies to each `$group` stage's working set. Here the groups produce at most ~96 chart points or 30 days per monitor, far below that limit. It does no harm, but it's not fixing a real problem at this scale.
  - **Not raised by Code0, checked anyway:** uptime is counted as successful checks ÷ all checks, which equals "time up ÷ total time" only if the check interval stays the same; changing a monitor's interval mid-range weights the periods differently. The status page's 30 daily bars use UTC days, so for a visitor in India (UTC+5:30) a "day" starts at 05:30 local time. Both are acceptable for this project and noted here rather than changed.
  - **Code0's edit damaged this log file:** it duplicated activities 3 and 4 out of order, changed lines in the already-committed activities 1 and 3, and broke some Markdown. Activities 1–3 were restored exactly from git, and this entry was rewritten.

- **Outcome:** 3 changes kept (one with its stated reason corrected, one of small benefit), 2 more trade-offs documented, the log repaired. 125 server tests pass.

- **Screenshot:** _To add: `docs/screenshots/code0-4.png`_

### 5. Frontend review of `client/src`  (2026-12-14)
- **Goal:** Review the uncommitted frontend changes for React bugs, UX and accessibility problems, and security issues. For each issue, identify the file, line, and a concrete triggering scenario.
- **Code0 feature used:** Chat (Auto mode), code reading and searching across the frontend, frontend test run
- **Prompt (short):** "Review the uncommitted frontend changes in client/src (run git status). Focus on: (1) React bugs... (2) UX and accessibility... (3) security... Don't edit docs/CODE0_LOG.md."

- **What Code0 produced:** A review of the modified and newly added frontend files, including `hooks/useFetch.js`, `context/AuthProvider.jsx`, the API layer, Dashboard, MonitorDetail, forms, public status page, and the shared UI components. The main findings were:
  1. **No request cancellation or unmount guard in `useFetch`** (`client/src/hooks/useFetch.js:20–33`): the sequence token prevents an older response from overwriting newer state while mounted, but an in-flight request can still resolve after navigation/unmount and attempt state updates. There is also no deduplication between the 30-second interval and manual retries, although the sequence token protects the displayed state.
  2. **Pause/resume can race the background refresh** (`client/src/pages/MonitorDetail.jsx:169–175`): the toggle writes the API response with `monitor.setData(updated)`, but a monitor refresh that started earlier can subsequently overwrite that optimistic/local value with the pre-toggle snapshot. The server operation is idempotent, so this is a UI-state issue rather than data corruption.
  3. **Monitor actions can set state after navigation** (`client/src/pages/MonitorDetail.jsx:143–153, 177–186`): check/pause/delete flows update `busy` and `notice` after awaiting requests; if the user leaves during a request, those updates target an unmounted page. React 18 makes this largely harmless, but it follows the same missing-cancellation pattern as `useFetch`.
  4. **Initial session lookup has no cancellation** (`client/src/context/AuthProvider.jsx:12–18`): the `/auth/me` effect can resolve after the component is gone and, in development `StrictMode`, can run twice. A late 401 could theoretically overwrite a newer login, although the auth loading gate makes that sequence difficult to reach through the normal UI.
  5. **Incomplete tab semantics** (`client/src/pages/MonitorDetail.jsx:31–55`): the range selector uses `role="tablist"` and `aria-selected`, but the buttons do not have `role="tab"`, there is no tab panel, and arrow-key tab navigation is not implemented.
  6. **Uptime values are tooltip-only** (`client/src/components/UptimeBars.jsx:14–21`): each day's value is exposed only through `title`, which is not reliably available to keyboard or screen-reader users.
  7. **Server field errors do not move focus** (`client/src/components/AuthForm.jsx:28–36`; `client/src/components/MonitorForm.jsx:52–61`): `role="alert"` announces root errors, but errors set with `setError` after a failed request do not focus the first invalid field.
  8. **Chart data is not fully represented textually** (`client/src/components/ResponseChart.jsx:44–45`): the chart has `role="img"` and a generic label. The surrounding stat tiles provide summary values, but individual chart points are pointer-dependent.

- **What was checked against Code0's output:**
  - Read `useFetch` and its tests: the latest-request token correctly handles the tested old-key/new-key response ordering (`client/src/hooks/useFetch.test.jsx:26–43`). The remaining issue is the absence of cancellation/deduplication, not the response-order guard.
  - Traced `MonitorDetail`'s four `useFetch` calls and their 30-second refresh intervals. This confirmed that a pause/resume response written through `setData` can be overwritten by a refresh that began before the toggle.
  - Checked a suspected null-user crash on Dashboard (`client/src/pages/Dashboard.jsx:89`): it is not reachable through the normal route tree because `ProtectedRoute` returns a spinner or `<Navigate>` instead of rendering the outlet when the session is loading or absent (`client/src/components/RouteGuards.jsx:6–13`). This was therefore not counted as a confirmed bug.
  - Verified the security-sensitive paths directly: the token is not stored in JavaScript storage, requests use credentials and the CSRF header (`client/src/api/client.js:8–13`), there is no `dangerouslySetInnerHTML` in the reviewed frontend, server error/cause text is rendered as React text, and the external monitor URL is rendered with `target="_blank"` and `rel="noreferrer"` (`client/src/pages/MonitorDetail.jsx:218–225`). The server restricts stored monitor URLs to HTTP/HTTPS.
  - Ran the client test suite: **51/51 tests passed**.
  - **Correction to finding 5:** the range buttons *did* have `role="tab"` (`MonitorDetail.jsx`, `RangeTabs`). The real gaps were the missing tab panel and arrow-key navigation, as the finding also says.

- **Change made:** the frontend was committed exactly as reviewed (`f6c8dbf`), then four findings were fixed in a separate commit. Each fix has **a test that failed on the reviewed code and passes after the fix**:
  1. **Finding 2, pause undone by an older refresh.** Fixed in `useFetch` itself rather than in the page: `setData` now marks any request still in flight as stale (the same request counter that already drops out-of-order responses), so every page gets the fix. Test: a refresh that started before a local update and finishes after it no longer overwrites it.
  2. **Finding 5, tab semantics.** A real tab widget needs a tab panel and arrow-key handling, which this control doesn't need, so it's now what it actually is: a `role="group"` labelled "Time range" with `aria-pressed` toggle buttons.
  3. **Finding 6, uptime bars only in tooltips.** The bars are now a list, each with an `aria-label` such as "2026-12-03: 98.00%". Test: the status page test finds a bar by that name.
  4. **Finding 7, focus after server errors.** `setError(..., { shouldFocus: true })` on the first field the server rejected, in both forms. Test: after the server rejects a private URL, the URL field has focus.

  **Also found while checking these fixes in the browser** (not raised by Code0): after logging in, the app always went to the dashboard instead of back to the page you were trying to open. `GuestRoute` redirected to `/` the moment `login()` set the user, before the login page could navigate to `from`. Fixed by redirecting `GuestRoute` to `location.state.from`. New `RouteGuards.test.jsx`; its "goes back to the page the user wanted" test failed before the fix.

  Deliberately **not** changed:
  - **Findings 1, 3 and 4 (no cancellation on unmount; StrictMode running `/auth/me` twice).** React 18 no longer warns about state updates after unmount, the request counter already protects what's displayed, and StrictMode's double effect only happens in development. Adding `AbortController` would be a nice follow-up but isn't fixing a visible bug.
  - **Finding 8 (chart points only visible with a mouse).** The stat tiles above the chart give the same information as text (uptime, average, p95, downtime).
  - **Native `window.confirm` for delete.** It's keyboard- and screen-reader-accessible by default. A custom dialog would only be prettier.

- **Outcome:** 8 findings checked (one partly corrected), 4 fixed with failing-first tests, 1 more bug found and fixed during browser testing, the rest documented with reasons. Client tests: 51 → 55, all passing. Lint and the production build are clean.

- **Screenshot:** _To add: `docs/screenshots/code0-5.png`_

