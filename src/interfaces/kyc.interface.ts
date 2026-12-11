import type {
  KycIdentityType,
  KycLivenessStatus,
  KycProvider,
  KycStatus,
} from '../generated/prisma/client.js';

import type {
  IKycLivenessResultDto,
  IKycProfileDto,
  IKycVerificationResultDto,
} from '../dtos/kyc.dto.js';

export interface IKycProfileRecord {
  id: string;
  userId: string;
  identityType: KycIdentityType | null;
  status: KycStatus;
  provider: KycProvider | null;
  providerReference: string | null;
  maskedIdentityNumber: string | null;
  livenessStatus: KycLivenessStatus;
  rejectionReason: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface IKycVerificationAttemptRecord {
  id: string;
  kycProfileId: string;
  identityType: KycIdentityType;
  provider: KycProvider;
  status: KycStatus;
  providerReference: string | null;
  providerResponseCode: string | null;
  failureReason: string | null;
  livenessStatus: KycLivenessStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface IKycProfileWithAttempts extends IKycProfileRecord {
  verificationAttempts: IKycVerificationAttemptRecord[];
}

export interface IStartKycVerification {
  userId: string;
  identityType: KycIdentityType;
  provider: KycProvider;
  maskedIdentityNumber: string;
  submittedAt: Date;
}

export interface ICompleteKycVerification {
  profileId: string;
  attemptId: string;
  status: KycStatus;
  livenessStatus: KycLivenessStatus;
  providerReference: string | null;
  providerResponseCode: string | null;
  failureReason: string | null;
}

export interface IKycSubmissionTransactionResult {
  profile: IKycProfileRecord;
  attempt: IKycVerificationAttemptRecord;
}

export interface IKycIdentitySubmission {
  userId: string;
  identityType: KycIdentityType;
  identityNumber: string;
}

export interface IKycLivenessSubmission {
  userId: string;
  photo: Buffer;
  contentType: string;
}

export interface IUpdateKycLivenessStatus {
  profileId: string;
  attemptId: string;
  livenessStatus: KycLivenessStatus;
  failureReason: string | null;
  status?: KycStatus;
  approvedAt?: Date;
}

export interface IKycRepository {
  findProfileByUserId(userId: string): Promise<IKycProfileWithAttempts | null>;

  startVerification(
    data: IStartKycVerification,
  ): Promise<IKycSubmissionTransactionResult>;

  completeVerification(
    data: ICompleteKycVerification,
  ): Promise<IKycSubmissionTransactionResult>;

  updateLivenessStatus(
    data: IUpdateKycLivenessStatus,
  ): Promise<IKycSubmissionTransactionResult>;
}

export interface IKycService {
  getKycProfile(userId: string): Promise<IKycProfileDto | null>;

  submitIdentity(
    data: IKycIdentitySubmission,
  ): Promise<IKycVerificationResultDto>;

  submitLiveness(data: IKycLivenessSubmission): Promise<IKycLivenessResultDto>;
}
