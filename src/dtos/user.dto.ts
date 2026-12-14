import type { IUserProfileRecord } from '../interfaces/user.interface.js';

export type UpdateUserProfileDto = {
  countryCode: string;
  phoneNumber: string;
};

export interface CloseAccountDto {
  password: string;
  confirmation: 'CLOSE_ACCOUNT';
}

export interface UserProfileDto extends Omit<
  IUserProfileRecord,
  'kycStatus' | 'kycLivenessStatus'
> {
  onboardingCompleted: boolean;
  outstandingRequirements: string[];
}
