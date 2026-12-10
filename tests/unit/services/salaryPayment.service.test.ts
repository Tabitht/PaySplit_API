import { describe, expect, it, jest } from '@jest/globals';
import {
  PaystackWebhookEventStatus,
  SalaryAccountStatus,
} from '../../../src/generated/prisma/client.js';
import type { Logger } from 'pino';

import type { IPaystackWebhookRepository } from '../../../src/interfaces/paystackWebhook.interface.js';
import type { ISplitExecutionService } from '../../../src/interfaces/splitExecution.interface.js';
import type { ISalaryAccountService } from '../../../src/interfaces/salaryAccount.interface.js';
import type { IBeneficiaryTransferService } from '../../../src/interfaces/beneficiaryTransfer.interface.js';
import type { SplitExecutionDto } from '../../../src/dtos/splitExecution.dto.js';
import type {
  ISalaryAccountDto,
  ISalaryAccountProvisioningDto,
  IPaystackIdentificationDto,
  ISalarySettingsDto,
} from '../../../src/dtos/salaryAccount.dto.js';

import PaystackWebhookIntegration from '../../../src/integrations/paystack/paystackWebhook.integration.js';
import PaystackPaymentsIntegration from '../../../src/integrations/paystack/paystackPayments.integration.js';
import SalaryPaymentService from '../../../src/services/salaryPayment.service.js';

const emptyExecution: SplitExecutionDto = {
  id: 'execution-1',
  type: 'AUTOMATIC',
  status: 'SUCCESSFUL',
  salaryAmount: '10000',
  allocatedAmount: '10000',
  pendingAmount: '0',
  remainingAmount: '0',
  walletAmount: '10000',
  beneficiaryAmount: '0',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  allocations: [],
};

class TestWebhookIntegration extends PaystackWebhookIntegration {
  verifySignature = jest.fn().mockReturnValue(true);
}

class TestPaymentsIntegration extends PaystackPaymentsIntegration {
  verifyTransaction = jest.fn().mockResolvedValue({
    reference: 'salary-ref-1',
    amount: 10000,
    currency: 'NGN',
    status: 'success',
    channel: 'dedicated_nuban',
    customer: { customer_code: 'CUS_test' },
  });
}

const makeService = (claimed = true) => {
  const repository: jest.Mocked<IPaystackWebhookRepository> = {
    claimEvent: jest.fn().mockResolvedValue({
      event: {
        id: 'event-1',
        status: PaystackWebhookEventStatus.PROCESSING,
        attemptCount: 1,
      },
      claimed,
    }),
    markEventProcessed: jest.fn().mockResolvedValue(undefined),
    markEventFailed: jest.fn().mockResolvedValue(undefined),
    findActiveSalaryAccountByCustomerCode: jest.fn().mockResolvedValue({
      id: 'salary-account-1',
      userId: 'user-1',
      currency: 'NGN',
    }),
  };

  const splitExecutionService: jest.Mocked<ISplitExecutionService> = {
    previewRunNow: jest.fn().mockResolvedValue(emptyExecution),
    runNow: jest.fn().mockResolvedValue(emptyExecution),
    getExecutions: jest.fn().mockResolvedValue([emptyExecution]),
    getExecutionById: jest.fn().mockResolvedValue(emptyExecution),
    processConfirmedSalaryPayment: jest.fn().mockResolvedValue(emptyExecution),
  };
  const beneficiaryTransferService: jest.Mocked<IBeneficiaryTransferService> = {
    submitOtp: jest.fn().mockResolvedValue(undefined),
    processNextTransfer: jest.fn().mockResolvedValue(false),
    handleProviderEvent: jest.fn().mockResolvedValue(undefined),
  };

  const salaryAccount: ISalaryAccountDto | null = null;
  const provision: ISalaryAccountProvisioningDto = {
    message: 'Pending',
    status: SalaryAccountStatus.PENDING,
  };
  const identification: IPaystackIdentificationDto = {
    message: 'Pending',
    status: 'PENDING',
  };
  const settings: ISalarySettingsDto = {
    expectedSalaryDay: null,
    timezone: 'Africa/Lagos',
    nextExpectedSalaryDate: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  };

  const salaryAccountService: ISalaryAccountService & {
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
  } = {
    getSalaryAccount: async () => salaryAccount,
    provisionSalaryAccount: async () => provision,
    submitCustomerIdentification: async () => identification,
    getSalarySettings: async () => settings,
    updateExpectedSalarySettings: async () => settings,
    handleCustomerIdentificationSuccess: jest.fn().mockResolvedValue(undefined),
    handleCustomerIdentificationFailure: jest.fn().mockResolvedValue(undefined),
    handleDvaAssignmentSuccess: jest.fn().mockResolvedValue(undefined),
    handleDvaAssignmentFailure: jest.fn().mockResolvedValue(undefined),
  };

  const logger = {
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  } as unknown as Logger;

  const webhook = new TestWebhookIntegration();
  const payments = new TestPaymentsIntegration();

  return {
    service: new SalaryPaymentService(
      repository,
      webhook,
      payments,
      salaryAccountService,
      splitExecutionService,
      beneficiaryTransferService,
      logger,
    ),
    repository,
    webhook,
    payments,
    splitExecutionService,
    beneficiaryTransferService,
    salaryAccountService,
  };
};

