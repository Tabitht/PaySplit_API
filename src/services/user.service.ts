import type { Logger } from 'pino';

import type {
  IUserProfileRepository,
  IUserProfileService,
  IUserProfileRecord,
} from '../interfaces/user.interface.js';

import type { UpdateUserProfileDto, UserProfileDto } from '../dtos/user.dto.js';

import { AppError } from '../utils/appError.util.js';
import getOnboardingStatus from '../utils/onboarding.util.js';

class UserService implements IUserProfileService {
  constructor(
    private readonly userRepository: IUserProfileRepository,
    private readonly logger: Logger,
  ) {}

  private toProfileDto(user: IUserProfileRecord): UserProfileDto {
    const onboarding = getOnboardingStatus(user);

    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      countryCode: user.countryCode,
      phoneNumber: user.phoneNumber,
      emailVerifiedAt: user.emailVerifiedAt,
      onboardingCompleted: onboarding.onboardingCompleted,
      outstandingRequirements: onboarding.outstandingRequirements,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async getProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.userRepository.findProfileByUserId(userId);

    if (!user) {
      throw new AppError('User account was not found.', 404);
    }

    return this.toProfileDto(user);
  }

  async updateProfile(
    userId: string,
    data: UpdateUserProfileDto,
  ): Promise<UserProfileDto> {
    const existingUser = await this.userRepository.findProfileByUserId(userId);

    if (!existingUser) {
      throw new AppError('User account was not found.', 404);
    }

    if (!existingUser.emailVerifiedAt) {
      throw new AppError(
        'Please verify your email address before completing your profile.',
        403,
      );
    }

    if (
      existingUser.kycStatus !== null &&
      existingUser.kycStatus !== 'NOT_STARTED'
    ) {
      throw new AppError(
        'Your profile cannot be changed after KYC verification has started.',
        409,
      );
    }

    try {
      const updatedUser = await this.userRepository.updateProfile({
        userId,
        countryCode: data.countryCode,
        phoneNumber: data.phoneNumber,
      });

      this.logger.info(
        {
          userId,
          countryCode: updatedUser.countryCode,
        },
        'user.profile.updated',
      );

      return this.toProfileDto(updatedUser);
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new AppError(
          'This phone number is already associated with another account.',
          409,
        );
      }

      throw error;
    }
  }
}

export default UserService;
