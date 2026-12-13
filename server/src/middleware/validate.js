import { ApiError } from '../utils/ApiError.js';

// Usage: router.post('/', validate({ body: createMonitorSchema }), handler)
// Each part (body, query, params) is parsed with its Zod schema. The parsed
// value replaces the raw one, so handlers get trimmed, defaulted, typed data.
export const validate = (schemas) => (req, res, next) => {
  const details = [];

  for (const part of ['body', 'query', 'params']) {
    const schema = schemas[part];
    if (!schema) continue;

    const result = schema.safeParse(req[part]);
    if (result.success) {
      req[part] = result.data;
    } else {
      for (const issue of result.error.issues) {
        details.push({ field: issue.path.join('.') || part, message: issue.message });
      }
    }
  }

  if (details.length > 0) {
    return next(ApiError.badRequest('Request validation failed', details));
  }
  next();
};
