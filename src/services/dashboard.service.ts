import type { DashboardDto } from '../dtos/dashboard.dto.js';
import type {
  IDashboardRepository,
  IDashboardService,
} from '../interfaces/dashboard.interface.js';
import type { ITransactionService } from '../interfaces/transaction.interface.js';
import { getNextExpectedSalaryDate } from '../utils/expectedSalaryDate.util.js';

const getCurrentMonthRange = (): { from: Date; to: Date } => {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const to = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59, 999),
  );

  return { from, to };
};

class DashboardService implements IDashboardService {
  constructor(
    private readonly repository: IDashboardRepository,
    private readonly transactionService: ITransactionService,
  ) {}

  async getDashboard(userId: string): Promise<DashboardDto> {
    const period = getCurrentMonthRange();
    const [overview, recentTransactions] = await Promise.all([
      this.repository.getOverview(userId, period.from, period.to),
      this.transactionService.getTransactions(userId, {
        page: 1,
        limit: 10,
      }),
    ]);

    const account = overview.account;
    const settings = overview.settings;
    const expectedSalaryDate = getNextExpectedSalaryDate(
      settings?.expectedSalaryDay ?? null,
      settings?.timezone ?? 'Africa/Lagos',
    );
    const totalWalletBalance = overview.wallets.reduce(
      (total, wallet) => total + wallet.balance,
      BigInt(0),
    );
    const setupPrompts: DashboardDto['setupPrompts'] = [];

    if (!account) {
      setupPrompts.push({
        code: 'SALARY_ACCOUNT_REQUIRED',
        message: 'Set up your dedicated salary account.',
        action: 'SET_UP_SALARY_ACCOUNT',
      });
    } else if (account.status !== 'ACTIVE') {
      setupPrompts.push({
        code: 'SALARY_ACCOUNT_SETUP',
        message: 'Complete your salary account setup.',
        action: 'COMPLETE_SALARY_SETUP',
      });
    }

    if (!settings?.expectedSalaryDay) {
      setupPrompts.push({
        code: 'EXPECTED_SALARY_DATE_REQUIRED',
        message: 'Set your expected salary date.',
        action: 'SET_EXPECTED_SALARY_DATE',
      });
    }

    if (overview.activeRuleCount === 0) {
      setupPrompts.push({
        code: 'ACTIVE_SPLIT_RULE_REQUIRED',
        message: 'Create an active split rule to allocate salary funds.',
        action: 'CREATE_SPLIT_RULE',
      });
    }

    const availableAmount =
      account?.status === 'ACTIVE' ? account.availableBalance : BigInt(0);
    const runNowEligible =
      account?.status === 'ACTIVE' &&
      availableAmount > BigInt(0) &&
      overview.activeRuleCount > 0;

    return {
      salaryAccount: account
        ? {
            id: account.id,
            provider: account.provider,
            status: account.status,
            accountName: account.accountName,
            accountNumberLast4: account.accountNumberLast4,
            bankName: account.bankName,
            currency: account.currency,
            availableBalance: account.availableBalance.toString(),
          }
        : null,
      salaryReceived: {
        periodLabel: 'Current calendar month',
        from: period.from,
        to: period.to,
        amount: overview.salaryReceived.toString(),
      },
      totalAllocated: overview.totalAllocated.toString(),
      totalWalletBalance: totalWalletBalance.toString(),
      salaryRemaining: availableAmount.toString(),
      nextExpectedSalaryDate: expectedSalaryDate,
      nextExpectedSplitDate: expectedSalaryDate,
      recentSplitActivity: overview.recentSplitActivity.map((execution) => ({
        id: execution.id,
        type: execution.type,
        status: execution.status,
        salaryAmount: execution.salaryAmount.toString(),
        allocatedAmount: execution.allocatedAmount.toString(),
        pendingAmount: execution.pendingAmount.toString(),
        remainingAmount: execution.remainingAmount.toString(),
        createdAt: execution.createdAt,
      })),
      wallets: overview.wallets.map((wallet) => ({
        id: wallet.id,
        name: wallet.name,
        category: wallet.category,
        balance: wallet.balance.toString(),
      })),
      recentTransactions: recentTransactions.items,
      setupPrompts,
      runNow: {
        eligible: runNowEligible,
        availableAmount: availableAmount.toString(),
        reason: runNowEligible
          ? null
          : account?.status !== 'ACTIVE'
            ? 'A confirmed salary account is required.'
            : availableAmount <= BigInt(0)
              ? 'No unallocated salary funds are available.'
              : 'At least one active split rule is required.',
      },
    };
  }
}

export default DashboardService;
