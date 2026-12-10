import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

import { AppError } from '../utils/appError.util.js';

const validateBody = (schema: ZodType): RequestHandler => {
  return (req, _res, next): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : 'body',
        message: issue.message,
      }));

      next(new AppError('Request validation failed.', 400, true, errors));
      return;
    }

    req.body = result.data;
    next();
  };
};

export default validateBody;
