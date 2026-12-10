import { userRepository } from './user.dependencies.js';
import type { RequestHandler } from 'express';

import OnboardingService from '../services/onboarding.service.js';
import requireCompletedOnboardingMiddleware from '../middleware/onboarding.middleware.js';

export const onboardingService = new OnboardingService(userRepository);

export const requireCompletedOnboarding: RequestHandler =
  requireCompletedOnboardingMiddleware(onboardingService);
