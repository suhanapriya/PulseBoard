# CLAUDE.md — PulseBoard

Guidance for AI coding agents (Claude Code, and Code0/CodeZero when it drives the `claude` CLI) working in this repository.

## What this project is

**PulseBoard** is a small uptime and incident monitor built on the MERN stack.
A user signs up and adds HTTP endpoints (their APIs or websites) to watch. The server checks each one on a schedule and records status code and response time. When a check fails a set number of times in a row, it opens an **incident**. When the endpoint recovers, it closes the incident. The dashboard shows uptime %, a response-time chart and an incident timeline. Each user also gets a read-only **public status page**.

It is a take-home assignment for the Frigga Cloud Software Developer Intern role. Reviewers grade code quality, testing, docs and whether the author **understands every line**. Keep the code simple and easy to explain. Clear code beats clever code.

## Ground rules for the agent

1. **The author must be able to explain everything.** Use no library, pattern or abstraction that isn't needed. When you add something non-obvious, explain it in one or two plain sentences in chat, not in long comments.
2. **Small, reviewable steps.** Do one feature or fix at a time, then stop so the author can read, run and commit it. Don't change unrelated files.
3. **Plan before you build anything big.** For a new feature, first list the files you'll touch and the API shape, then wait for approval.
4. **Never commit, push or switch branches.** The author does all git work so the commit history is their own.
5. **Never put secrets in code.** Config comes from `.env`. Only `.env.example` is committed.
6. **Tests come with features.** Every new API route gets Supertest tests for its happy path, a validation failure and an auth failure.
7. **Log Code0 use.** When the session runs through Code0, add an entry to `docs/CODE0_LOG.md` (template below) at the end of each meaningful task.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Database | MongoDB (Atlas free tier; local via Docker) + **Mongoose** | Required. Schemas give structure and validation. |
| Backend | **Node.js 20 + Express 4**, ES modules | Required. |
| Validation | **Zod** | One schema validates request bodies and gives clear error messages. |
| Auth | **JWT** (in an httpOnly cookie) + **bcrypt** | Standard, easy to explain. |
| Scheduler | **node-cron**: one job every 30 s that checks the monitors that are due | Simple. No Redis or queues. |
| HTTP checks | Native `fetch` with `AbortController` timeout | No extra dependency. |
| Security | `helmet`, `cors` (origin allow-list), `express-rate-limit` on auth routes | Cheap wins reviewers notice. |
| Logging | `morgan` (requests) + a small logger | |
| Frontend | **React 18 + Vite**, React Router, **Axios** | Required. |
| Styling | **Tailwind CSS** | Fast, consistent UI. |
| Charts | **Recharts** | Response-time and uptime charts. |
| Forms | `react-hook-form` + Zod resolver | The client uses the same rules as the server. |
| Backend tests | **Jest + Supertest + mongodb-memory-server** | Real DB behaviour, no external DB needed. |
| Frontend tests | **Vitest + React Testing Library** | Key components and forms. |
| Lint/format | ESLint + Prettier | |
| DevOps | **Docker Compose** (mongo + server + client), **GitHub Actions** CI (lint + test on push) | Frigga is a cloud/DevOps company, so this matters. |

Don't add TypeScript, Redux, GraphQL, Next.js, Socket.io or a job queue unless the author asks.

## Repository layout

```
pulseboard/
├── server/
│   ├── src/
│   │   ├── config/        # env.js (validated with Zod), db.js
│   │   ├── models/        # User.js, Monitor.js, Check.js, Incident.js
│   │   ├── routes/        # auth.routes.js, monitor.routes.js, status.routes.js
│   │   ├── controllers/   # thin: parse request → call service → send response
│   │   ├── services/      # business logic: monitorService, checkerService, incidentService
│   │   ├── middleware/    # auth.js, validate.js, errorHandler.js, notFound.js
│   │   ├── validators/    # Zod schemas
│   │   ├── jobs/          # scheduler.js (node-cron)
│   │   ├── utils/         # ApiError.js, asyncHandler.js, logger.js
│   │   ├── app.js         # builds the Express app (no listen, so tests can import it)
│   │   └── server.js      # connects DB, starts scheduler, calls listen
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── client/
│   ├── src/
│   │   ├── api/           # axios instance + one file per resource
│   │   ├── components/    # reusable UI (MonitorCard, StatusBadge, ResponseChart…)
│   │   ├── pages/         # Login, Register, Dashboard, MonitorDetail, PublicStatus, NotFound
│   │   ├── context/       # AuthContext
│   │   ├── hooks/         # useMonitors, useAuth
│   │   └── main.jsx, App.jsx
│   └── package.json
├── docs/
│   ├── CODE0_LOG.md
│   ├── API.md
│   └── screenshots/
├── docker-compose.yml
├── .github/workflows/ci.yml
└── README.md
```

## Data model

