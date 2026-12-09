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
  IKycProfileRecord,
  IKycRepository,
  IKycService,
  IKycVerificationAttemptRecord,
} from '../interfaces/kyc.interface.js';

import type {
  IKycProfileDto,
  IKycVerificationResultDto,
} from '../dtos/kyc.dto.js';

import { AppError } from '../utils/appError.util.js';

import DojahClient from '../integrations/dojah/dojah.client.js';
import DojahIntegrationError from '../integrations/dojah/dojah.error.js';
import type { IDojahIdentityLookupResponse } from '../integrations/dojah/dojah.interface.js';

import { normalizeDojahIdentityResponse } from '../integrations/dojah/dojah.normalizer.js';

const ACTIVE_KYC_STATUSES: KycStatus[] = [
  KycStatus.IN_PROGRESS,
  KycStatus.PENDING_REVIEW,
  KycStatus.APPROVED,
];

const normalizeName = (name: string): string =>
  name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

class KycService implements IKycService {
  constructor(
    private readonly kycRepository: IKycRepository,
    private readonly authRepository: IAuthRepository,
    private readonly dojahClient: DojahClient,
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

    const namesMatch =
      normalizedIdentity.identityFound &&
      normalizedIdentity.firstName !== null &&
      normalizedIdentity.lastName !== null &&
      normalizeName(normalizedIdentity.firstName) ===
        normalizeName(user.firstName) &&
      normalizeName(normalizedIdentity.lastName) ===
        normalizeName(user.lastName);

    const status = namesMatch
      ? KycStatus.PENDING_REVIEW
      : KycStatus.ACTION_REQUIRED;

    const failureReason = namesMatch
      ? null
      : normalizedIdentity.identityFound
        ? 'The identity details do not match the name on your PaySplit account.'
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
      },
      'KYC identity lookup result recorded.',
    );

    return {
      message: namesMatch
        ? 'Your identity details have been verified and submitted for review.'
        : (failureReason ??
          'The identity details could not be verified. Please try again.'),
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
