import { createHash } from 'node:crypto';

import type { PrismaClient } from '../generated/prisma/client.js';
import {
  PaystackWebhookEventStatus,
  SalaryAccountStatus,
} from '../generated/prisma/client.js';
import type {
  IClaimWebhookEvent,
  IPaystackWebhookRepository,
} from '../interfaces/paystackWebhook.interface.js';

class PaystackWebhookRepository implements IPaystackWebhookRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async claimEvent(input: IClaimWebhookEvent) {
    try {
      const event = await this.prisma.paystackWebhookEvent.create({
        data: {
          ...input,
          status: PaystackWebhookEventStatus.PROCESSING,
          attemptCount: 1,
        },
        select: { id: true, status: true, attemptCount: true },
      });

      return { event, claimed: true };
    } catch (error) {
      if (
        typeof error !== 'object' ||
        error === null ||
        !('code' in error) ||
        error.code !== 'P2002'
      ) {
        throw error;
      }
    }

    const existing = await this.prisma.paystackWebhookEvent.findUnique({
      where: { deduplicationKey: input.deduplicationKey },
      select: { id: true, status: true, attemptCount: true },
    });

    if (!existing) {
      throw new Error('Paystack webhook event disappeared after a conflict.');
    }

    if (
      existing.status === PaystackWebhookEventStatus.PROCESSED ||
      existing.status === PaystackWebhookEventStatus.DEAD_LETTER
    ) {
      return { event: existing, claimed: false };
    }

    const result = await this.prisma.paystackWebhookEvent.updateMany({
      where: {
        id: existing.id,
        OR: [
          {
            status: {
              in: [
                PaystackWebhookEventStatus.RECEIVED,
                PaystackWebhookEventStatus.RETRYABLE_FAILED,
              ],
            },
          },
          {
            status: PaystackWebhookEventStatus.PROCESSING,
            updatedAt: { lt: new Date(Date.now() - 10 * 60 * 1000) },
          },
        ],
      },
      data: {
        status: PaystackWebhookEventStatus.PROCESSING,
        attemptCount: { increment: 1 },
        nextAttemptAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    });

    const claimedEvent = await this.prisma.paystackWebhookEvent.findUnique({
      where: { id: existing.id },
      select: { id: true, status: true, attemptCount: true },
    });

    if (!claimedEvent) {
      throw new Error('Paystack webhook event could not be reloaded.');
    }

    return {
      event: claimedEvent,
      claimed: result.count === 1,
    };
  }

  async markEventProcessed(
    eventId: string,
    salaryAccountId?: string,
  ): Promise<void> {
    await this.prisma.paystackWebhookEvent.update({
      where: { id: eventId },
      data: {
        status: PaystackWebhookEventStatus.PROCESSED,
        processedAt: new Date(),
        ...(salaryAccountId ? { salaryAccountId } : {}),
        lastErrorCode: null,
        lastErrorMessage: null,
      },
    });
  }

  async markEventFailed(input: {
    eventId: string;
    retryable: boolean;
    errorCode: string;
    errorMessage: string;
  }): Promise<void> {
    await this.prisma.paystackWebhookEvent.update({
      where: { id: input.eventId },
      data: {
        status: input.retryable
          ? PaystackWebhookEventStatus.RETRYABLE_FAILED
          : PaystackWebhookEventStatus.DEAD_LETTER,
        nextAttemptAt: input.retryable
          ? new Date(Date.now() + Math.min(60_000 * 2 ** 5, 3_600_000))
          : null,
        lastErrorCode: input.errorCode,
        lastErrorMessage: input.retryable
          ? 'Webhook processing failed temporarily.'
          : 'Webhook payload or verified provider data was rejected.',
      },
    });
  }

  async findActiveSalaryAccountByCustomerCode(
    customerCode: string,
  ): Promise<{ id: string; userId: string; currency: string } | null> {
    return this.prisma.salaryAccount.findFirst({
      where: {
        providerCustomerCode: customerCode,
        status: SalaryAccountStatus.ACTIVE,
      },
      select: { id: true, userId: true, currency: true },
    });
  }
}

export const hashWebhookBody = (body: Buffer): string =>
  createHash('sha256').update(body).digest('hex');

export default PaystackWebhookRepository;
