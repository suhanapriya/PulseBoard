import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';

import { env } from './config/env.js';
import healthRoutes from './routes/health.routes.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

// Builds the app without calling listen(), so tests can import it directly.
export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  if (env.NODE_ENV !== 'test') app.use(morgan('dev'));

  app.use('/api', healthRoutes);
  // TODO: app.use('/api/auth', authRoutes);
  // TODO: app.use('/api/monitors', monitorRoutes);
  // TODO: app.use('/api/status', statusRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
