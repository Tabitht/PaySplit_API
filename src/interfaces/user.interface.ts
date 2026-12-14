import type {
  KycLivenessStatus,
  KycStatus,
} from '../generated/prisma/client.js';

export interface IUserProfileRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  countryCode: string | null;
  phoneNumber: string | null;
  emailVerifiedAt: Date | null;
  kycStatus: KycStatus | null;
  kycLivenessStatus: KycLivenessStatus | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IUpdateUserProfile {
  userId: string;
  countryCode: string;
  phoneNumber: string;
}

export interface IUserProfileRepository {
  findProfileByUserId(userId: string): Promise<IUserProfileRecord | null>;
  findPasswordHashByUserId(userId: string): Promise<string | null>;
  updateProfile(data: IUpdateUserProfile): Promise<IUserProfileRecord>;
  closeAccount(userId: string, closedAt: Date): Promise<boolean>;
}

export interface IOnboardingStatus {
  onboardingCompleted: boolean;
  outstandingRequirements: string[];
}

export interface IOnboardingService {
  getOnboardingStatus(userId: string): Promise<IOnboardingStatus>;
}

export interface IUserProfileService {
  getProfile(
    userId: string,
  ): Promise<import('../dtos/user.dto.js').UserProfileDto>;
  updateProfile(
    userId: string,
    data: import('../dtos/user.dto.js').UpdateUserProfileDto,
  ): Promise<import('../dtos/user.dto.js').UserProfileDto>;
  closeAccount(
    userId: string,
    data: import('../dtos/user.dto.js').CloseAccountDto,
  ): Promise<void>;
}
