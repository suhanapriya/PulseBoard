import { api } from './client.js';

const base = '/monitors';

export const listMonitors = () => api.get(base).then((data) => data.monitors);
export const getMonitor = (id) => api.get(`${base}/${id}`).then((data) => data.monitor);
export const createMonitor = (fields) => api.post(base, fields).then((data) => data.monitor);
export const updateMonitor = (id, fields) =>
  api.patch(`${base}/${id}`, fields).then((data) => data.monitor);
export const deleteMonitor = (id) => api.delete(`${base}/${id}`);
export const pauseMonitor = (id) => api.post(`${base}/${id}/pause`).then((data) => data.monitor);
export const resumeMonitor = (id) => api.post(`${base}/${id}/resume`).then((data) => data.monitor);

// Returns { check, monitor }
export const checkNow = (id) => api.post(`${base}/${id}/check`);

export const getStats = (id, range) =>
  api.get(`${base}/${id}/stats`, { params: { range } }).then((data) => data.stats);
export const getChecks = (id, limit = 20) =>
  api.get(`${base}/${id}/checks`, { params: { limit } }).then((data) => data.checks);
export const getIncidents = (id, limit = 10) =>
  api.get(`${base}/${id}/incidents`, { params: { limit } }).then((data) => data.incidents);
