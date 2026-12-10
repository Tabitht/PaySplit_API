import type { ErrorRequestHandler } from 'express';

import { logger } from '../config/logger.js';
import { AppError } from '../utils/appError.util.js';

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
): void => {
  if (response.headersSent) {
    return;
  }

  const isOperationalError = error instanceof AppError;

  const statusCode = isOperationalError ? error.statusCode : 500;

  const message = isOperationalError
    ? error.message
    : 'An unexpected error occurred.';

  if (!isOperationalError || statusCode >= 500) {
    logger.error({ err: error }, 'Request processing failed.');
  }

  response.status(statusCode).json({
    success: false,
    message,
    ...(isOperationalError && error.errors ? { errors: error.errors } : {}),
  });
};
