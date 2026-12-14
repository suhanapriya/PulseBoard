import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getPublicStatus } from '../services/statusService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

// Public and unauthenticated, so limit how often one IP can trigger the aggregations.
const statusLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res, next) =>
    next(new ApiError(429, 'RATE_LIMITED', 'Too many requests, please try again shortly')),
});

router.get(
  '/:slug',
  statusLimiter,
  asyncHandler(async (req, res) => {
    const status = await getPublicStatus(req.params.slug.toLowerCase());
    // Let browsers cache the page for 30 s; private so no shared cache (CDN/proxy) stores it.
    res.set('Cache-Control', 'private, max-age=30');
    res.json({ success: true, data: status });
  }),
);

export default router;