- **User**: `name`, `email` (unique, lowercase), `passwordHash`, `statusSlug` (unique, for the public page), timestamps.
- **Monitor**: `owner` (ref User, indexed), `name`, `url` (http/https only), `method` (GET/HEAD), `intervalSec` (min 30, default 60), `timeoutMs` (default 5000), `expectedStatus` (default 200), `failureThreshold` (default 3), `isPaused`, `status` (`up` | `down` | `pending`), `consecutiveFailures`, `lastCheckedAt`, `nextCheckAt` (indexed), timestamps.
- **Check**: `monitor` (ref, indexed), `ok`, `statusCode`, `responseTimeMs`, `error`, `checkedAt`. Use a **TTL index** to delete checks after 30 days.
- **Incident**: `monitor` (ref), `startedAt`, `resolvedAt` (null while open), `cause`, `durationMs`.

## API (all JSON, prefix `/api`)

```
POST   /auth/register        POST /auth/login        POST /auth/logout      GET /auth/me
GET    /monitors             POST /monitors          GET  /monitors/:id
PATCH  /monitors/:id         DELETE /monitors/:id    POST /monitors/:id/pause | /resume
POST   /monitors/:id/check   # run a check now
GET    /monitors/:id/checks?range=24h|7d    GET /monitors/:id/incidents
GET    /monitors/:id/stats   # uptime %, avg/p95 response time
GET    /status/:slug         # public, no auth
GET    /health               # liveness + DB state
```

