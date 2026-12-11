import { KycLivenessStatus, KycStatus } from '../generated/prisma/client.js';

import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  ICompleteKycVerification,
  IKycProfileWithAttempts,
  IKycRepository,
  IKycSubmissionTransactionResult,
  IStartKycVerification,
  IUpdateKycLivenessStatus,
} from '../interfaces/kyc.interface.js';

class KycRepository implements IKycRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findProfileByUserId(
    userId: string,
  ): Promise<IKycProfileWithAttempts | null> {
    return this.prisma.kycProfile.findUnique({
      where: { userId },
      include: {
        verificationAttempts: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
  }

  async startVerification(
    data: IStartKycVerification,
  ): Promise<IKycSubmissionTransactionResult> {
    return this.prisma.$transaction(async (transaction) => {
      const existingProfile = await transaction.kycProfile.findUnique({
        where: { userId: data.userId },
      });

      const profile = existingProfile
        ? await transaction.kycProfile.update({
            where: { id: existingProfile.id },
            data: {
              identityType: data.identityType,
              provider: data.provider,
              providerReference: null,
              maskedIdentityNumber: data.maskedIdentityNumber,
              status: KycStatus.IN_PROGRESS,
              livenessStatus: KycLivenessStatus.NOT_REQUIRED,
              rejectionReason: null,
              submittedAt: data.submittedAt,
              reviewedAt: null,
              approvedAt: null,
            },
          })
        : await transaction.kycProfile.create({
            data: {
              userId: data.userId,
              identityType: data.identityType,
              provider: data.provider,
              maskedIdentityNumber: data.maskedIdentityNumber,
              status: KycStatus.IN_PROGRESS,
              livenessStatus: KycLivenessStatus.NOT_REQUIRED,
              submittedAt: data.submittedAt,
            },
          });

      const attempt = await transaction.kycVerificationAttempt.create({
        data: {
          kycProfileId: profile.id,
          identityType: data.identityType,
          provider: data.provider,
          status: KycStatus.IN_PROGRESS,
          livenessStatus: KycLivenessStatus.NOT_REQUIRED,
        },
      });

      return { profile, attempt };
    });
  }

  async completeVerification(
    data: ICompleteKycVerification,
  ): Promise<IKycSubmissionTransactionResult> {
    return this.prisma.$transaction(async (transaction) => {
      const profile = await transaction.kycProfile.update({
        where: { id: data.profileId },
        data: {
          status: data.status,
          livenessStatus: data.livenessStatus,
          providerReference: data.providerReference,
          rejectionReason:
            data.status === KycStatus.ACTION_REQUIRED
              ? data.failureReason
              : null,
        },
      });

      const attempt = await transaction.kycVerificationAttempt.update({
        where: { id: data.attemptId },
        data: {
          status: data.status,
          livenessStatus: data.livenessStatus,
          providerReference: data.providerReference,
          providerResponseCode: data.providerResponseCode,
          failureReason: data.failureReason,
        },
      });

      return { profile, attempt };
    });
  }

  async updateLivenessStatus(
    data: IUpdateKycLivenessStatus,
  ): Promise<IKycSubmissionTransactionResult> {
    return this.prisma.$transaction(async (transaction) => {
      const profile = await transaction.kycProfile.update({
        where: { id: data.profileId },
        data: {
          livenessStatus: data.livenessStatus,
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.approvedAt !== undefined
            ? { approvedAt: data.approvedAt }
            : {}),
        },
      });

      const attempt = await transaction.kycVerificationAttempt.update({
        where: { id: data.attemptId },
        data: {
          ...(data.status !== undefined ? { status: data.status } : {}),
          livenessStatus: data.livenessStatus,
          failureReason: data.failureReason,
        },
      });

      return { profile, attempt };
    });
  }
}

export default KycRepository;
