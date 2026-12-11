import type {
  KycIdentityType,
  KycLivenessStatus,
  KycStatus,
} from '../generated/prisma/client.js';

export interface IKycIdentitySubmissionDto {
  identityType: KycIdentityType;
  identityNumber: string;
}

export interface IKycVerificationAttemptDto {
  id: string;
  identityType: KycIdentityType;
  status: KycStatus;
  providerResponseCode: string | null;
  failureReason: string | null;
  livenessStatus: KycLivenessStatus;
  createdAt: Date;
}

export interface IKycProfileDto {
  id: string;
  identityType: KycIdentityType | null;
  maskedIdentityNumber: string | null;
  status: KycStatus;
  livenessStatus: KycLivenessStatus;
  rejectionReason: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  approvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  verificationAttempts: IKycVerificationAttemptDto[];
}

export interface IKycStatusDto {
  status: KycStatus;
  message: string;
}

export interface IKycVerificationResultDto {
  message: string;
  profile: IKycProfileDto;
}

export interface IKycLivenessResultDto {
  message: string;
  isLive: boolean;
  confidenceScore: number | null;
  livenessStatus: KycLivenessStatus;
  profile: IKycProfileDto;
}
