# PulseBoard API

Base URL: `http://localhost:5000/api`. All bodies are JSON. Authenticated routes use an httpOnly `token` cookie.

**CSRF:** every `POST`, `PUT`, `PATCH` and `DELETE` must send the header `X-Requested-With: PulseBoard`, or it gets `403`. Other websites can't add this header without a CORS preflight, which the API refuses for any origin except the client's. The client's axios instance sends it automatically.

## Response shape

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "url", "message": "…" }] } }
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid body/query, malformed JSON |
| 401 | `UNAUTHORIZED` | Missing or invalid token |
| 403 | `FORBIDDEN` | Write request without the `X-Requested-With: PulseBoard` header |
| 404 | `NOT_FOUND` | Unknown route, bad id, or a resource you don't own |
| 409 | `CONFLICT` | Duplicate (e.g. email) |
| 429 | `RATE_LIMITED` | Too many auth attempts |
| 500 | `INTERNAL_ERROR` | Unexpected error |

## Endpoints

### `GET /health` ✅
Returns `{ status: "ok", db: "connected" | "disconnected", uptimeSec }`.

### `POST /auth/register` ✅
Rate limited (20 / 15 min per IP). Sets the `token` cookie.

```json
// request
{ "name": "Alice Doe", "email": "alice@example.com", "password": "at-least-8-chars" }
// 201
{ "success": true, "data": { "user": { "id": "…", "name": "Alice Doe", "email": "alice@example.com", "statusSlug": "alice-doe-3f9a", "createdAt": "…", "updatedAt": "…" } } }
```
Errors: `400` invalid fields (name 2–60 chars, valid email, password 8–72 chars), `409` email already registered.

### `POST /auth/login` ✅
Rate limited. Body `{ "email", "password" }`. Sets the `token` cookie and returns `{ user }`.
Errors: `400` missing fields, `401` "Invalid email or password" (same message whether the email exists or not).

### `POST /auth/logout` ✅
Clears the cookie. Returns `{ "success": true, "data": null }`.

### `GET /auth/me` 🔒 ✅
Returns `{ user }` for the logged-in user. `401` if the cookie is missing, expired, tampered with, or the user no longer exists.

## Monitors 🔒

All monitor routes need the auth cookie. You only ever see your own monitors: another user's monitor, or an invalid id, returns `404`.

### `GET /monitors` ✅
Returns `{ monitors: [...] }`, newest first.

### `POST /monitors` ✅
```json
// request (only name and url are required)
{ "name": "Example API", "url": "https://example.com/health", "method": "GET",
  "intervalSec": 60, "timeoutMs": 5000, "expectedStatus": 200, "failureThreshold": 3 }
// 201
{ "success": true, "data": { "monitor": { "id": "…", "owner": "…", "name": "Example API",
  "url": "https://example.com/health", "method": "GET", "intervalSec": 60, "timeoutMs": 5000,
  "expectedStatus": 200, "failureThreshold": 3, "isPaused": false, "status": "pending",
  "consecutiveFailures": 0, "lastCheckedAt": null, "nextCheckAt": "…", "createdAt": "…", "updatedAt": "…" } } }
```

| Field | Rule | Default |
|---|---|---|
| `name` | 1–60 chars | required |
| `url` | `http://` or `https://`; local/private addresses rejected (SSRF protection) | required |
| `method` | `GET` or `HEAD` | `GET` |
| `intervalSec` | 30–3600 | 60 |
| `timeoutMs` | 1000–30000 | 5000 |
| `expectedStatus` | 100–599 | 200 |
| `failureThreshold` | 1–10 failed checks in a row before an incident | 3 |

Fields like `owner`, `status` and `consecutiveFailures` are ignored if sent.
Errors: `400` invalid fields, `409 LIMIT_REACHED` at 20 monitors per user.

### `GET /monitors/:id` ✅
Returns `{ monitor }`.

### `PATCH /monitors/:id` ✅
Any subset of the fields above (at least one). Changing `url` resets `status` to `pending` and schedules a check right away. Returns `{ monitor }`.

### `DELETE /monitors/:id` ✅
Returns `{ "success": true, "data": null }`.

### `POST /monitors/:id/check` ✅
Runs a check right away and returns `{ check, monitor }`:
```json
{ "check": { "id": "…", "monitor": "…", "ok": false, "statusCode": 503, "responseTimeMs": 231,
  "error": "Expected status 200, got 503", "checkedAt": "…" },
  "monitor": { "…": "…", "status": "down", "consecutiveFailures": 3 } }
```
`429` if the monitor was checked in the last 10 seconds. `409 CHECK_IN_PROGRESS` if a check of this monitor is already running (from the scheduler or another "check now").

**How a check works:** request the URL with the monitor's method, following up to 5 redirects. Every hop is DNS-resolved and rejected if it points at a private IP. The check passes if the final status equals `expectedStatus`. After `failureThreshold` failures in a row the monitor goes `down` and one incident opens. The next success sets it back to `up` and resolves the incident.

### `GET /monitors/:id/stats?range=24h|7d|30d` ✅
Computed in MongoDB with one aggregation (`$facet`, `$dateTrunc`, `$percentile`; needs MongoDB 7.0+). The default range is `24h`.
```json
{ "stats": { "range": "24h", "from": "…", "to": "…", "totalChecks": 1440,
  "uptimePercent": 99.86, "avgResponseMs": 212, "p95ResponseMs": 480,
  "incidents": { "count": 1, "totalDowntimeMs": 180000 },
  "series": [ { "time": "…", "checks": 15, "uptimePercent": 100, "avgResponseMs": 205 } ] } }
```
- Uptime = successful checks ÷ all checks. Average and p95 only count checks that got a response.
- `series` has one point per 15 min (24h), 6 h (7d) or 1 day (30d). Periods with no checks are left out.
- Downtime only counts the part of each incident inside the range. Open incidents count up to now.
- With no checks, values are `null`, not 0.

### `GET /monitors/:id/checks?limit=50` ✅
The latest checks, newest first. `limit` 1–500, default 50.

### `GET /monitors/:id/incidents?limit=20` ✅
The latest incidents, newest first. `limit` 1–100, default 20.

### `POST /monitors/:id/pause` · `POST /monitors/:id/resume` ✅
Pause stops checks. Resume schedules a check right away. Both return `{ monitor }`.

## Public status page

### `GET /status/:slug` ✅
No login needed. Rate limited to 60 requests/min per IP. `Cache-Control: private, max-age=30`: browsers may reuse it for 30 s, shared caches (CDNs, proxies) may not. The slug is case-insensitive.
```json
{ "page": { "name": "Alice", "slug": "alice-3f9a" },
  "overall": "degraded",
  "generatedAt": "…",
  "monitors": [ { "name": "API", "status": "up", "lastCheckedAt": "…",
    "uptime24h": 99.9, "daily": [ { "date": "2026-11-15", "uptimePercent": null }, "… 30 days, oldest first …" ] } ],
  "recentIncidents": [ { "id": "…", "monitorName": "Web", "startedAt": "…", "resolvedAt": null, "durationMs": null } ] }
```
- `overall`: `operational` (nothing down), `degraded` (some down), `down` (all down), `unknown` (nothing checked yet). Paused and pending monitors don't count.
- `status` per monitor: `up`, `down`, `pending` or `paused`.
- **Deliberately left out**, because the page is public: URLs (they may reveal internal endpoints), monitor ids, owner, settings, and incident causes (error text can leak infrastructure details, e.g. internal IPs).
- `404` for an unknown slug.
