import type {
  IOnboardingService,
  IOnboardingStatus,
  IUserProfileRepository,
} from '../interfaces/user.interface.js';

import { AppError } from '../utils/appError.util.js';
import getOnboardingStatus from '../utils/onboarding.util.js';

class OnboardingService implements IOnboardingService {
  constructor(private readonly userRepository: IUserProfileRepository) {}

  async getOnboardingStatus(userId: string): Promise<IOnboardingStatus> {
    const user = await this.userRepository.findProfileByUserId(userId);

    if (!user) {
      throw new AppError('User account was not found.', 404);
    }

    return getOnboardingStatus(user);
  }
}

export default OnboardingService;
