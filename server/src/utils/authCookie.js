import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const AUTH_COOKIE = 'token';

const baseOptions = {
  httpOnly: true, // JavaScript in the browser can't read it, so an XSS bug can't steal it
  secure: env.COOKIE_SECURE, // HTTPS only (on by default in production)
  // 'lax' by default: the deployed client reaches the API through Vercel's /api
  // proxy, so the browser sees one site and the cookie is first-party.
  // See COOKIE_SAME_SITE in config/env.js.
  sameSite: env.COOKIE_SAME_SITE,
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
