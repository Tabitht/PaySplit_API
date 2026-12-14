import { jest } from '@jest/globals';

import type { IDashboardRepository } from '../../../src/interfaces/dashboard.interface.js';
import type { ITransactionService } from '../../../src/interfaces/transaction.interface.js';
import DashboardService from '../../../src/services/dashboard.service.js';

describe('DashboardService', () => {
  it('should provide authoritative dashboard values and run-now eligibility', async () => {
    const repository = {
      getOverview: jest.fn().mockResolvedValue({
        account: {
          id: 'salary-account-1',
          provider: 'PAYSTACK',
          status: 'ACTIVE',
          accountName: 'PaySplit Salary',
          accountNumberLast4: '1234',
          bankName: 'Test Bank',
          currency: 'NGN',
          availableBalance: BigInt(250000),
        },
        settings: {
          expectedSalaryDay: 25,
          timezone: 'Africa/Lagos',
        },
        wallets: [
          {
            id: 'wallet-1',
            name: 'Savings',
            category: 'SAVINGS',
            balance: BigInt(100000),
          },
        ],
        salaryReceived: BigInt(500000),
        totalAllocated: BigInt(250000),
        recentSplitActivity: [],
        activeRuleCount: 1,
      }),
    } as IDashboardRepository;
    const transactionService = {
      getTransactions: jest.fn().mockResolvedValue({
        items: [],
        pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
      }),
    } as ITransactionService;
    const service = new DashboardService(repository, transactionService);

    const dashboard = await service.getDashboard('user-1');

    expect(dashboard.salaryReceived.amount).toBe('500000');
    expect(dashboard.totalAllocated).toBe('250000');
    expect(dashboard.totalWalletBalance).toBe('100000');
    expect(dashboard.salaryRemaining).toBe('250000');
    expect(dashboard.nextExpectedSalaryDate).not.toBeNull();
    expect(dashboard.runNow).toMatchObject({
      eligible: true,
      availableAmount: '250000',
    });
  });
});
