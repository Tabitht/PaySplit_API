export type OutboxEmailType = 'VERIFY_EMAIL' | 'RESET_PASSWORD';

export interface IClaimOutboxEmails {
  limit: number;
  now: Date;
  staleLockBefore: Date;
  lockToken: string;
}

export interface IClaimedOutboxEmail {
  id: string;
  recipient: string;
  type: OutboxEmailType;
  encryptedPayload: string;
  attempts: number;
  maxAttempts: number;
  lockToken: string;
}

export interface IMarkOutboxEmailSent {
  emailId: string;
  lockToken: string;
  sentAt: Date;
}

export interface IScheduleOutboxEmailRetry {
  emailId: string;
  lockToken: string;
  attempts: number;
  maxAttempts: number;
  retryAt: Date;
  error: string;
}

export interface IEmailOutboxRepository {
  claimAvailableEmails(
    data: IClaimOutboxEmails,
  ): Promise<IClaimedOutboxEmail[]>;

  markEmailAsSent(data: IMarkOutboxEmailSent): Promise<boolean>;

  scheduleEmailRetry(data: IScheduleOutboxEmailRetry): Promise<boolean>;
}
