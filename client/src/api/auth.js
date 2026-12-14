import { api } from './client.js';

export const getMe = () => api.get('/auth/me').then((data) => data.user);
export const login = (credentials) =>
  api.post('/auth/login', credentials).then((data) => data.user);
export const register = (details) => api.post('/auth/register', details).then((data) => data.user);
export const logout = () => api.post('/auth/logout');
