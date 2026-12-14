import type { BeneficiaryTransferStatus } from '../generated/prisma/client.js';

export interface IBeneficiaryTransferRecord {
  id: string;
  userId: string;
  allocationId: string;
  beneficiaryId: string;
  reference: string;
  status: BeneficiaryTransferStatus;
  amount: bigint;
  recipientCode: string | null;
  transferCode: string | null;
  attempts: number;
  submittedAt: Date | null;
  beneficiary: {
    name: string;
    accountName: string | null;
    accountNumberEncrypted: string;
    bankCode: string;
    narration: string | null;
  };
}

export interface IBeneficiaryTransferRepository {
  createTransfer(input: {
    allocationId: string;
    beneficiaryId: string;
    reference: string;
    amount: bigint;
  }): Promise<void>;
  claimNextTransfer(now: Date): Promise<IBeneficiaryTransferRecord | null>;
  claimTransferForOtp(
    reference: string,
    userId: string,
  ): Promise<IBeneficiaryTransferRecord | null>;
  findTransferByReference(
    reference: string,
  ): Promise<IBeneficiaryTransferRecord | null>;
  restoreOtpPending(transferId: string): Promise<void>;
  setRecipientCode(transferId: string, recipientCode: string): Promise<void>;
  markTransferSubmitted(transferId: string): Promise<void>;
  setTransferPending(input: {
    transferId: string;
    transferCode: string | null;
    message: string | null;
    nextAttemptAt: Date | null;
  }): Promise<void>;
  setTransferUnknown(transferId: string, nextAttemptAt: Date): Promise<void>;
  retryTransferCheck(transferId: string, nextAttemptAt: Date): Promise<void>;
  completeTransfer(input: {
    transferId?: string;
    reference?: string;
    successful: boolean;
    transferCode?: string | null;
    reason?: string | null;
  }): Promise<void>;
}

export interface IBeneficiaryTransferService {
  submitOtp(userId: string, reference: string, otp: string): Promise<void>;
  processNextTransfer(): Promise<boolean>;
  handleProviderEvent(
    reference: string,
    event: 'transfer.success' | 'transfer.failed' | 'transfer.reversed',
  ): Promise<void>;
}
