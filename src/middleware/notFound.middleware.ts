import type { NextFunction, Request, Response } from 'express';

import { AppError } from '../utils/appError.util.js';

export const notFoundHandler = (
  request: Request,
  _response: Response,
  next: NextFunction,
): void => {
  next(
    new AppError(
      `Route ${request.method} ${request.originalUrl} not found.`,
      404,
    ),
  );
};
