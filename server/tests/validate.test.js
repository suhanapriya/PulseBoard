import { jest } from '@jest/globals';
import { z } from 'zod';
import { validate } from '../src/middleware/validate.js';
import { ApiError } from '../src/utils/ApiError.js';

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  intervalSec: z.coerce.number().min(30).default(60),
});

describe('validate middleware', () => {
  it('replaces req.body with parsed data and calls next()', () => {
    const req = { body: { name: '  API  ' } };
    const next = jest.fn();

    validate({ body: schema })(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.body).toEqual({ name: 'API', intervalSec: 60 });
  });

  it('passes an ApiError with field details on failure', () => {
    const req = { body: { name: '', intervalSec: 5 } };
    const next = jest.fn();

    validate({ body: schema })(req, {}, next);

    const err = next.mock.calls[0][0];
    expect(err).toBeInstanceOf(ApiError);
    expect(err.statusCode).toBe(400);
    expect(err.details.map((d) => d.field)).toEqual(['name', 'intervalSec']);
  });
});
