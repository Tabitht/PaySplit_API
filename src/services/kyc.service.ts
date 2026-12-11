import {
  KycIdentityType,
  KycLivenessStatus,
  KycProvider,
  KycStatus,
} from '../generated/prisma/client.js';

import type { Logger } from 'pino';

import type { IAuthRepository } from '../interfaces/auth.interface.js';

import type {
  IKycIdentitySubmission,
  IKycLivenessSubmission,
  IKycProfileRecord,
  IKycRepository,
  IKycService,
  IKycVerificationAttemptRecord,
} from '../interfaces/kyc.interface.js';

import type {
  IKycLivenessResultDto,
  IKycProfileDto,
  IKycVerificationResultDto,
} from '../dtos/kyc.dto.js';

import { AppError } from '../utils/appError.util.js';

import DojahIntegrationError from '../integrations/dojah/dojah.error.js';
import type {
  IDojahIdentityClient,
  IDojahIdentityLookupResponse,
} from '../integrations/dojah/dojah.interface.js';

import { normalizeDojahIdentityResponse } from '../integrations/dojah/dojah.normalizer.js';

import LuxandIntegrationError from '../integrations/luxand/luxand.error.js';
import type {
  ILuxandLivenessClient,
  ILuxandLivenessResult,
} from '../integrations/luxand/luxand.interface.js';

const ACTIVE_KYC_STATUSES: KycStatus[] = [
  KycStatus.IN_PROGRESS,
  KycStatus.PENDING_REVIEW,
  KycStatus.APPROVED,
];

class KycService implements IKycService {
  constructor(
    private readonly kycRepository: IKycRepository,
    private readonly authRepository: Pick<IAuthRepository, 'findUserById'>,
    private readonly dojahClient: IDojahIdentityClient,
    private readonly luxandClient: ILuxandLivenessClient,
    private readonly logger: Logger,
  ) {}

  async getKycProfile(userId: string): Promise<IKycProfileDto | null> {
    const profile = await this.kycRepository.findProfileByUserId(userId);

    if (!profile) {
      return null;
    }

    return this.toProfileDto(profile, profile.verificationAttempts);
  }

