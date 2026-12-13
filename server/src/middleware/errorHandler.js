import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';
import { env } from '../config/env.js';

// Convert any thrown error into an ApiError so every response has one shape.
function normalize(err) {
  if (err instanceof ApiError) return err;

  // Malformed JSON body (thrown by express.json())
  if (err.type === 'entity.parse.failed') {
    return ApiError.badRequest('Request body is not valid JSON');
  }

  // An invalid ObjectId means the resource cannot exist
  if (err instanceof mongoose.Error.CastError) {
    return ApiError.notFound();
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return ApiError.badRequest('Validation failed', details);
  }

  // Unique index violation, e.g. an email already registered
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'field';
    return ApiError.conflict(`${field} already exists`);
  }

  return null;
}

// Express treats a 4-argument function as error middleware, so `next` must stay.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const apiError = normalize(err);

  if (!apiError) {
    logger.error('Unhandled error:', err);
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: env.NODE_ENV === 'production' ? 'Something went wrong' : err.message,
      },
    });
  }

  res.status(apiError.statusCode).json({
    success: false,
    error: {
      code: apiError.code,
      message: apiError.message,
      ...(apiError.details && { details: apiError.details }),
    },
  });
}
