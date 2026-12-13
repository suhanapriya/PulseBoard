import { ApiError } from '../utils/ApiError.js';

export const CSRF_HEADER = 'X-Requested-With';
export const CSRF_HEADER_VALUE = 'PulseBoard';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF protection for cookie auth.
// In production the auth cookie is SameSite=None, so the browser attaches it even
// when another website submits a form or makes a request to our API.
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
