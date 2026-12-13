import { Router } from 'express';
import { register, login, logout, me } from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { registerSchema, loginSchema } from '../validators/auth.validators.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAuthRouter({ authLimiter }) {
  const router = Router();

  router.post('/register', authLimiter, validate({ body: registerSchema }), asyncHandler(register));
  router.post('/login', authLimiter, validate({ body: loginSchema }), asyncHandler(login));
  router.post('/logout', logout);
  router.get('/me', requireAuth, me);

  return router;
}
