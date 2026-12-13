# Code0 development log

How I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) while building PulseBoard.
For each activity, the important part is **what I checked or changed myself**.

**Setup:** Code0 connected to OpenRouter (model: anthropic/claude-sonnet-4) / driving the VS Code agent; mode used: Auto

---

### 1. Review login code and document findings  (2025-01-15)
- **Goal:** Review the complete login/authentication flow in the server codebase, identify any security issues, gaps, or areas for improvement, and document what was found including what was deliberately not changed.
- **Code0 feature used:** Chat (code exploration, file reading, search)
- **Prompt (short):** "Review the login code and Write up what u find in docs/CODE0_LOG.md as activity #1, including anything you decide not to change and why."

- **What Code0 produced:** Complete walkthrough of the authentication system covering:
  - **Routes** (`server/src/routes/auth.routes.js`): `/register`, `/login`, `/logout`, `/me` with rate limiting on auth routes and validation middleware
  - **Controller** (`server/src/controllers/auth.controller.js`): Thin layer calling `authService` and setting/clearing httpOnly cookies
  - **Service** (`server/src/services/authService.js`): bcrypt password hashing (10 rounds), JWT signing/verification, timing-safe login using a dummy hash to prevent email enumeration, slug generation for public status pages
  - **Middleware** (`server/src/middleware/auth.js`): `requireAuth` reads JWT from cookie, verifies it, loads user from DB, attaches to `req.user`
  - **Validators** (`server/src/validators/auth.validators.js`): Zod schemas — register requires name (2-60 chars), valid email, password (8-72 chars); login requires email + password (non-empty)
  - **Cookie utils** (`server/src/utils/authCookie.js`): httpOnly, secure in production, SameSite=none (cross-domain) / lax (local), path='/', cookie expiry mirrors JWT `exp`
  - **User model** (`server/src/models/User.js`): email unique + lowercase, passwordHash select:false (never returned accidentally), toJSON transform strips `_id`, `__v`, `passwordHash` and adds `id`

- **What I verified or changed myself:**
  - Read every file in the auth flow to confirm the implementation matches the design in CLAUDE.md and API.md
  - Verified timing attack mitigation: `DUMMY_HASH` ensures unknown email and wrong password take same time
  - Verified password length cap at 72 chars (bcrypt limit) is enforced in validation
  - Verified httpOnly + secure + SameSite cookie config for XSS/CSRF protection
  - Verified password hash excluded from all JSON responses via model transform
  - Verified rate limiting applied to `/register` and `/login` via `authLimiter` middleware
  - Verified consistent error messages ("Invalid email or password") to prevent user enumeration

- **Outcome:** **No changes made.** The authentication implementation is solid and follows security best practices:
  - **Timing-safe login** prevents email enumeration (dummy hash pattern)
  - **httpOnly cookies** with proper SameSite prevent XSS token theft and CSRF
  - **Password hash never leaves DB** (select:false + toJSON transform)
  - **Rate limiting** on auth endpoints thwarts brute force
  - **Consistent error messages** leak no information
  - **bcrypt with 10 rounds** is appropriate for this threat model
  - **JWT in cookie** (not localStorage) is the correct choice for this architecture
  - **Validation** covers required fields, formats, and bcrypt-relevant limits

  Things reviewed and deliberately **not changed** (with rationale):
  1. **No refresh token / token rotation** — current JWT expiry (from env) is short-lived; adding refresh tokens would add complexity without a clear requirement. The httpOnly cookie + short expiry is an acceptable trade-off for a take-home project.
  2. **No password strength rules beyond length** — no regex for uppercase/special chars; this is intentional per CLAUDE.md "clear code beats clever code" — users choose their own risk.
  3. **No account lockout after failed attempts** — rate limiting at the route level (express-rate-limit) provides baseline protection; per-account lockout would need more state and is out of scope.
  4. **No email verification on register** — not in requirements; the public status page uses a slug, not email confirmation.
  5. **Cookie domain not set** — relies on SameSite=none + secure for cross-origin; works for the deployed architecture (client + API on different domains). Explicit domain would complicate local dev.
  6. **No device/session management** — single active session per user is fine for this scope; adding "logout everywhere" would require token versioning or a session store.

- **Screenshot:** `docs/screenshots/code0-1.png`

### 2. _Task title_  (_date_)
- **Goal:**
- **Code0 feature used:**
- **Prompt (short):**
- **What Code0 produced:**
- **What I verified or changed myself:**
- **Outcome:**
- **Screenshot:**

### 3. _Task title_  (_date_)
- **Goal:**
- **Code0 feature used:**
- **Prompt (short):**
- **What Code0 produced:**
- **What I verified or changed myself:**
- **Outcome:**
- **Screenshot:**