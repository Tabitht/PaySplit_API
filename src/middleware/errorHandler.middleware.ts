import type { ErrorRequestHandler } from 'express';

import { logger } from '../config/logger.js';
import { AppError } from '../utils/appError.util.js';

interface HttpParsingError {
  status: number;
  type: string;
}

const isJsonParsingError = (
  error: unknown,
): error is SyntaxError & HttpParsingError => {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  return (
    'status' in error &&
    error.status === 400 &&
    'type' in error &&
    error.type === 'entity.parse.failed'
  );
};

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
): void => {
  if (response.headersSent) {
    return;
  }

  if (isJsonParsingError(error)) {
    logger.warn({ err: error }, 'Request rejected: invalid JSON body.');

    response.status(400).json({
      success: false,
      message: 'Invalid JSON request body.',
    });

    return;
  }

  const isOperationalError = error instanceof AppError;

  const statusCode = isOperationalError ? error.statusCode : 500;

  const message = isOperationalError
    ? error.message
    : 'An unexpected error occurred.';

  if (!isOperationalError || statusCode >= 500) {
    logger.error({ err: error }, 'Request processing failed.');
  } else {
    logger.warn({ statusCode, message }, 'Request rejected.');
  }

  response.status(statusCode).json({
    success: false,
    message,
    ...(isOperationalError && error.errors ? { errors: error.errors } : {}),
  });
};
