import type { PaystackWebhookEventStatus } from '../generated/prisma/client.js';
import type { Prisma } from '../generated/prisma/client.js';

export interface IClaimWebhookEvent {
  eventType: string;
  deduplicationKey: string;
  providerResourceId: string | null;
  payload: Prisma.InputJsonObject;
  rawBodyHash: string;
}

export interface IPaystackWebhookEventRecord {
  id: string;
  status: PaystackWebhookEventStatus;
  attemptCount: number;
}

export interface IPaystackWebhookRepository {
  claimEvent(
    input: IClaimWebhookEvent,
  ): Promise<{ event: IPaystackWebhookEventRecord; claimed: boolean }>;
  markEventProcessed(eventId: string, salaryAccountId?: string): Promise<void>;
  markEventFailed(input: {
    eventId: string;
    retryable: boolean;
    errorCode: string;
    errorMessage: string;
  }): Promise<void>;
  findActiveSalaryAccountByCustomerCode(
    customerCode: string,
  ): Promise<{ id: string; userId: string; currency: string } | null>;
}
