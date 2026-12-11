import { z } from 'zod';

import type { Logger } from 'pino';
import type { Prisma } from '../generated/prisma/client.js';

import type { IPaystackWebhookRepository } from '../interfaces/paystackWebhook.interface.js';
import type { ISplitExecutionService } from '../interfaces/splitExecution.interface.js';

import MonnifyWebhookIntegration from '../integrations/monnify/monnifyWebhook.integration.js';
import MonnifyPaymentsIntegration from '../integrations/monnify/monnifyPayments.integration.js';
import { MonnifyIntegrationError } from '../integrations/monnify/monnifyApi.integration.js';

import { AppError } from '../utils/appError.util.js';
import { hashWebhookBody } from '../repositories/paystackWebhook.repository.js';

const webhookPayloadSchema = z.object({
  eventType: z.string().min(1),
  eventData: z.record(z.string(), z.unknown()).optional(),
});

export interface ProcessMonnifyWebhookInput {
  rawBody: Buffer;
  signature: string | undefined;
}

export interface ProcessMonnifyWebhookResult {
  duplicate: boolean;
}

const parseAmountPaidToKobo = (amountPaid: number | string): bigint => {
  const value = String(amountPaid).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);

  if (!match) {
    throw new AppError(
      'Monnify payment amount is not a valid NGN amount.',
      422,
    );
  }

  const fraction = (match[2] ?? '').padEnd(2, '0');

  return BigInt(match[1]) * 100n + BigInt(fraction || '0');
};

class MonnifySalaryPaymentService {
  constructor(
    private readonly repository: IPaystackWebhookRepository,
    private readonly webhookIntegration: MonnifyWebhookIntegration,
    private readonly paymentsIntegration: MonnifyPaymentsIntegration,
    private readonly splitExecutionService: ISplitExecutionService,
    private readonly logger: Logger,
  ) {}

  private getPaymentReference(
    eventData: Record<string, unknown>,
  ): string | null {
    return typeof eventData['paymentReference'] === 'string'
      ? eventData['paymentReference'].trim() || null
      : null;
  }

  private getAccountReference(
    eventData: Record<string, unknown>,
  ): string | null {
    for (const key of ['accountReference', 'reservedAccountReference']) {
      const value = eventData[key];

      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }

    const product = eventData['product'];

    if (
      typeof product === 'object' &&
      product !== null &&
      'reference' in product &&
      typeof product.reference === 'string'
    ) {
      return product.reference.trim() || null;
    }

    return null;
  }

  private getResourceId(
    eventData: Record<string, unknown> | undefined,
  ): string | null {
    if (!eventData) {
      return null;
    }

    const transactionReference = eventData['transactionReference'];

    if (
      typeof transactionReference === 'string' ||
      typeof transactionReference === 'number'
    ) {
      return String(transactionReference);
    }

    return this.getPaymentReference(eventData);
  }

  private sanitizePayload(
    eventType: string,
    eventData: Record<string, unknown> | undefined,
  ): Prisma.InputJsonObject {
    const safeData: Record<string, unknown> = {};

    if (eventData) {
      for (const key of [
        'transactionReference',
        'paymentReference',
        'amountPaid',
        'paymentStatus',
        'paymentMethod',
        'currency',
        'currencyCode',
        'accountReference',
        'reservedAccountReference',
      ]) {
        const value = eventData[key];

        if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          safeData[key] = value;
        }
      }

      const accountReference = this.getAccountReference(eventData);

      if (accountReference) {
        safeData['accountReference'] = accountReference;
      }
    }