  async submitIdentity(
    data: IKycIdentitySubmission,
  ): Promise<IKycVerificationResultDto> {
    const user = await this.authRepository.findUserById(data.userId);

    if (!user) {
      throw new AppError('User account was not found.', 404);
    }

    if (!user.emailVerifiedAt) {
      throw new AppError(
        'Please verify your email address before submitting identity verification.',
        403,
      );
    }

    if (!user.countryCode || !user.phoneNumber) {
      throw new AppError(
        'Please complete your country and phone number details before submitting identity verification.',
        400,
      );
    }

    if (user.countryCode.toUpperCase() !== 'NG') {
      throw new AppError(
        'Identity verification is not yet available for your country.',
        422,
      );
    }

    if (
      data.identityType !== KycIdentityType.BVN &&
      data.identityType !== KycIdentityType.NIN
    ) {
      throw new AppError(
        'Only BVN and NIN verification are currently supported.',
        422,
      );
    }

    const existingProfile = await this.kycRepository.findProfileByUserId(
      data.userId,
    );

    if (
      existingProfile &&
      ACTIVE_KYC_STATUSES.includes(existingProfile.status)
    ) {
      throw new AppError(
        'An identity verification is already in progress or has been completed.',
        409,
      );
    }

    const submission = await this.kycRepository.startVerification({
      userId: data.userId,
      identityType: data.identityType,
      provider: KycProvider.DOJAH,
      maskedIdentityNumber: this.maskIdentityNumber(data.identityNumber),
      submittedAt: new Date(),
    });

    this.logger.info(
      {
        userId: data.userId,
        identityType: data.identityType,
        provider: KycProvider.DOJAH,
      },
      'KYC identity verification submitted.',
    );

    let providerResponse: IDojahIdentityLookupResponse;

    try {
      providerResponse =
        data.identityType === KycIdentityType.BVN
          ? await this.dojahClient.verifyBvn(data.identityNumber)
          : await this.dojahClient.verifyNin(data.identityNumber);
    } catch (error: unknown) {
      if (error instanceof DojahIntegrationError && error.statusCode === 404) {
        const failureReason =
          'No matching identity record was found. Please check your identity details and try again.';

        const result = await this.kycRepository.completeVerification({
          profileId: submission.profile.id,
          attemptId: submission.attempt.id,
          status: KycStatus.ACTION_REQUIRED,
          livenessStatus: KycLivenessStatus.NOT_REQUIRED,
          providerReference: null,
          providerResponseCode: '404',
          failureReason,
        });

        return {
          message: failureReason,
          profile: this.toProfileDto(result.profile, [result.attempt]),
        };
      }

      await this.kycRepository.completeVerification({
        profileId: submission.profile.id,
        attemptId: submission.attempt.id,
        status: KycStatus.IN_PROGRESS,
        livenessStatus: KycLivenessStatus.NOT_REQUIRED,
        providerReference: null,
        providerResponseCode:
          error instanceof DojahIntegrationError && error.statusCode !== null
            ? String(error.statusCode)
            : null,
        failureReason:
          'The identity verification provider could not complete the request.',
      });

      this.logger.error(
        {
          userId: data.userId,
          identityType: data.identityType,
          provider: KycProvider.DOJAH,
          errorType: error instanceof Error ? error.name : 'UnknownError',
          providerStatusCode:
            error instanceof DojahIntegrationError ? error.statusCode : null,
        },
        'KYC identity verification could not be completed.',
      );

      throw new AppError(
        'Identity verification is temporarily unavailable. Please try again later.',
        503,
      );
    }

    const normalizedIdentity = normalizeDojahIdentityResponse(providerResponse);

    const identityFound = normalizedIdentity.identityFound;

    const status = identityFound
      ? KycStatus.PENDING_REVIEW
      : KycStatus.ACTION_REQUIRED;

    const failureReason = identityFound
      ? null
      : 'No matching identity record was found. Please check your identity details and try again.';

    const result = await this.kycRepository.completeVerification({
      profileId: submission.profile.id,
      attemptId: submission.attempt.id,
      status,
      livenessStatus: KycLivenessStatus.NOT_REQUIRED,
      providerReference: null,
      providerResponseCode: null,
      failureReason,
    });

    this.logger.info(
      {
        userId: data.userId,
        identityType: data.identityType,
        status,
        identityFound,
      },
      'KYC identity lookup result recorded.',
    );

    return {
      message: identityFound
        ? 'Your identity details have been verified and submitted for review.'
        : (failureReason ??
          'The identity details could not be verified. Please try again.'),
      profile: this.toProfileDto(result.profile, [result.attempt]),
    };
  }

