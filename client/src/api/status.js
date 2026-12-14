import { api } from './client.js';

export const getStatusPage = (slug) => api.get(`/status/${encodeURIComponent(slug)}`);
