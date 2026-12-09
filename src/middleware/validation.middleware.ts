import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

import { AppError } from '../utils/appError.util.js';

const validateBody = (schema: ZodType): RequestHandler => {
  return (req, _res, next): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      next(new AppError('Request validation failed.', 400));
      return;
    }

    req.body = result.data;
    next();
  };
};

export default validateBody;
