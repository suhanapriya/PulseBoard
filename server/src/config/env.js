import 'dotenv/config';
import { z } from 'zod';

// Validate configuration once at startup so a missing variable fails loudly
// here instead of causing a confusing error deep inside a request.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),

  // How many proxies sit in front of the app. Express then reads the real client
  // IP from X-Forwarded-For, which the rate limiter needs. Render alone = 1;
  // Vercel forwarding /api to Render = 2; Docker's nginx = 1.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),

  // 'lax' works whenever the browser sees the API on the same site as the page,
  // which is the case with the Vercel /api proxy, Docker's nginx and local dev.
  // Use 'none' only if the API is called directly from another site; browsers then
  // treat it as a third-party cookie, which Safari blocks by default.
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  // HTTPS-only cookie. Defaults to true in production; set false for Docker on plain http.
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  console.error('Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

const data = parsed.data;
const cookieSecure =
  data.COOKIE_SECURE === undefined ? data.NODE_ENV === 'production' : data.COOKIE_SECURE === 'true';

// Browsers reject SameSite=None cookies that aren't Secure, so catch that here.
if (data.COOKIE_SAME_SITE === 'none' && !cookieSecure) {
  console.error('Invalid environment configuration:');
  console.error('  - COOKIE_SAME_SITE=none needs COOKIE_SECURE=true (browsers require it)');
  process.exit(1);
}

export const env = { ...data, COOKIE_SECURE: cookieSecure };
