# PulseBoard

Uptime and incident monitoring for your APIs and websites, built with the MERN stack.

PulseBoard checks your endpoints on a schedule and records the status code and response time of every check. When an endpoint fails several checks in a row, it opens an **incident**; when it recovers, the incident is closed with its duration. You get a dashboard with uptime and response-time charts, and a public status page you can share with your users.

**Live demo:** https://pulse-board-xi.vercel.app
<!-- Demo video: add the link here -->

[![CI](https://github.com/suhanapriya/PulseBoard/actions/workflows/ci.yml/badge.svg)](https://github.com/suhanapriya/PulseBoard/actions/workflows/ci.yml)

> The API runs on Render's free plan, which sleeps when idle. If the first page load is slow or shows "Cannot reach the server", wait about a minute and refresh.

## The problem

Students and small teams deploy APIs to free hosting and usually find out a service is down only when someone complains. PulseBoard answers two questions: *is it up right now?* and *when did it go down, and for how long?*

## User workflows

1. **Sign up / log in.** The session is kept in an httpOnly cookie.
2. **Add a monitor:** a name and a public `http(s)` URL, plus optional settings (interval, method, timeout, expected status, how many failures before "down").
3. **Watch it.** The server checks every due monitor every 30 seconds. The dashboard shows each monitor as Up, Down, Pending or Paused.
4. **Investigate.** A monitor's page shows uptime, average and p95 response time and downtime for 24 h / 7 d / 30 d, a response-time chart, recent checks and incidents. *Check now* runs a check immediately.
5. **Manage:** edit, pause/resume or delete a monitor (its history is deleted with it).
6. **Share** `/status/<your-slug>`: a public page with an overall status, 30-day uptime bars per monitor and recent incidents, without URLs or error details.

## Features

- Sign up and log in: JWT in an httpOnly cookie, bcrypt-hashed passwords, rate-limited login
- Monitors: create, edit, pause/resume, delete, with validation on both the client and the server
- Background checker every 30 s: timeouts, redirects followed safely, readable error reasons
- Incidents open after N failures in a row and close on recovery, with at most one open incident per monitor
- Stats computed in MongoDB with aggregations: uptime %, average and p95 response time, chart data, downtime
- Public status page with 30-day daily uptime
- Security: CSRF header check, SSRF protection (private and local addresses blocked, re-checked after DNS and on every redirect), ownership checks on every query, helmet headers
- One consistent JSON error format and field-level validation messages
- Docker Compose setup, GitHub Actions CI, deployed on Vercel + Render + MongoDB Atlas

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, Vite, React Router 7, Axios, Tailwind CSS, Recharts, React Hook Form + Zod |
| Backend | Node.js 20, Express 4, Mongoose 9, Zod 4, JWT, bcrypt, node-cron, helmet, express-rate-limit |
| Database | MongoDB 7+ (Atlas in production) |
| Testing | Jest, Supertest, mongodb-memory-server, Vitest, React Testing Library |
| DevOps | Docker, Docker Compose, GitHub Actions, Vercel, Render |

## Architecture

```
Browser
  │  https://pulse-board-xi.vercel.app
  ▼
Vercel ── serves the React build
  │  /api/*  (rewrite, so the browser sees one site and the cookie is first-party)
  ▼
Render: Express API ─────────────────────────────▶ MongoDB Atlas
  routes → validate (Zod) → requireAuth            users, monitors,
        → controllers → services → models          checks (30-day TTL), incidents
  node-cron, every 30 s:
    claim due monitors → probe URL → save check → update status / incidents
```

```
server/src
├── config/        env validation (Zod), database connection
├── routes/        URL → middleware → controller
├── middleware/    auth, validation, CSRF, rate limit, error handler
├── controllers/   thin: read request, call service, send { success, data }
├── services/      business logic: monitors, checker, probe, incidents, stats, status page
├── models/        Mongoose schemas: User, Monitor, Check, Incident
├── validators/    Zod schemas
└── jobs/          scheduler

client/src
├── api/           one function per endpoint (axios)
├── context/       AuthProvider
├── hooks/         useAuth, useFetch
├── components/    forms, cards, chart, status badge, route guards
└── pages/         Login, Register, Dashboard, Monitor detail, Add/Edit, Public status
```

**Design decisions:**
- **Controllers stay thin and logic lives in services**, so the logic is tested directly and through the API.
- **Errors are thrown as `ApiError` and handled in one place** (`errorHandler`), so every error response has the same shape.
- **Each check claims its monitor with an atomic, expiring lock**, so the scheduler, "Check now" and several server instances never check one monitor at the same time.
- **The client always calls `/api` on its own site**: Vite's proxy in development, nginx in Docker, Vercel's rewrite in production. Calling another site directly would make the login cookie third-party, and Safari blocks those.

API reference: [docs/API.md](docs/API.md).

## Getting started

**Prerequisites:** Node.js 20+, and MongoDB 7.0+ (the stats use `$percentile`). Options B and C below don't need MongoDB installed.

### Option A: Docker
```bash
docker compose up --build
```
Open http://localhost:8080. nginx serves the app and forwards `/api` to the API container.

### Option B: No MongoDB installed (in-memory database)
```bash
cd server && npm install && npm run dev:memory
# second terminal
cd client && npm install && npm run dev        # http://localhost:5173
```
The first run downloads a MongoDB binary (~600 MB, shared with `npm test`). Data is lost when the API stops.

### Option C: Your own MongoDB
```bash
cd server
cp .env.example .env      # set MONGODB_URI and JWT_SECRET
npm install
npm run dev               # API on http://localhost:5000

# second terminal
cd client
npm install
npm run dev               # http://localhost:5173 (forwards /api to :5000)
```

## Deployment

MongoDB Atlas (database), Render (API, from [`render.yaml`](render.yaml)) and Vercel (client, from [`client/vercel.json`](client/vercel.json)). Step-by-step guide: [docs/DEPLOY.md](docs/DEPLOY.md).

## Testing

```bash
cd server && npm test      # 127 API and service tests (Jest + Supertest, in-memory MongoDB)
cd client && npm test      # 55 component and hook tests (Vitest + React Testing Library)
npm run lint               # in either folder
```

CI runs lint, tests and the client build on every push.

**What the tests cover:**

| Area | Examples |
|---|---|
| Auth | register/login/logout/me, duplicate email (any capitalization) → 409, same 401 message for a wrong password and an unknown email, tampered token, deleted user, rate limit → 429, hash never returned |
| Validation and errors | readable field messages, malformed JSON → 400, unknown route → 404, invalid id → 404 |
| Security | CSRF header required on writes, CORS preflight from another origin, SSRF: private, loopback, link-local, IPv6 and numeric-IP tricks blocked at save time, after DNS and on redirects |
| Monitors | owner-only access (someone else's monitor → 404), mass-assignment fields ignored, 20-monitor limit, URL change resets status |
| Checker | up/down state, failure threshold, one incident per outage, recovery with duration, timeouts, redirects, a DNS lookup that hangs, overlapping checks, lock expiry |
| Stats and status page | uptime, average and p95 numbers, 15-minute chart buckets, downtime clipped to the range, public page hides URLs, ids and error causes |
| Client | form validation and server field errors (with focus), login redirect back to the requested page, dashboard empty and error states, status page states, out-of-order responses ignored, formatting helpers |

The race-condition fixes were written test-first: each regression test failed before its fix (see [docs/CODE0_LOG.md](docs/CODE0_LOG.md), activities 3 and 5).

## Screenshots

Taken from a local instance seeded with demo data (a generated 30-day check history), so the charts and uptime bars have something to show.

| Dashboard | Monitor detail |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Monitor detail](docs/screenshots/monitor-detail.png) |

| Add a monitor (SSRF error) | Public status page |
|---|---|
| ![Add monitor](docs/screenshots/add-monitor.png) | ![Status page](docs/screenshots/status-page.png) |

## AI development with Code0

Code0 was used as a **reviewer at each stage**: after each part was built, it reviewed the code before the next part was started. Every finding was checked against the code before acting on it. Some were confirmed and fixed with tests written first, some were corrected (Code0 was wrong or overstated), and some were accepted as known limitations. Code0's own code changes were committed separately from the feature, so the history shows exactly what it contributed.

| # | Task | Code0 feature | Result |
|---|---|---|---|
| 1 | Security review of auth | Chat | Code0 said the cookie setup prevented CSRF. Checking showed that wasn't true for the deployed setup, so a CSRF header check was added with 6 tests. |
| 2 | Monitor API review | PR Reviewer, Security Reviewer | Ownership, validation and SSRF checks confirmed. One reviewer claim ("404 leaks existence") was wrong. Test gaps listed. |
| 3 | Bug hunt in the checker | Bug Hunter | 7 race and timeout bugs found. The 3 that could leave the system stuck (hung DNS stalls the scheduler, duplicate incidents, overlapping checks) were fixed test-first. |
| 4 | Stats and status page review | PR Reviewer, Security Reviewer | 3 changes kept (private caching, no ids on the public page, `allowDiskUse`). One stated reason corrected. |
| 5 | Frontend review | Chat | 8 findings, 4 fixed test-first (refresh race, tab semantics, accessible uptime bars, focus on server errors). One finding partly wrong. |

Full details of each activity (prompt, findings, what was checked, outcome): **[docs/CODE0_LOG.md](docs/CODE0_LOG.md)**.

## Known limitations

- On Render's free plan the API sleeps after 15 minutes without requests, and checks pause while it's asleep. A cron job pinging `/api/health` every 10 minutes keeps it awake ([docs/DEPLOY.md](docs/DEPLOY.md)).
- Every server instance polls MongoDB every 30 s. The per-monitor lock prevents double checks, but at large scale a real job queue would be better.
- A check's result, the monitor's status and its incident aren't written in one transaction (that needs a MongoDB replica set). If the server crashes in between, the next successful check closes any stray incident.
- If the server crashes after claiming a batch of due monitors, those monitors wait one extra interval.
- Only the HTTP status code is checked: no response-body keywords, SSL expiry or TCP checks.
- `fetch` resolves DNS again after the SSRF check, so a DNS server that changes its answer within milliseconds (DNS rebinding) could still get through. Closing that fully needs a custom HTTP agent that connects to the already-checked IP.
- Uptime is the share of successful checks, so changing a monitor's interval partway through a range weights periods differently. Status-page days are UTC days.
- Checks are kept for 30 days (TTL index). No email or Slack alerts yet.

## Future improvements

- Email / Slack / webhook alerts when an incident opens
- Keyword and SSL-certificate checks
- Check from several regions
