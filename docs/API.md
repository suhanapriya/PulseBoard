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

_Add each endpoint here as you build it: method, path, auth, request body, example response._
