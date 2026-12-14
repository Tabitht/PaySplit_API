import { jest } from '@jest/globals';

import type {
  IFinancialTransactionRecord,
  ITransactionRepository,
} from '../../../src/interfaces/transaction.interface.js';
import TransactionService from '../../../src/services/transaction.service.js';

const createRecord = (
  overrides: Partial<IFinancialTransactionRecord> = {},
): IFinancialTransactionRecord => ({
  id: 'transaction-1',
  reference: 'salary:provider-ref',
  type: 'SALARY_RECEIVED',
  status: 'SUCCESSFUL',
  amount: BigInt(500000),
  feeAmount: BigInt(0),
  description: 'Salary received',
  sourceAccountType: 'PROVIDER',
  sourceAccountId: null,
  destinationAccountType: 'SALARY_ACCOUNT',
  destinationAccountId: 'salary-account-1',
  providerReference: 'provider-ref',
  createdAt: new Date('2026-12-13T07:00:00Z'),
  completedAt: new Date('2026-12-13T07:01:00Z'),
  ledgerEntries: [
    {
      id: 'ledger-1',
      accountType: 'PROVIDER',
      accountId: null,
      side: 'DEBIT',
      amount: BigInt(500000),
      balanceBefore: BigInt(500000),
      balanceAfter: BigInt(0),
      createdAt: new Date('2026-12-13T07:01:00Z'),
    },
    {
      id: 'ledger-2',
      accountType: 'SALARY_ACCOUNT',
      accountId: 'salary-account-1',
      side: 'CREDIT',
      amount: BigInt(500000),
      balanceBefore: BigInt(0),
      balanceAfter: BigInt(500000),
      createdAt: new Date('2026-12-13T07:01:00Z'),
    },
  ],
  ...overrides,
});

describe('TransactionService', () => {
  it('should map transaction records and pagination', async () => {
    const findPage = jest.fn().mockResolvedValue({
      items: [createRecord()],
      total: 1,
    });
    const repository = { findPage } as ITransactionRepository;
    const service = new TransactionService(repository);

    const result = await service.getTransactions('user-1', {
      page: 1,
      limit: 20,
    });

    expect(result.items[0]).toMatchObject({
      reference: 'salary:provider-ref',
      amount: '500000',
      source: { type: 'PROVIDER', label: 'Payment provider' },
      destination: {
        type: 'SALARY_ACCOUNT',
        id: 'salary-account-1',
      },
    });
    expect(result.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });
  });

  it('should reject a receipt for a non-successful transaction', async () => {
    const findById = jest
      .fn()
      .mockResolvedValue(createRecord({ status: 'FAILED' }));
    const repository = { findById } as ITransactionRepository;
    const service = new TransactionService(repository);

    await expect(
      service.getReceipt('user-1', 'transaction-1'),
    ).rejects.toMatchObject({
      statusCode: 409,
    });
  });

  it('should create a reconciled CSV statement', async () => {
    const repository = {} as ITransactionRepository;
    const service = new TransactionService(repository);
    const csv = service.createStatementCsv({
      from: new Date('2026-12-01T00:00:00Z'),
      to: new Date('2026-12-31T23:59:59Z'),
      currency: 'NGN',
      transactionCount: 1,
      successfulAmount: '500000',
      pendingAmount: '0',
      failedAmount: '0',
      totalAmount: '500000',
      transactions: [
        {
          reference: 'salary:provider-ref',
          type: 'SALARY_RECEIVED',
          status: 'SUCCESSFUL',
          description: 'Salary received',
          source: 'Payment provider',
          destination: 'Salary account salary-account-1',
          amount: '500000',
          feeAmount: '0',
          date: new Date('2026-12-13T07:01:00Z'),
        },
      ],
    });

    expect(csv).toContain('salary:provider-ref');
    expect(csv).toContain('500000');
  });
});
