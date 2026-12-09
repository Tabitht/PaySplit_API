import type { RequestHandler } from 'express';

import type { IAuthRepository } from '../interfaces/auth.interface.js';
import { verifyAccessToken } from '../utils/jwt.util.js';
import { AppError } from '../utils/appError.util.js';

const authenticate = (authRepository: IAuthRepository): RequestHandler => {
  return async (req, _res, next): Promise<void> => {
    try {
      const authorization = req.get('authorization');

      if (!authorization) {
        return next(new AppError('Authentication is required.', 401));
      }

      const bearerMatch = /^Bearer\s+(\S+)$/i.exec(authorization);

      if (!bearerMatch?.[1]) {
        return next(new AppError('Invalid authorization header.', 401));
      }

      const tokenPayload = await verifyAccessToken(bearerMatch[1]);

      if (!tokenPayload) {
        return next(new AppError('Invalid or expired access token.', 401));
      }

      const user = await authRepository.findUserById(tokenPayload.userId);

      if (!user) {
        return next(new AppError('Authentication is required.', 401));
      }

      if (user.status !== 'ACTIVE') {
        return next(new AppError('Your account is currently suspended.', 403));
      }

      req.auth = {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        status: user.status,
        countryCode: user.countryCode,
        phoneNumber: user.phoneNumber,
        avatarUrl: user.avatarUrl,
        emailVerifiedAt: user.emailVerifiedAt,
      };

      next();
    } catch (error: unknown) {
      next(error);
    }
  };
};

export default authenticate;
