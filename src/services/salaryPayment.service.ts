import { z } from 'zod';

import type { Logger } from 'pino';
import type { Prisma } from '../generated/prisma/client.js';

import type { IPaystackWebhookRepository } from '../interfaces/paystackWebhook.interface.js';
import type { ISplitExecutionService } from '../interfaces/splitExecution.interface.js';
import type { ISalaryAccountService } from '../interfaces/salaryAccount.interface.js';
import type { IBeneficiaryTransferService } from '../interfaces/beneficiaryTransfer.interface.js';

import PaystackWebhookIntegration from '../integrations/paystack/paystackWebhook.integration.js';
import PaystackPaymentsIntegration from '../integrations/paystack/paystackPayments.integration.js';
import { AppError } from '../utils/appError.util.js';
import { hashWebhookBody } from '../repositories/paystackWebhook.repository.js';

const webhookPayloadSchema = z.object({
  event: z.string().min(1),
  data: z.record(z.string(), z.unknown()).optional(),
});

export interface ProcessSalaryWebhookInput {
  rawBody: Buffer;
  signature: string | undefined;
}

export interface ProcessSalaryWebhookResult {
  duplicate: boolean;
}

class SalaryPaymentService {
  constructor(
    private readonly repository: IPaystackWebhookRepository,
    private readonly webhookIntegration: PaystackWebhookIntegration,
    private readonly paymentsIntegration: PaystackPaymentsIntegration,
    private readonly salaryAccountService: ISalaryAccountService & {
      handleCustomerIdentificationSuccess(customerCode: string): Promise<void>;
      handleCustomerIdentificationFailure(
        customerCode: string,
        reason?: string,
      ): Promise<void>;
      handleDvaAssignmentSuccess(customerCode: string): Promise<void>;
      handleDvaAssignmentFailure(
        customerCode: string,
        reason?: string,
      ): Promise<void>;
    },
    private readonly splitExecutionService: ISplitExecutionService,
    private readonly beneficiaryTransferService: IBeneficiaryTransferService,
    private readonly logger: Logger,
  ) {}

  private getCustomerCode(data: Record<string, unknown>): string | null {
    const customer = data['customer'];
    if (
      typeof customer === 'object' &&
      customer !== null &&
      'customer_code' in customer &&
      typeof customer.customer_code === 'string'
    ) {
      return customer.customer_code.trim() || null;
    }

    return typeof data['customer_code'] === 'string'
      ? data['customer_code'].trim() || null
      : null;
  }

  private getResourceId(data: Record<string, unknown>): string | null {
    const id = data['id'];
    return typeof id === 'string' || typeof id === 'number' ? String(id) : null;
  }

  private getFailureReason(data: Record<string, unknown>): string | undefined {
    return typeof data['reason'] === 'string' ? data['reason'] : undefined;
  }

  private sanitizePayload(
    event: string,
    data: Record<string, unknown> | undefined,
  ): Prisma.InputJsonObject {
    const safeData: Record<string, unknown> = {};

    if (data) {
      for (const key of [
        'id',
        'reference',
        'amount',
        'currency',
        'status',
        'channel',
        'customer_code',
      ]) {
        const value = data[key];
        if (
          typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean'
        ) {
          safeData[key] = value;
        }
      }

      const customerCode = this.getCustomerCode(data);
      if (customerCode) {
        safeData['customer_code'] = customerCode;
      }
    }

    return { event, data: safeData as Prisma.InputJsonObject };
  }

