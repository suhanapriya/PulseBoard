import { Router } from 'express';
import { dbState } from '../config/db.js';

const router = Router();

// Liveness check used by Docker, the hosting platform and the client.
router.get('/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      db: dbState(),
      uptimeSec: Math.round(process.uptime()),
    },
  });
});

export default router;
