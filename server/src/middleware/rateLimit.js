import rateLimit from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

// Slows down password guessing: at most 20 login/register attempts
// per IP every 15 minutes. The limit is a parameter so tests can use a small one.
export function createAuthLimiter({ limit = 20, windowMs = 15 * 60 * 1000 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7', // sends RateLimit-* headers so clients know when to retry
    legacyHeaders: false,
    handler: (req, res, next) => {
      next(new ApiError(429, 'RATE_LIMITED', 'Too many attempts, please try again later'));
    },
  });
}
