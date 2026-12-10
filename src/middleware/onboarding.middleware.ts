import type { RequestHandler } from 'express';

import type { IOnboardingService } from '../interfaces/user.interface.js';

import { AppError } from '../utils/appError.util.js';

const requireCompletedOnboarding = (
  onboardingService: IOnboardingService,
): RequestHandler => {
  return async (req, _res, next): Promise<void> => {
    try {
      const userId = req.auth?.id;

      if (!userId) {
        throw new AppError('Authentication is required.', 401);
      }

      const onboarding = await onboardingService.getOnboardingStatus(userId);

      if (!onboarding.onboardingCompleted) {
        throw new AppError(
          `Complete your onboarding before performing this action. Outstanding requirements: ${onboarding.outstandingRequirements.join(', ')}.`,
          403,
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

export default requireCompletedOnboarding;