  async submitLiveness(
    data: IKycLivenessSubmission,
  ): Promise<IKycLivenessResultDto> {
    const profile = await this.kycRepository.findProfileByUserId(data.userId);

    if (!profile) {
      throw new AppError(
        'Complete identity verification before submitting a liveness check.',
        409,
      );
    }

    if (profile.status !== KycStatus.PENDING_REVIEW) {
      throw new AppError(
        'Liveness can only be submitted for a pending identity verification.',
        409,
      );
    }

    const latestAttempt = profile.verificationAttempts[0];

    if (!latestAttempt) {
      throw new AppError(
        'A completed identity verification attempt is required before liveness check.',
        409,
      );
    }

    if (profile.livenessStatus === KycLivenessStatus.PASSED) {
      throw new AppError('Liveness verification has already passed.', 409);
    }

    await this.kycRepository.updateLivenessStatus({
      profileId: profile.id,
      attemptId: latestAttempt.id,
      livenessStatus: KycLivenessStatus.PENDING,
      failureReason: null,
    });

    this.logger.info(
      {
        userId: data.userId,
        profileId: profile.id,
        attemptId: latestAttempt.id,
        provider: 'luxand',
      },
      'KYC liveness check submitted.',
    );

    let providerResult: ILuxandLivenessResult;

    try {
      providerResult = await this.luxandClient.detectLiveness(
        data.photo,
        data.contentType,
      );
    } catch (error: unknown) {
      const invalidImage =
        error instanceof LuxandIntegrationError &&
        (error.statusCode === 400 || error.statusCode === 422);

      await this.kycRepository.updateLivenessStatus({
        profileId: profile.id,
        attemptId: latestAttempt.id,
        livenessStatus: invalidImage
          ? KycLivenessStatus.FAILED
          : KycLivenessStatus.PENDING,
        failureReason: invalidImage
          ? 'The selfie could not be processed.'
          : null,
      });

      this.logger.error(
        {
          userId: data.userId,
          profileId: profile.id,
          attemptId: latestAttempt.id,
          provider: 'luxand',
          errorType: error instanceof Error ? error.name : 'UnknownError',
          providerStatusCode:
            error instanceof LuxandIntegrationError ? error.statusCode : null,
          retryable:
            error instanceof LuxandIntegrationError ? error.retryable : true,
        },
        invalidImage
          ? 'Luxand rejected the KYC liveness image.'
          : 'Luxand liveness check could not be completed.',
      );

      if (invalidImage) {
        throw new AppError(
          'The selfie could not be processed. Please use a clear front-facing photo and try again.',
          422,
        );
      }

      throw new AppError(
        'Liveness verification is temporarily unavailable. Please try again later.',
        503,
      );
    }

    const livenessStatus = providerResult.isLive
      ? KycLivenessStatus.PASSED
      : KycLivenessStatus.FAILED;

    const result = await this.kycRepository.updateLivenessStatus({
      profileId: profile.id,
      attemptId: latestAttempt.id,
      livenessStatus,
      failureReason: providerResult.isLive
        ? null
        : 'The liveness check did not confirm a live person.',
      ...(providerResult.isLive
        ? {
            status: KycStatus.APPROVED,
            approvedAt: new Date(),
          }
        : {}),
    });

    this.logger.info(
      {
        userId: data.userId,
        profileId: profile.id,
        attemptId: latestAttempt.id,
        provider: 'luxand',
        livenessStatus,
        status: providerResult.isLive
          ? KycStatus.APPROVED
          : KycStatus.PENDING_REVIEW,
        isLive: providerResult.isLive,
        confidenceScore: providerResult.confidenceScore,
      },
      'KYC liveness check result recorded.',
    );

    return {
      message: providerResult.isLive
        ? 'Liveness verification passed.'
        : 'Liveness verification failed. Please use a clear front-facing selfie and try again.',
      isLive: providerResult.isLive,
      confidenceScore: providerResult.confidenceScore,
      livenessStatus,
      profile: this.toProfileDto(result.profile, [result.attempt]),
    };
  }

  private maskIdentityNumber(identityNumber: string): string {
    return `${'*'.repeat(identityNumber.length - 4)}${identityNumber.slice(-4)}`;
  }

  private toProfileDto(
    profile: IKycProfileRecord,
    attempts: IKycVerificationAttemptRecord[] = [],
  ): IKycProfileDto {
    return {
      id: profile.id,
      identityType: profile.identityType,
      maskedIdentityNumber: profile.maskedIdentityNumber,
      status: profile.status,
      livenessStatus: profile.livenessStatus,
      rejectionReason: profile.rejectionReason,
      submittedAt: profile.submittedAt,
      reviewedAt: profile.reviewedAt,
      approvedAt: profile.approvedAt,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      verificationAttempts: attempts.map((attempt) => ({
        id: attempt.id,
        identityType: attempt.identityType,
        status: attempt.status,
        providerResponseCode: attempt.providerResponseCode,
        failureReason: attempt.failureReason,
        livenessStatus: attempt.livenessStatus,
        createdAt: attempt.createdAt,
      })),
    };
  }
}

export default KycService;
