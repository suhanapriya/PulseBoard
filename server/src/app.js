import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';

import { env } from './config/env.js';
import healthRoutes from './routes/health.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import monitorRoutes from './routes/monitor.routes.js';
import statusRoutes from './routes/status.routes.js';
import { createAuthLimiter } from './middleware/rateLimit.js';
import { requireCsrfHeader } from './middleware/csrf.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

// Builds the app without calling listen(), so tests can import it directly.
// Options let tests swap in a stricter rate limit.
export function createApp({ authLimiter = createAuthLimiter() } = {}) {
  const app = express();

  // Behind proxies (Render, Vercel, nginx), read the real client IP from
  // X-Forwarded-For so rate limiting works per visitor. See TRUST_PROXY in config/env.js.
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(requireCsrfHeader);
  if (env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.use('/api', healthRoutes);
  app.use('/api/auth', createAuthRouter({ authLimiter }));
  app.use('/api/monitors', monitorRoutes);
  app.use('/api/status', statusRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
