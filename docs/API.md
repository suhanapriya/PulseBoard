# PulseBoard API

Base URL: `http://localhost:5000/api`. All bodies are JSON. Authenticated routes use an httpOnly `token` cookie.

## Response shape

```json
{ "success": true, "data": { } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "field": "url", "message": "…" }] } }
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid body/query, malformed JSON |
| 401 | `UNAUTHORIZED` | Missing or invalid token |
| 404 | `NOT_FOUND` | Unknown route, bad id, or a resource you don't own |
| 409 | `CONFLICT` | Duplicate (e.g. email) |
| 429 | `RATE_LIMITED` | Too many auth attempts |
| 500 | `INTERNAL_ERROR` | Unexpected error |

## Endpoints

### `GET /health` ✅
Returns `{ status: "ok", db: "connected" | "disconnected", uptimeSec }`.

_Add each endpoint here as you build it: method, path, auth, request body, example response._
