import { describe, expect, it, jest } from '@jest/globals';
import type { Logger } from 'pino';

import type {
  IBeneficiaryTransferRecord,
  IBeneficiaryTransferRepository,
} from '../../../src/interfaces/beneficiaryTransfer.interface.js';
import { BeneficiaryTransferStatus } from '../../../src/generated/prisma/client.js';
import PaystackTransferIntegration, {
  PaystackTransferError,
} from '../../../src/integrations/paystack/paystackTransfer.integration.js';
import BeneficiaryTransferService from '../../../src/services/beneficiaryTransfer.service.js';

const transfer: IBeneficiaryTransferRecord = {
  id: 'transfer-1',
  allocationId: 'allocation-1',
  beneficiaryId: 'beneficiary-1',
  reference: 'PStransfer-ref',
  status: BeneficiaryTransferStatus.QUEUED,
  amount: BigInt(10000),
  recipientCode: 'RCP_test',
  transferCode: null,
  attempts: 1,
  submittedAt: null,
  beneficiary: {
    name: 'Rent',
    accountName: 'Test Beneficiary',
    accountNumberEncrypted: 'not-used-in-these-tests',
    bankCode: '058',
    narration: null,
  },
};

const makeService = () => {
  const repository: jest.Mocked<IBeneficiaryTransferRepository> = {
    createTransfer: jest.fn().mockResolvedValue(undefined),
    claimNextTransfer: jest.fn().mockResolvedValue(transfer),
    claimTransferForOtp: jest.fn().mockResolvedValue({
      ...transfer,
      status: BeneficiaryTransferStatus.PENDING,
      transferCode: 'TRF_test',
    }),
    restoreOtpPending: jest.fn().mockResolvedValue(undefined),
    setRecipientCode: jest.fn().mockResolvedValue(undefined),
    markTransferSubmitted: jest.fn().mockResolvedValue(undefined),
    setTransferPending: jest.fn().mockResolvedValue(undefined),
    setTransferUnknown: jest.fn().mockResolvedValue(undefined),
    retryTransferCheck: jest.fn().mockResolvedValue(undefined),
    completeTransfer: jest.fn().mockResolvedValue(undefined),
  };
  const paystack = new PaystackTransferIntegration();
  const logger = {
    warn: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
  } as unknown as Logger;

  return {
    service: new BeneficiaryTransferService(repository, paystack, logger),
    repository,
    paystack,
    logger,
  };
};

describe('BeneficiaryTransferService', () => {
  it('keeps reserved funds pending when the provider outcome is unknown', async () => {
    const context = makeService();
    jest
      .spyOn(context.paystack, 'initiateTransfer')
      .mockRejectedValue(new PaystackTransferError('Unknown outcome.', true));

    await expect(context.service.processNextTransfer()).resolves.toBe(true);

    expect(context.repository.setTransferUnknown).toHaveBeenCalledWith(
      transfer.id,
      expect.any(Date),
    );
    expect(context.repository.completeTransfer).not.toHaveBeenCalled();
    expect(context.logger.warn).toHaveBeenCalled();
  });

  it('submits the OTP and settles a confirmed transfer', async () => {
    const context = makeService();
    jest.spyOn(context.paystack, 'finalizeTransfer').mockResolvedValue({
      reference: transfer.reference,
      transferCode: 'TRF_test',
      status: 'success',
    });

    await context.service.submitOtp('user-1', transfer.reference, '123456');

    expect(context.repository.claimTransferForOtp).toHaveBeenCalledWith(
      transfer.reference,
      'user-1',
    );
    expect(context.paystack.finalizeTransfer).toHaveBeenCalledWith({
      transferCode: 'TRF_test',
      otp: '123456',
    });
    expect(context.repository.completeTransfer).toHaveBeenCalledWith({
      transferId: transfer.id,
      successful: true,
      transferCode: 'TRF_test',
    });
  });

  it('does not refund funds when persistence fails after provider success', async () => {
    const context = makeService();
    jest.spyOn(context.paystack, 'initiateTransfer').mockResolvedValue({
      reference: transfer.reference,
      transferCode: 'TRF_test',
      status: 'success',
    });
    context.repository.completeTransfer.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(context.service.processNextTransfer()).resolves.toBe(true);

    expect(context.repository.completeTransfer).toHaveBeenCalledWith(
      expect.objectContaining({ successful: true }),
    );
    expect(context.repository.setTransferUnknown).toHaveBeenCalledWith(
      transfer.id,
      expect.any(Date),
    );
    expect(context.repository.completeTransfer).toHaveBeenCalledTimes(1);
    expect(context.logger.error).toHaveBeenCalled();
  });
});
