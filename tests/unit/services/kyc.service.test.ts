import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import pino from 'pino';

import {
  KycIdentityType,
  KycLivenessStatus,
  KycProvider,
  KycStatus,
} from '../../../src/generated/prisma/client.js';

import KycService from '../../../src/services/kyc.service.js';

import type { IAuthRepository } from '../../../src/interfaces/auth.interface.js';
import type {
  IKycProfileWithAttempts,
  IKycRepository,
  IKycSubmissionTransactionResult,
} from '../../../src/interfaces/kyc.interface.js';
import type { IDojahIdentityClient } from '../../../src/integrations/dojah/dojah.interface.js';
import type { ILuxandLivenessClient } from '../../../src/integrations/luxand/luxand.interface.js';

const logger = pino({ level: 'silent' });

const authRepository = {
  findUserById: jest.fn(),
} satisfies Pick<jest.Mocked<IAuthRepository>, 'findUserById'>;

const dojahClient = {
  verifyBvn: jest.fn(),
  verifyNin: jest.fn(),
} satisfies jest.Mocked<IDojahIdentityClient>;

const luxandClient = {
  detectLiveness: jest.fn(),
} satisfies jest.Mocked<ILuxandLivenessClient>;

const kycRepository = {
  findProfileByUserId: jest.fn(),
  startVerification: jest.fn(),
  completeVerification: jest.fn(),
  updateLivenessStatus: jest.fn(),
} satisfies jest.Mocked<IKycRepository>;

const kycService = new KycService(
  kycRepository,
  authRepository,
  dojahClient,
  luxandClient,
  logger,
);

const userId = 'user-123';

const createProfile = (
  livenessStatus: KycLivenessStatus,
): IKycProfileWithAttempts => {
  const now = new Date();

  return {
    id: 'kyc-profile-123',
    userId,
    identityType: KycIdentityType.BVN,
    status: KycStatus.PENDING_REVIEW,
    provider: KycProvider.DOJAH,
    providerReference: null,
    maskedIdentityNumber: '*******2222',
    livenessStatus,
    rejectionReason: null,
    submittedAt: now,
    reviewedAt: null,
    approvedAt: null,
    createdAt: now,
    updatedAt: now,
    verificationAttempts: [
      {
        id: 'attempt-123',
        kycProfileId: 'kyc-profile-123',
        identityType: KycIdentityType.BVN,
        provider: KycProvider.DOJAH,
        status: KycStatus.PENDING_REVIEW,
        providerReference: null,
        providerResponseCode: null,
        failureReason: null,
        livenessStatus,
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
};

const createUpdateResult = (
  livenessStatus: KycLivenessStatus,
  status: KycStatus = KycStatus.PENDING_REVIEW,
): IKycSubmissionTransactionResult => {
  const profile = createProfile(livenessStatus);
  profile.status = status;
  profile.verificationAttempts[0].status = status;

  return {
    profile,
    attempt: profile.verificationAttempts[0],
  };
};

describe('KycService submitLiveness', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('records a passed Luxand liveness result', async () => {
    kycRepository.findProfileByUserId.mockResolvedValue(
      createProfile(KycLivenessStatus.NOT_REQUIRED),
    );
    kycRepository.updateLivenessStatus
      .mockResolvedValueOnce(createUpdateResult(KycLivenessStatus.PENDING))
      .mockResolvedValueOnce(
        createUpdateResult(KycLivenessStatus.PASSED, KycStatus.APPROVED),
      );
    luxandClient.detectLiveness.mockResolvedValue({
      isLive: true,
      confidenceScore: 0.98,
    });

    const result = await kycService.submitLiveness({
      userId,
      photo: Buffer.from('selfie'),
      contentType: 'image/jpeg',
    });

    expect(result.isLive).toBe(true);
    expect(result.livenessStatus).toBe(KycLivenessStatus.PASSED);
    expect(result.profile.status).toBe(KycStatus.APPROVED);
    expect(result.profile.livenessStatus).toBe(KycLivenessStatus.PASSED);
    expect(kycRepository.updateLivenessStatus).toHaveBeenNthCalledWith(2, {
      profileId: 'kyc-profile-123',
      attemptId: 'attempt-123',
      livenessStatus: KycLivenessStatus.PASSED,
      failureReason: null,
      status: KycStatus.APPROVED,
      approvedAt: expect.any(Date),
    });
  });

  it('records a failed liveness result without changing KYC status', async () => {
    kycRepository.findProfileByUserId.mockResolvedValue(
      createProfile(KycLivenessStatus.NOT_REQUIRED),
    );
    kycRepository.updateLivenessStatus
      .mockResolvedValueOnce(createUpdateResult(KycLivenessStatus.PENDING))
      .mockResolvedValueOnce(createUpdateResult(KycLivenessStatus.FAILED));
    luxandClient.detectLiveness.mockResolvedValue({
      isLive: false,
      confidenceScore: 0.12,
    });

    const result = await kycService.submitLiveness({
      userId,
      photo: Buffer.from('spoof'),
      contentType: 'image/png',
    });

    expect(result.isLive).toBe(false);
    expect(result.livenessStatus).toBe(KycLivenessStatus.FAILED);
    expect(result.profile.status).toBe(KycStatus.PENDING_REVIEW);
  });
});
