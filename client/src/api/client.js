import axios from 'axios';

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
    return Promise.reject(err);
  },
);
