import axios from 'axios';

export const SESSION_EXPIRED_EVENT = 'pulseboard:session-expired';

// One axios instance for the whole app.
// withCredentials sends the httpOnly auth cookie on every request.
// The X-Requested-With header is the server's CSRF check (see server/src/middleware/csrf.js).
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  withCredentials: true,
  timeout: 10000,
  headers: { 'X-Requested-With': 'PulseBoard' },
});

// Unwrap the server's { success, data } / { success, error } shape so callers
// get the data directly, or a simple Error with message, code and details.
api.interceptors.response.use(
  (response) => response.data.data,
  (error) => {
    const apiError = error.response?.data?.error;
    const err = new Error(apiError?.message || 'Cannot reach the server. Is the API running?');
    err.status = error.response?.status;
    err.code = apiError?.code;
    err.details = apiError?.details;

    // The session expired while using the app: tell AuthProvider so it can send the
    // user to the login page. (Not for /auth/* calls, which handle 401 themselves.)
    if (err.status === 401 && !error.config?.url?.startsWith('/auth/')) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    return Promise.reject(err);
  },
);
