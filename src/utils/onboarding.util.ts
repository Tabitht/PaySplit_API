import type {
  IOnboardingStatus,
  IUserProfileRecord,
} from '../interfaces/user.interface.js';

const getOnboardingStatus = (user: IUserProfileRecord): IOnboardingStatus => {
  const outstandingRequirements: string[] = [];

  if (!user.emailVerifiedAt) {
    outstandingRequirements.push('EMAIL_VERIFICATION');
  }

  if (!user.countryCode || !user.phoneNumber) {
    outstandingRequirements.push('PROFILE_COMPLETION');
  }

  if (user.kycStatus !== 'APPROVED') {
    outstandingRequirements.push('KYC_APPROVAL');
  }

  if (
    user.kycLivenessStatus !== 'PASSED' &&
    user.kycLivenessStatus !== 'NOT_REQUIRED'
  ) {
    outstandingRequirements.push('LIVENESS_VERIFICATION');
  }

  return {
    onboardingCompleted: outstandingRequirements.length === 0,
    outstandingRequirements,
  };
};

export default getOnboardingStatus;
