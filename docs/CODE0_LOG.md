# Code0 development log

How I used the [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) while building PulseBoard.
For each activity, the important part is **what I checked or changed myself**.

**Setup:** Code0 connected to OpenRouter (model: `anthropic/claude-sonnet-4`), Auto mode. Claude Code was also used during development, and its role is noted wherever it was involved.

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
  - **CSRF claim: wrong for this setup.** A second review with Claude Code questioned it, and the cookie code confirms it: `authCookie.js` sets `sameSite: isProduction ? 'none' : 'lax'`. In production the client (Vercel) and API (Render) are on different domains, so the cookie has to be `SameSite=None`, and then the browser *does* attach it to requests other websites trigger. A malicious page could have sent POST requests as a logged-in user, for example to pause their monitors.
  - **"Short-lived JWT": inaccurate.** `JWT_EXPIRES_IN` is 7 days. That's kept as is: refresh tokens are out of scope here, and the cookie is httpOnly.
  - **Agreed** with Code0's other "deliberately not changed" points: no refresh tokens, no password-complexity rules beyond length, no per-account lockout (IP rate limiting covers the basics), no email verification, no session management. All are out of scope for this project.

- **Change made:**
  - New `server/src/middleware/csrf.js`: every POST/PUT/PATCH/DELETE must send `X-Requested-With: PulseBoard`, or it gets `403`. Forms and links on other sites can't add custom headers. A script on another site makes the browser ask first (a CORS preflight), and CORS only allows `CLIENT_ORIGIN`.
  - The axios client sends the header by default.
  - 6 new tests in `server/tests/csrf.test.js`: no header, a fake cross-site form, a wrong value, the correct header, and a preflight from another origin.
  - First tried requiring `Content-Type: application/json`. Dropped it because axios sends no Content-Type on bodyless requests (logout, pause), so those would have been blocked.

- **Outcome:** One real security fix in commit `e657a6a`. All 24 server tests pass. Lesson: an AI review that says "no changes needed" still needs checking against how the app is actually deployed.

- **Screenshot:** _To add: `docs/screenshots/code0-1.png`_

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