import { z } from 'zod';
import { isPrivateHost } from '../utils/urlSafety.js';

const toUrl = (value) => {
  try {
    return new URL(value);
  } catch {
    return null; // .url() already reports invalid URLs
  }
};

const url = z
  .string({ required_error: 'URL is required' })
  .trim()
  .max(2048, 'URL is too long')
  .url('Enter a valid URL, e.g. https://example.com/health')
  .refine((v) => {
    const u = toUrl(v);
    return !u || u.protocol === 'http:' || u.protocol === 'https:';
  }, 'URL must start with http:// or https://')
  .refine((v) => {
    const u = toUrl(v);
    return !u || !isPrivateHost(u.hostname);
  }, 'Local and private network addresses cannot be monitored');

const int = (label, min, max) =>
  z
    .number({ invalid_type_error: `${label} must be a number` })
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);

// Fields the user may set. Status, failure counters and owner are left out on
// purpose: Zod strips unknown keys, so a client can't set them (mass assignment).
const fields = {
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(60, 'Name must be at most 60 characters'),
  url,
  method: z.enum(['GET', 'HEAD'], { message: 'Method must be GET or HEAD' }),
  intervalSec: int('Interval', 30, 3600),
  timeoutMs: int('Timeout', 1000, 30000),
  expectedStatus: int('Expected status', 100, 599),
  failureThreshold: int('Failure threshold', 1, 10),
};

export const createMonitorSchema = z.object({
  name: fields.name,
  url: fields.url,
  method: fields.method.default('GET'),
  intervalSec: fields.intervalSec.default(60),
  timeoutMs: fields.timeoutMs.default(5000),
  expectedStatus: fields.expectedStatus.default(200),
  failureThreshold: fields.failureThreshold.default(3),
});

export const updateMonitorSchema = z
  .object(fields)
  .partial()
  .refine((data) => Object.keys(data).length > 0, 'Provide at least one field to update');

// Query strings arrive as text, so numbers are coerced.
const limit = (max, fallback) =>
  z.coerce
    .number({ invalid_type_error: 'Limit must be a number' })
    .int('Limit must be a whole number')
    .min(1, 'Limit must be at least 1')
    .max(max, `Limit must be at most ${max}`)
    .default(fallback);

export const statsQuerySchema = z.object({
  range: z.enum(['24h', '7d', '30d'], { message: 'Range must be 24h, 7d or 30d' }).default('24h'),
});

export const checksQuerySchema = z.object({ limit: limit(500, 50) });
export const incidentsQuerySchema = z.object({ limit: limit(100, 20) });