    return { eventType, eventData: safeData as Prisma.InputJsonObject };
  }

  private isRetryableError(error: unknown): boolean {
    if (error instanceof MonnifyIntegrationError) {
      return error.retryable || error.outcomeUnknown;
    }

    if (error instanceof AppError) {
      return error.statusCode >= 500;
    }

    return true;
  }

  private getErrorCode(error: unknown): string {
    if (error instanceof MonnifyIntegrationError) {
      return error.providerCode ?? `MONNIFY_${error.statusCode}`;
    }

    if (error instanceof AppError) {
      return `HTTP_${error.statusCode}`;
    }

    return error instanceof Error ? error.name : 'UNKNOWN_ERROR';
  }

  async processWebhook(
    input: ProcessMonnifyWebhookInput,
  ): Promise<ProcessMonnifyWebhookResult> {
    if (
      !this.webhookIntegration.verifySignature(input.rawBody, input.signature)
    ) {
      throw new AppError('Invalid Monnify webhook signature.', 401);
    }

    let decoded: unknown;

    try {
      decoded = JSON.parse(input.rawBody.toString('utf8'));
    } catch {
      throw new AppError('Monnify webhook body is not valid JSON.', 400);
    }

    const parsed = webhookPayloadSchema.safeParse(decoded);

    if (!parsed.success) {
      throw new AppError('Monnify webhook payload is invalid.', 400);
    }

    const { eventType, eventData } = parsed.data;
    const providerResourceId = this.getResourceId(eventData);
    const deduplicationKey = providerResourceId
      ? `monnify:${eventType}:${providerResourceId}`
      : `monnify:${eventType}:${hashWebhookBody(input.rawBody)}`;

    const claim = await this.repository.claimEvent({
      eventType,
      deduplicationKey,
      providerResourceId,
      payload: this.sanitizePayload(eventType, eventData),
      rawBodyHash: hashWebhookBody(input.rawBody),
    });

    if (!claim.claimed) {
      return { duplicate: true };
    }

    let salaryAccountId: string | undefined;

    try {
      if (eventType !== 'SUCCESSFUL_TRANSACTION') {
        await this.repository.markEventProcessed(claim.event.id);
        return { duplicate: false };
      }

      if (!eventData) {
        throw new AppError('Monnify payment event data is missing.', 400);
      }

      const paymentReference = this.getPaymentReference(eventData);

      if (!paymentReference) {
        throw new AppError('Monnify payment reference is missing.', 400);
      }

      const verified =
        await this.paymentsIntegration.verifyTransaction(paymentReference);

      if (
        verified.paymentReference !== paymentReference ||
        verified.paymentStatus !== 'PAID' ||
        verified.currencyCode !== 'NGN' ||
        verified.paymentMethod !== 'ACCOUNT_TRANSFER'
      ) {
        throw new AppError(
          'The payment is not a confirmed NGN salary-account deposit.',
          422,
        );
      }

      const accountReference = this.getAccountReference(eventData);

      if (!accountReference) {
        throw new AppError(
          'Monnify reserved account reference is missing.',
          400,
        );
      }

      const account =
        await this.repository.findSalaryAccountByCustomerCode(
          accountReference,
        );

      if (!account || account.currency !== 'NGN') {
        throw new AppError(
          'The payment does not match an active PaySplit salary account.',
          422,
        );
      }

      salaryAccountId = account.id;

      await this.splitExecutionService.processConfirmedSalaryPayment(
        account.userId,
        verified.paymentReference,
        parseAmountPaidToKobo(verified.amountPaid),
      );

      await this.repository.markEventProcessed(claim.event.id, salaryAccountId);

      return { duplicate: false };
    } catch (error) {
      const retryable = this.isRetryableError(error);

      await this.repository.markEventFailed({
        eventId: claim.event.id,
        retryable,
        errorCode: this.getErrorCode(error),
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Unexpected Monnify webhook processing failure.',
      });

      if (retryable) {
        this.logger.error(
          {
            eventType,
            providerResourceId,
            errorType: error instanceof Error ? error.name : 'UnknownError',
          },
          'Monnify webhook processing failed and will be retried.',
        );

        throw error;
      }

      this.logger.warn(
        {
          eventType,
          providerResourceId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
          errorCode: this.getErrorCode(error),
        },
        'Monnify webhook processing failed permanently and was recorded as a dead letter.',
      );

      return { duplicate: false };
    }
  }
}

export default MonnifySalaryPaymentService;
