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

### 3. _Task title_  (_date_)
- **Goal:**
- **Code0 feature used:**
- **Prompt (short):**
- **What Code0 produced:**
- **What I verified or changed myself:**
- **Outcome:**
- **Screenshot:**