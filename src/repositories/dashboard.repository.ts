import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  IDashboardOverviewRecord,
  IDashboardRepository,
} from '../interfaces/dashboard.interface.js';

class DashboardRepository implements IDashboardRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async getOverview(
    userId: string,
    periodFrom: Date,
    periodTo: Date,
  ): Promise<IDashboardOverviewRecord> {
    const [
      account,
      settings,
      wallets,
      salaryReceived,
      totalAllocated,
      recentSplitActivity,
      activeRuleCount,
    ] = await Promise.all([
      this.prisma.salaryAccount.findUnique({
        where: { userId },
        select: {
          id: true,
          provider: true,
          status: true,
          accountName: true,
          accountNumberLast4: true,
          bankName: true,
          currency: true,
          availableBalance: true,
        },
      }),
      this.prisma.salarySettings.findUnique({
        where: { userId },
        select: {
          expectedSalaryDay: true,
          timezone: true,
        },
      }),
      this.prisma.wallet.findMany({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          name: true,
          category: true,
          balance: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.financialTransaction.aggregate({
        where: {
          userId,
          type: 'SALARY_RECEIVED',
          status: 'SUCCESSFUL',
          createdAt: { gte: periodFrom, lte: periodTo },
        },
        _sum: { amount: true },
      }),
      this.prisma.financialTransaction.aggregate({
        where: {
          userId,
          type: {
            in: ['WALLET_ALLOCATION', 'BENEFICIARY_TRANSFER'],
          },
          status: 'SUCCESSFUL',
        },
        _sum: { amount: true },
      }),
      this.prisma.splitExecution.findMany({
        where: { userId },
        select: {
          id: true,
          type: true,
          status: true,
          salaryAmount: true,
          allocatedAmount: true,
          pendingAmount: true,
          remainingAmount: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.splitRule.count({
        where: {
          userId,
          status: 'ACTIVE',
          deletedAt: null,
        },
      }),
    ]);

    return {
      account,
      settings,
      wallets,
      salaryReceived: salaryReceived._sum.amount ?? BigInt(0),
      totalAllocated: totalAllocated._sum.amount ?? BigInt(0),
      recentSplitActivity,
      activeRuleCount,
    };
  }
}

export default DashboardRepository;
