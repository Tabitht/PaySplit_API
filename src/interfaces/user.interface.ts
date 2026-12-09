import type { KycStatus } from '../generated/prisma/client.js';

import type { UserProfileDto, UpdateUserProfileDto } from '../dtos/user.dto.js';

export interface IUserProfileRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  countryCode: string | null;
  phoneNumber: string | null;
  emailVerifiedAt: Date | null;
  kycStatus: KycStatus | null;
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

  updateProfile(data: IUpdateUserProfile): Promise<IUserProfileRecord>;
}

export interface IUserProfileService {
  getProfile(userId: string): Promise<UserProfileDto>;

  updateProfile(
    userId: string,
    data: UpdateUserProfileDto,
  ): Promise<UserProfileDto>;
}
