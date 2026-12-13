import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const AUTH_COOKIE = 'token';

const isProduction = env.NODE_ENV === 'production';

const baseOptions = {
  httpOnly: true, // JavaScript in the browser can't read it, so an XSS bug can't steal it
  secure: isProduction, // HTTPS only in production
  // The deployed client and API live on different domains, which needs 'none' (plus secure).
  // Locally both are on localhost, where 'lax' works over plain HTTP.
  sameSite: isProduction ? 'none' : 'lax',
  path: '/',
};

export function setAuthCookie(res, token) {
  // Expire the cookie at the same moment as the token inside it.
  const { exp } = jwt.decode(token);
  res.cookie(AUTH_COOKIE, token, { ...baseOptions, expires: new Date(exp * 1000) });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, baseOptions);
}
