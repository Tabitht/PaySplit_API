import type { RequestHandler } from 'express';

import { AppError } from '../utils/appError.util.js';

export type UserRole = 'USER' | 'ADMIN';

const authorize = (...allowedRoles: UserRole[]): RequestHandler => {
  if (allowedRoles.length === 0) {
    throw new Error(
      'Authorization middleware requires at least one allowed role.',
    );
  }

  return (req, _res, next): void => {
    if (!req.auth) {
      return next(new AppError('Authentication is required.', 401));
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new AppError('You do not have permission to perform this action.', 403),
      );
    }

    next();
  };
};

export default authorize;