  async processWebhook(
    input: ProcessSalaryWebhookInput,
  ): Promise<ProcessSalaryWebhookResult> {
    if (
      !this.webhookIntegration.verifySignature(input.rawBody, input.signature)
    ) {
      throw new AppError('Invalid Paystack webhook signature.', 401);
    }

    let decoded: unknown;
    try {
      decoded = JSON.parse(input.rawBody.toString('utf8'));
    } catch {
      throw new AppError('Paystack webhook body is not valid JSON.', 400);
    }

    const parsed = webhookPayloadSchema.safeParse(decoded);
    if (!parsed.success) {
      throw new AppError('Paystack webhook payload is invalid.', 400);
    }

    const { event, data } = parsed.data;
    const providerResourceId = data ? this.getResourceId(data) : null;
    const deduplicationKey = providerResourceId
      ? `${event}:${providerResourceId}`
      : `${event}:${hashWebhookBody(input.rawBody)}`;

    const claim = await this.repository.claimEvent({
      eventType: event,
      deduplicationKey,
      providerResourceId,
      payload: this.sanitizePayload(event, data),
      rawBodyHash: hashWebhookBody(input.rawBody),
    });

    if (!claim.claimed) {
      return { duplicate: true };
    }

    let salaryAccountId: string | undefined;

    try {
      if (event === 'charge.success') {
        if (!data || typeof data['reference'] !== 'string') {
          throw new AppError('Paystack payment reference is missing.', 400);
        }

        const reference = data['reference'].trim();
        if (!reference) {
          throw new AppError('Paystack payment reference is missing.', 400);
        }

        const verified =
          await this.paymentsIntegration.verifyTransaction(reference);

        if (
          verified.reference !== reference ||
          verified.status !== 'success' ||
          verified.currency !== 'NGN' ||
          verified.channel !== 'dedicated_nuban'
        ) {
          throw new AppError(
            'The payment is not a confirmed NGN salary-account deposit.',
            422,
          );
        }

        const customerCode = verified.customer.customer_code.trim();
        const account =
          await this.repository.findActiveSalaryAccountByCustomerCode(
            customerCode,
          );

        if (!account || account.currency !== verified.currency) {
          throw new AppError(
            'The payment does not match an active PaySplit salary account.',
            422,
          );
        }

        salaryAccountId = account.id;
        await this.splitExecutionService.processConfirmedSalaryPayment(
          account.userId,
          verified.reference,
          BigInt(verified.amount),
        );
      } else if (
        data &&
        (event === 'transfer.success' ||
          event === 'transfer.failed' ||
          event === 'transfer.reversed')
      ) {
        const reference = data['reference'];
        if (typeof reference !== 'string' || !reference.trim()) {
          throw new AppError('Paystack transfer reference is missing.', 400);
        }
        await this.beneficiaryTransferService.handleProviderEvent(
          reference.trim(),
          event,
        );
      } else if (
        data &&
        [
          'customeridentification.success',
          'customeridentification.failed',
          'dedicatedaccount.assign.success',
          'dedicatedaccount.assign.failed',
        ].includes(event)
      ) {
        const customerCode = this.getCustomerCode(data);
        if (!customerCode) {
          throw new AppError(
            'Paystack webhook customer could not be identified.',
            400,
          );
        }

        const account =
          await this.repository.findActiveSalaryAccountByCustomerCode(
            customerCode,
          );
        salaryAccountId = account?.id;

        switch (event) {
          case 'customeridentification.success':
            await this.salaryAccountService.handleCustomerIdentificationSuccess(
              customerCode,
            );
            break;
          case 'customeridentification.failed':
            await this.salaryAccountService.handleCustomerIdentificationFailure(
              customerCode,
              this.getFailureReason(data),
            );
            break;
          case 'dedicatedaccount.assign.success':
            await this.salaryAccountService.handleDvaAssignmentSuccess(
              customerCode,
            );
            break;
          case 'dedicatedaccount.assign.failed':
            await this.salaryAccountService.handleDvaAssignmentFailure(
              customerCode,
              this.getFailureReason(data),
            );
            break;
        }
      }

      await this.repository.markEventProcessed(claim.event.id, salaryAccountId);
      return { duplicate: false };
    } catch (error) {
      const retryable = !(error instanceof AppError) || error.statusCode >= 500;

      await this.repository.markEventFailed({
        eventId: claim.event.id,
        retryable,
        errorCode:
          error instanceof AppError
            ? `HTTP_${error.statusCode}`
            : error instanceof Error
              ? error.name
              : 'UNKNOWN_ERROR',
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Unexpected Paystack webhook processing failure.',
      });

      if (retryable) {
        throw error;
      }

      this.logger.warn(
        {
          eventType: event,
          providerResourceId,
          errorType: error instanceof Error ? error.name : 'UnknownError',
        },
        'Paystack webhook was rejected and recorded as a dead letter.',
      );
      return { duplicate: false };
    }
  }
}

export default SalaryPaymentService;
