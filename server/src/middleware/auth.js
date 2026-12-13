import { User } from '../models/User.js';
import { verifyToken } from '../services/authService.js';
import { AUTH_COOKIE } from '../utils/authCookie.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

// Protects a route: reads the JWT from the cookie, loads the user and
// puts them on req.user. Anything wrong gives 401.
export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies?.[AUTH_COOKIE];
  if (!token) throw ApiError.unauthorized();

  const userId = verifyToken(token);
  if (!userId) throw ApiError.unauthorized('Session expired, please log in again');

  // The account may have been deleted after the token was issued.
  const user = await User.findById(userId);
  if (!user) throw ApiError.unauthorized();

  req.user = user;
  next();
});
