import { Router } from 'express';
import * as monitors from '../controllers/monitor.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createMonitorSchema,
  updateMonitorSchema,
  statsQuerySchema,
  checksQuerySchema,
  incidentsQuerySchema,
} from '../validators/monitor.validators.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Every monitor route needs a logged-in user.
router.use(requireAuth);

router.get('/', asyncHandler(monitors.list));
router.post('/', validate({ body: createMonitorSchema }), asyncHandler(monitors.create));
router.get('/:id', asyncHandler(monitors.getOne));
router.patch('/:id', validate({ body: updateMonitorSchema }), asyncHandler(monitors.update));
router.delete('/:id', asyncHandler(monitors.remove));
router.post('/:id/check', asyncHandler(monitors.checkNow));
router.get('/:id/stats', validate({ query: statsQuerySchema }), asyncHandler(monitors.stats));
router.get('/:id/checks', validate({ query: checksQuerySchema }), asyncHandler(monitors.checks));
router.get(
  '/:id/incidents',
  validate({ query: incidentsQuerySchema }),
  asyncHandler(monitors.incidents),
);
router.post('/:id/pause', asyncHandler(monitors.pause));
router.post('/:id/resume', asyncHandler(monitors.resume));

export default router;