**Response shape, used everywhere:**
- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }`

**Status codes:** 200/201 success, 400 validation, 401 not logged in, 403 not the owner, 404 not found or a bad ObjectId, 409 duplicate email, 429 rate limited, 500 unexpected. Only the central `errorHandler` sends error responses. Controllers throw `ApiError`.

**CSRF:** `middleware/csrf.js` rejects any POST/PUT/PATCH/DELETE without `X-Requested-With: PulseBoard` (403). The client's axios instance sends it. In tests, use `makeClient(app)` or `registerAndLogin(app, user)` from `tests/helpers/client.js` (a supertest agent that keeps cookies and sets the header).

**SSRF:** monitor URLs pass `isPrivateHost()` (`utils/urlSafety.js`) at validation time. The checker must also block private IPs after DNS resolution.

**Ownership:** every monitor query filters by `owner: req.user.id`. Return 404, not 403, for another user's monitor so IDs aren't leaked.

## Checker logic

- `services/httpProbe.js`: `probe(monitor)` makes one HTTP check and **never throws**. It follows up to 5 redirects by hand, DNS-resolves every hop and blocks private IPs (SSRF), aborts at `timeoutMs`, and turns errors into readable reasons.
- `services/checkerService.js`:
  1. `claimMonitor(monitor, filter, now)`: **every check must claim first.** One atomic `findOneAndUpdate` sets `checkLockedUntil = now + timeoutMs + 30 s` and moves `nextCheckAt` forward, but only if the lock is free or expired. It returns null if someone else holds the lock. Both the scheduler and "check now" (409 `CHECK_IN_PROGRESS`) use it.
  2. `runDueChecks(now)`: find up to 50 unlocked monitors with `isPaused=false` and `nextCheckAt <= now`, claim each one, then check them 5 at a time with `Promise.allSettled`.
  3. `runCheck(monitor)`: probe, re-read the monitor (it may have been deleted), save a `Check`, then `$set` only the checker's fields and release the lock (so a pause made during the check isn't overwritten).
  4. Failure: `consecutiveFailures + 1`. At `failureThreshold`, if not already `down`, set `down` and open an incident.
  5. Success: reset the counter, set `up`, and **always** resolve any open incident (this also closes stray ones).
- `probe()` has one deadline (`timeoutMs`) for DNS, redirects and requests together, using `Promise.race`, because `dns.lookup` can't be aborted.
- `services/incidentService.js`: `openIncident` creates and relies on a **partial unique index** (one open incident per monitor) to reject duplicates (error 11000), so there's no check-then-create race. `resolveIncident` closes the open one.
- `jobs/scheduler.js`: node-cron every 30 s, skips a tick if the previous run is still going. Off when `NODE_ENV=test`.
- Deleting a monitor deletes its checks and incidents. Changing the URL of a `down` monitor resolves its incident.

## Stats and the public status page

- `services/statsService.js`: `getMonitorStats(monitor, range, now)` runs one `Check.aggregate` with `$facet` (summary and chart series, `$dateTrunc` buckets, `$percentile` for p95; needs MongoDB 7+). Empty data returns `null`, never 0. Downtime clips incidents to the range. `getUptimeOverview(ids, days, now)` gives per-monitor daily and 24h uptime for the status page in one aggregation.
- `services/statusService.js`: `getPublicStatus(slug)`. **It's public: never add URLs, monitor ids, owner, settings or incident causes to its output.** `tests/status.test.js` checks the exact set of keys.
- Pass a fixed `now` to these functions in tests. Base it on the real clock (e.g. the current hour) so the 30-day TTL index doesn't delete seeded checks.

**Testing:** never hit the real network. Replace `network.fetch` / `network.lookup` (exported from `httpProbe.js`) with `jest.fn()` fakes, as in `tests/checker.test.js`.

## Frontend

- `api/*.js`: one function per endpoint, returning the unwrapped `data`. `api/client.js` turns server errors into `Error` objects with `status`, `code` and `details`, and fires `pulseboard:session-expired` on a 401 so `AuthProvider` logs out.
- Auth state: `context/AuthProvider.jsx` (calls `/auth/me` on load) and `hooks/useAuth.js`. `components/RouteGuards.jsx` has `ProtectedRoute` and `GuestRoute`.
- Data loading: `hooks/useFetch.js` (`fetcher`, `key`, optional `refreshMs`). It keeps old data while reloading and ignores out-of-order responses. `setData(value)` (for data a page already has, e.g. the monitor returned by pause) also marks in-flight requests stale, so an older refresh can't overwrite it. Pages auto-refresh every 30 s (the status page every 60 s).
- Forms: react-hook-form + Zod schemas that mirror the server's. Server `details` are mapped to field errors with `setError`.
- `MonitorDetail` is lazy-loaded because Recharts is large.
- Tests: Vitest + RTL. `src/test/render.jsx` has `renderPage()` (router + fake auth context). Mock API modules with `vi.mock`. For a rejected API call, use `mockImplementation(async () => { throw err })`, not `mockRejectedValue` combined with `mockReset()` in `beforeEach`, which Vitest reports as a failure.
- `npm run dev:memory` (server) runs the API on an in-memory MongoDB.

## Commands

```bash
# server
cd server && npm install
npm run dev        # nodemon
npm test           # jest --runInBand
npm run lint

# client
cd client && npm install
npm run dev        # vite on :5173
npm test           # vitest
npm run build

# everything
docker compose up --build
```

## Environment (`server/.env.example`)

```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/pulseboard
JWT_SECRET=replace-with-a-long-random-string   # min 16 chars
JWT_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
TRUST_PROXY=1            # proxies in front of the API: 2 on Vercel -> Render
COOKIE_SAME_SITE=lax     # keep lax; the client reaches the API on the same site
# COOKIE_SECURE=true     # defaults to true in production
```
**Deployment** (`docs/DEPLOY.md`): Atlas, Render (`render.yaml`) and Vercel (`client/vercel.json`). The client always calls `/api` on its own site. Vite's dev proxy (`client/vite.config.js`), nginx in Docker and Vercel's rewrite in production forward it to the API. Keep it that way: calling the API's own domain from the browser makes the auth cookie third-party, which Safari blocks.
The client calls `/api` (`VITE_API_URL`, default `/api`). `config/env.js` validates these at startup and exits with a clear message when one is missing.

## Coding conventions

- ES modules, async/await, no callbacks. Wrap route handlers in `asyncHandler`.
- File names: `camelCase.js` for modules, `PascalCase.jsx` for components, `Model.js` for Mongoose models.
- Controllers stay thin and logic lives in services, so services can be tested without HTTP.
- Validate at the edge (Zod middleware) and in the Mongoose schema.
- Every page handles loading, error and empty states. Forms show field-level errors from the server's `details`.
- Never return `passwordHash`. Use a `toJSON` transform on User.
- Use clear names over comments. A comment explains *why*, not *what*.
- Prettier defaults, 2 spaces, single quotes, semicolons.

## Testing checklist (the major workflows)

- Auth: register → login → `/me` → logout. Duplicate email gives 409. Wrong password gives 401. Missing cookie gives 401.
- Monitors: create (valid/invalid URL, interval < 30), list only your own, update, delete, another user's monitor gives 404, bad ObjectId gives 404.
- Checker: success → up. N failures → down + incident opened. Recovery → incident resolved with duration. Timeout counts as a failure.
- Stats: uptime % is correct for a known set of checks.
- Public status: a known slug returns data with no private fields. An unknown slug gives 404.
- Client: login form validation, dashboard renders monitors, empty state shows.

## Known limitations (keep README in sync)

- One server process. A scheduler running on several instances would double-check (fixing this needs a lock or a queue).
- Checks only HTTP status, not response body keywords. No SSL-expiry or TCP checks.
- No email or Slack alerts yet. Incidents show only in the UI.
- On free hosting (Render) the server sleeps when idle, so checks pause while it's asleep.

## `docs/CODE0_LOG.md` entry template

```
### <n>. <Task title>  (<date>)
- **Goal:** what I needed
- **Code0 feature used:** Chat / Planned mode / Test Writer / Bug Hunter / Security Reviewer / PR Reviewer / Functions graph
- **Prompt (short):** ...
- **What Code0 produced:** ...
- **What I verified or changed myself:** tests run, bugs found in its output, edits I made
- **Outcome:** commit hash / result
```
