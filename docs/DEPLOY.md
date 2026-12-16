# Deploying PulseBoard (free tier)

| Part | Host | Why |
|---|---|---|
| Database | **MongoDB Atlas** (M0, free) | Managed MongoDB 7/8 |
| API | **Render** (free web service) | Runs Node and the 30-second scheduler |
| Client | **Vercel** (free) | Serves the React build and forwards `/api/*` to Render |

```
Browser ──> https://<app>.vercel.app ──┬── static React files
                                       └── /api/*  ──rewrite──>  https://<api>.onrender.com/api/*  ──>  Atlas
```

**Why Vercel forwards `/api`:** the browser only ever talks to the Vercel site, so the login cookie is a normal first-party cookie (`SameSite=Lax`). If the client called `onrender.com` directly, the cookie would be third-party, which Safari blocks by default and Chrome may restrict, and login would fail for those visitors.

Sign in to Atlas, Render and Vercel with your GitHub account. Keep the passwords and connection strings out of git: they go only into the dashboards below.

---

## 1. MongoDB Atlas

1. Create a project, then **Create cluster → M0 (Free)**. Any region close to your Render region.
2. **Database Access → Add new database user.** Username e.g. `pulseboard`, use *Autogenerate secure password*, and keep it somewhere safe. Role: *Read and write to any database*.
3. **Network Access → Add IP address → Allow access from anywhere (`0.0.0.0/0`).** Render's free plan has no fixed outgoing IP, so it can't be allow-listed; the database password still protects it.
4. **Connect → Drivers** and copy the connection string. Put your password in, and add the database name `pulseboard` before the `?`:
   ```
   mongodb+srv://pulseboard:<password>@cluster0.xxxxx.mongodb.net/pulseboard?retryWrites=true&w=majority
   ```
   If the password has characters like `@ : / ? #`, URL-encode them (or generate a new password without them).

## 2. Render (API)

1. **New → Blueprint**, pick the `PulseBoard` repository. Render reads [`render.yaml`](../render.yaml).
2. It asks for two values:
   - `MONGODB_URI`: the Atlas string from step 1.
   - `CLIENT_ORIGIN`: you don't have the Vercel URL yet, so enter `https://example.com` for now (step 4 fixes it).
3. **Apply.** The first build takes a few minutes.
4. Open `https://<your-service>.onrender.com/api/health`. You should see `"status":"ok"` and `"db":"connected"`.

## 3. Point the client at your API

In [`client/vercel.json`](../client/vercel.json), replace `YOUR-RENDER-SERVICE` with your Render service name (the part before `.onrender.com`), then commit and push.

## 4. Vercel (client)

1. **Add New → Project**, import the `PulseBoard` repository.
2. **Root Directory: `client`.** Vercel detects Vite. Leave the build settings as they are and add no environment variables (the client calls `/api` by default).
3. **Deploy**, then copy the URL, e.g. `https://pulseboard-xyz.vercel.app`.
4. Back in **Render → your service → Environment**, set `CLIENT_ORIGIN` to that URL (no trailing slash) and save. Render redeploys.

## 5. Check it works

1. Open the Vercel URL. The first request can take up to a minute while the free Render service wakes up.
2. Sign up, add `https://example.com`, press **Check now**, and you should see it go **Up**.
3. Open your status page link in a private window (logged out). It should load.
4. Try logging in on a phone or in Safari too. That confirms the first-party cookie setup.

## 6. Keep the checker running (optional)

Render's free web services **sleep after 15 minutes without requests**, and the scheduler sleeps with them, so checks pause. To keep it awake, create a free job on a cron service (e.g. cron-job.org) that requests `https://<your-service>.onrender.com/api/health` every 10 minutes. One service running all month fits in Render's free monthly hours.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `502`/`504` or "Cannot reach the server" right after opening the site | The Render service is waking up. Wait a minute and refresh. |
| `/api/health` says `"db":"disconnected"` | Atlas *Network Access* doesn't allow `0.0.0.0/0`, the password is wrong, or it has unencoded special characters |
| Render deploy fails at startup with "Invalid environment configuration" | A variable is missing or wrong. The log names it. |
| Login seems to work but you're logged out immediately | `vercel.json` still says `YOUR-RENDER-SERVICE`, or you opened the `onrender.com` URL instead of the Vercel one |
| Everyone hits "Too many attempts" at once | `TRUST_PROXY` doesn't match the number of proxies, so all visitors share one IP for rate limiting. It's `2` for Vercel → Render. |
