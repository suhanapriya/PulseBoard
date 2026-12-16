# PulseBoard

> Uptime and incident monitoring for your APIs and websites. Built on the MERN stack.

PulseBoard checks your endpoints on a schedule and records status codes and response times. When a check fails several times in a row, it opens an **incident**. When the endpoint recovers, it closes the incident. A dashboard shows uptime, response-time charts and an incident timeline. Each user also gets a shareable public status page.

**Live demo:** _TODO_ · **Video walkthrough:** _TODO_

[![CI](https://github.com/suhanapriya/PulseBoard/actions/workflows/ci.yml/badge.svg)](https://github.com/suhanapriya/PulseBoard/actions/workflows/ci.yml)

## The problem

Small teams and students deploy APIs to free hosting and often only learn a service is down when a user complains. PulseBoard answers two questions: *is it up right now?* and *when did it go down, and for how long?*

## Features

- [x] Sign up and log in (JWT in an httpOnly cookie, bcrypt-hashed passwords, rate-limited)
- [x] Add, edit, pause and delete HTTP monitors (URL, method, interval, timeout, expected status), with SSRF protection
- [x] Background checker every 30 s that records status code and response time, following redirects safely
- [x] Incidents open automatically after N failures in a row and close on recovery
- [x] "Check now" button endpoint (10 s cooldown)
- [x] Stats API: uptime %, average and p95 response time, chart data and downtime for 24h / 7d / 30d, computed with MongoDB aggregations
- [x] Dashboard with up/down summary; monitor page with uptime, average and p95 response time, a 24h / 7d / 30d response-time chart, recent checks and incidents (auto-refreshes every 30 s)
- [x] Public status page at `/status/:slug`, with a 30-day uptime history per monitor and no private details
- [x] Request validation (Zod) with one consistent error format
- [x] Docker Compose setup and GitHub Actions CI

## Tech stack

**Frontend:** React 18, Vite, React Router, Axios, Tailwind CSS, Recharts, React Hook Form + Zod
**Backend:** Node.js 20, Express 4, Mongoose, Zod, JWT, bcrypt, node-cron, helmet, express-rate-limit
**Database:** MongoDB
**Testing:** Jest, Supertest, mongodb-memory-server, Vitest, React Testing Library
**DevOps:** Docker, Docker Compose, GitHub Actions

## Architecture

```
┌──────────────┐   HTTPS/JSON    ┌───────────────────────────────┐      ┌──────────┐
│ React (Vite) │ ──────────────▶ │ Express API                   │ ───▶ │ MongoDB  │
│  pages, api/ │ ◀────────────── │ routes → controllers →        │ ◀─── │ users,   │
└──────────────┘  httpOnly JWT   │ services → models             │      │ monitors,│
                                 │                               │      │ checks,  │
                                 │ node-cron scheduler (30 s) ───┼─────▶│ incidents│
                                 │   └─ fetch() each due monitor │      └──────────┘
                                 └───────────────────────────────┘
```

- **routes** map URLs to controllers and attach `validate()` and `requireAuth` middleware
- **controllers** stay thin: read the request, call a service, send `{ success, data }`
- **services** hold the business logic, so they can be unit-tested without HTTP
- **errorHandler** is the only place error responses are sent

## Getting started

### Prerequisites
Node.js 20+, and **MongoDB 7.0+** (local, Docker, or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster). The stats use `$percentile`, which was added in MongoDB 7.0.

### Option A: Docker (one command)
```bash
docker compose up --build
```
App: http://localhost:8080 · API health: http://localhost:8080/api/health (nginx forwards `/api` to the server)

### Option B: Try it without installing MongoDB
```bash
cd server && npm install && npm run dev:memory   # API + throwaway in-memory MongoDB
cd client && npm install && npm run dev          # in a second terminal: http://localhost:5173
```
The first run downloads a MongoDB binary (~600 MB, shared with `npm test`). Data is lost when you stop the API.

### Option C: Run locally
```bash
# 1. API
cd server
cp .env.example .env        # then edit MONGODB_URI and JWT_SECRET
npm install
npm run dev                 # http://localhost:5000

# 2. Client (new terminal)
cd client
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

## Deployment

MongoDB Atlas (database), Render (API, from [`render.yaml`](render.yaml)) and Vercel (client, from [`client/vercel.json`](client/vercel.json)). Vercel forwards `/api/*` to Render, so the browser sees a single site and the login cookie stays first-party. Step by step: **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Testing

```bash
cd server && npm test       # API tests (Jest + Supertest, in-memory MongoDB)
cd client && npm test       # component tests (Vitest + React Testing Library)
npm run lint                # in either folder
```

_TODO: list what the tests cover (see the testing checklist in CLAUDE.md)._

## Screenshots

_TODO: dashboard, monitor detail, incident timeline, public status page (put images in `docs/screenshots/`)._

## AI development with Code0

_TODO: summary paragraph. Full details for each task are in [docs/CODE0_LOG.md](docs/CODE0_LOG.md)._

| # | Task | Code0 feature | What I verified myself |
|---|---|---|---|
| 1 | | | |
| 2 | | | |
| 3 | | | |

## API

See [docs/API.md](docs/API.md).

## Known limitations

- Each check takes a short-lived lock on its monitor (`checkLockedUntil`), so the scheduler, "check now" and several server instances never check one monitor at the same time. But every instance still polls MongoDB every 30 s; at large scale a real job queue would be better.
- Writing a check's result, the monitor's status and its incident isn't one transaction (that needs a MongoDB replica set). If the server crashes in between, the next successful check closes any stray open incident.
- If the server crashes after claiming a batch of due monitors but before checking them, those monitors wait one extra interval.
- Checks only the HTTP status code, not response body keywords, SSL expiry or TCP ports.
- SSRF protection resolves DNS and blocks private IPs before every request and redirect. `fetch` then resolves the name again itself, so a DNS server that answers differently within milliseconds (DNS rebinding) could still slip through. Closing that gap fully needs a custom HTTP agent that connects to the already-checked IP.
- Checks are kept for 30 days (MongoDB TTL index), then deleted automatically.
- No email or Slack alerts yet. Incidents show only in the UI.
- On Render's free plan the API sleeps after 15 minutes without requests, and checks pause while it's asleep. A cron job pinging `/api/health` every 10 minutes keeps it awake (see [docs/DEPLOY.md](docs/DEPLOY.md)).

## Future improvements

- Email/Slack/webhook alerts when an incident opens
- Keyword and SSL-certificate checks
- Multiple check regions