describe('SalaryPaymentService', () => {
  const bodyFor = (data: Record<string, unknown> = {}) =>
    Buffer.from(
      JSON.stringify({
        event: 'charge.success',
        data: { id: 9001, reference: 'salary-ref-1', amount: 10000, ...data },
      }),
    );

  it('reconciles Paystack transfer webhook events', async () => {
    const context = makeService();
    const rawBody = Buffer.from(
      JSON.stringify({
        event: 'transfer.success',
        data: { id: 901, reference: 'PStransfer-ref' },
      }),
    );

    await context.service.processWebhook({
      rawBody,
      signature: 'valid-signature',
    });

    expect(
      context.beneficiaryTransferService.handleProviderEvent,
    ).toHaveBeenCalledWith('PStransfer-ref', 'transfer.success');
    expect(
      context.repository.findActiveSalaryAccountByCustomerCode,
    ).not.toHaveBeenCalled();
  });

  it('verifies payment details before crediting the salary account', async () => {
    const { service, repository, payments, splitExecutionService } =
      makeService();

    await service.processWebhook({
      rawBody: bodyFor(),
      signature: 'valid-signature',
    });

    expect(payments.verifyTransaction).toHaveBeenCalledWith('salary-ref-1');
    expect(
      repository.findActiveSalaryAccountByCustomerCode,
    ).toHaveBeenCalledWith('CUS_test');
    expect(
      splitExecutionService.processConfirmedSalaryPayment,
    ).toHaveBeenCalledWith('user-1', 'salary-ref-1', BigInt(10000));
    expect(repository.markEventProcessed).toHaveBeenCalledWith(
      'event-1',
      'salary-account-1',
    );
  });

  it('does not process a duplicate webhook event', async () => {
    const { service, repository, payments } = makeService(false);

    const result = await service.processWebhook({
      rawBody: bodyFor(),
      signature: 'valid-signature',
    });

    expect(result.duplicate).toBe(true);
    expect(payments.verifyTransaction).not.toHaveBeenCalled();
    expect(repository.markEventProcessed).not.toHaveBeenCalled();
  });

  it('records non-salary payment channels without crediting funds', async () => {
    const context = makeService();
    context.payments.verifyTransaction.mockResolvedValue({
      reference: 'salary-ref-1',
      amount: 10000,
      currency: 'NGN',
      status: 'success',
      channel: 'card',
      customer: { customer_code: 'CUS_test' },
    });

    const result = await context.service.processWebhook({
      rawBody: bodyFor(),
      signature: 'valid-signature',
    });

    expect(result.duplicate).toBe(false);
    expect(
      context.splitExecutionService.processConfirmedSalaryPayment,
    ).not.toHaveBeenCalled();
    expect(context.repository.markEventFailed).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-1',
        retryable: false,
      }),
    );
  });

  it('rejects invalid webhook signatures before claiming an event', async () => {
    const context = makeService();
    context.webhook.verifySignature.mockReturnValue(false);

    await expect(
      context.service.processWebhook({
        rawBody: bodyFor(),
        signature: 'invalid',
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(context.repository.claimEvent).not.toHaveBeenCalled();
  });

  it('marks provider verification failures retryable', async () => {
    const context = makeService();
    context.payments.verifyTransaction.mockRejectedValue(
      new Error('Temporary provider error'),
    );

    await expect(
      context.service.processWebhook({
        rawBody: bodyFor(),
        signature: 'valid-signature',
      }),
    ).rejects.toThrow('Temporary provider error');

    expect(context.repository.markEventFailed).toHaveBeenCalledWith(
      expect.objectContaining({
        eventId: 'event-1',
        retryable: true,
      }),
    );
  });
});
