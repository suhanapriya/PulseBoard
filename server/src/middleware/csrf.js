import { ApiError } from '../utils/ApiError.js';

export const CSRF_HEADER = 'X-Requested-With';
export const CSRF_HEADER_VALUE = 'PulseBoard';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF protection for cookie auth: a second layer on top of the cookie's SameSite setting.
// SameSite=Lax already stops other sites' POSTs from carrying the cookie, but if the
// API is ever deployed with COOKIE_SAME_SITE=none (client on a different site),
// the browser would attach the cookie to requests other websites trigger.
// A plain form or link cannot add custom headers, and a script on another site that tries
// makes the browser ask our API first (a CORS preflight), which CORS refuses for
// any origin except CLIENT_ORIGIN. So requiring a custom header on every
// state-changing request means a forged cross-site request never gets through.
export function requireCsrfHeader(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  if (req.get(CSRF_HEADER) !== CSRF_HEADER_VALUE) {
    return next(ApiError.forbidden(`Missing or invalid ${CSRF_HEADER} header`));
  }
  next();
}
