import type { PrismaClient } from '../generated/prisma/client.js';

import {
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
  SplitRuleStatus,
} from '../generated/prisma/client.js';

import type {
  ISplitExecutionRepository,
  ISplitExecutionRecord,
} from '../interfaces/splitExecution.interface.js';

class SplitExecutionRepository implements ISplitExecutionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapExecution(execution: {
    id: string;
    type: 'AUTOMATIC' | 'MANUAL';
    status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED';
    salaryAmount: bigint;
    allocatedAmount: bigint;
    remainingAmount: bigint;
    walletAmount: bigint;
    beneficiaryAmount: bigint;
    createdAt: Date;
    allocations: ISplitExecutionRecord['allocations'];
  }): ISplitExecutionRecord {
    return execution;
  }

  private async getActiveRules(userId: string) {
    return this.prisma.splitRule.findMany({
      where: { userId, status: SplitRuleStatus.ACTIVE, deletedAt: null },
      include: {
        wallet: { select: { id: true, name: true, deletedAt: true } },
        beneficiary: {
          select: {
            id: true,
            name: true,
            verificationStatus: true,
            deletedAt: true,
          },
        },
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
  }

  private calculateRequestedAmount(
    originalAmount: bigint,
    rule: {
      allocationMethod: SplitRuleAllocationMethod;
      fixedAmount: bigint | null;
      percentageBps: number | null;
    },
  ): bigint {
    if (rule.allocationMethod === SplitRuleAllocationMethod.FIXED) {
      return rule.fixedAmount ?? BigInt(0);
    }

    return (
      (originalAmount * BigInt(rule.percentageBps ?? 0)) / BigInt(10000)
    );
  }

  async previewRunNow(userId: string): Promise<ISplitExecutionRecord> {
    const account = await this.prisma.salaryAccount.findUnique({
      where: { userId },
    });

    const available =
      account?.status === 'ACTIVE' ? account.availableBalance : BigInt(0);
    const rules = await this.getActiveRules(userId);
    let remaining = available;
    let allocated = BigInt(0);
    let walletAmount = BigInt(0);
    let beneficiaryAmount = BigInt(0);
    let hasSkipped = false;

    const allocations: ISplitExecutionRecord['allocations'] = [];

    for (const rule of rules) {
      const requested = this.calculateRequestedAmount(available, rule);
      let status = 'SUCCESSFUL';
      let reason: string | null = null;
      let actual = requested;

      if (requested > remaining) {
        status = 'SKIPPED_INSUFFICIENT_FUNDS';
        reason = `Insufficient available funds. Requested ${requested.toString()} kobo; ${remaining.toString()} kobo available.`;
        actual = BigInt(0);
      } else if (
        rule.destinationType === SplitRuleDestinationType.WALLET &&
        (!rule.wallet || rule.wallet.deletedAt)
      ) {
        status = 'SKIPPED_ELIGIBILITY';
        reason = 'The wallet destination is not eligible.';
        actual = BigInt(0);
      } else if (
        rule.destinationType === SplitRuleDestinationType.BENEFICIARY &&
        (!rule.beneficiary ||
          rule.beneficiary.deletedAt ||
          rule.beneficiary.verificationStatus !== 'VERIFIED')
      ) {
        status = 'SKIPPED_ELIGIBILITY';
        reason = 'The beneficiary destination is not eligible.';
        actual = BigInt(0);
      } else if (
        rule.destinationType === SplitRuleDestinationType.BENEFICIARY
      ) {
        status = 'SKIPPED_ELIGIBILITY';
        reason = 'Beneficiary transfer execution is not currently supported.';
        actual = BigInt(0);
      }

      if (status === 'SUCCESSFUL') {
        allocated += actual;
        remaining -= actual;
        if (rule.destinationType === SplitRuleDestinationType.WALLET) {
          walletAmount += actual;
        } else {
          beneficiaryAmount += actual;
        }
      } else {
        hasSkipped = true;
      }

      allocations.push({
        id: '',
        ruleId: rule.id,
        ruleName: rule.name,
        destinationType: rule.destinationType,
        destinationId:
          rule.destinationType === SplitRuleDestinationType.WALLET
            ? rule.walletId
            : rule.beneficiaryId,
        destinationName:
          rule.destinationType === SplitRuleDestinationType.WALLET
            ? (rule.wallet?.name ?? 'Wallet')
            : (rule.beneficiary?.name ?? 'Beneficiary'),
        allocationMethod: rule.allocationMethod,
        requestedAmount: requested,
        actualAmount: actual,
        priority: rule.priority,
        status,
        reason,
        transactionReference: null,
        createdAt: new Date(),
      });
    }

    const status:
      | 'PENDING'
      | 'SUCCESSFUL'
      | 'PARTIALLY_COMPLETED'
      | 'FAILED' =
      allocated === BigInt(0)
        ? 'FAILED'
        : hasSkipped
          ? 'PARTIALLY_COMPLETED'
          : 'SUCCESSFUL';

    return {
      id: '',
      type: 'MANUAL',
      status,
      salaryAmount: available,
      allocatedAmount: allocated,
      remainingAmount: remaining,
      walletAmount,
      beneficiaryAmount,
      createdAt: new Date(),
      allocations,
    };
  }

  async runNow(userId: string): Promise<ISplitExecutionRecord> {
    return this.prisma.$transaction(async (tx) => {
      const account = await tx.salaryAccount.findUnique({ where: { userId } });
      if (!account || account.status !== 'ACTIVE') {
        throw new Error(
          'A confirmed salary account balance is required for Run Now.',
        );
      }

      const available = account.availableBalance;
      if (available <= BigInt(0)) {
        throw new Error(
          'No eligible confirmed salary funds are available for Run Now.',
        );
      }

      const rules = await tx.splitRule.findMany({
        where: { userId, status: SplitRuleStatus.ACTIVE, deletedAt: null },
        include: {
          wallet: { select: { id: true, name: true, deletedAt: true } },
          beneficiary: {
            select: {
              id: true,
              name: true,
              verificationStatus: true,
              deletedAt: true,
            },
          },
        },
        orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
      });

      const execution = await tx.splitExecution.create({
        data: {
          userId,
          salaryAccountId: account.id,
          type: 'MANUAL',
          status: 'PENDING',
          salaryAmount: available,
          remainingAmount: available,
        },
      });

      let remaining = available;
      let allocated = BigInt(0);
      let walletAmount = BigInt(0);
      let beneficiaryAmount = BigInt(0);
      let hasSuccess = false;
      let hasNonSuccess = false;

      for (const rule of rules) {
        const requested = this.calculateRequestedAmount(available, rule);
        let status:
          | 'SUCCESSFUL'
          | 'SKIPPED_INSUFFICIENT_FUNDS'
          | 'SKIPPED_ELIGIBILITY' = 'SUCCESSFUL';
        let reason: string | null = null;
        let actual = requested;

        if (requested > remaining) {
          status = 'SKIPPED_INSUFFICIENT_FUNDS';
          reason = `Insufficient available funds. Requested ${requested.toString()} kobo; ${remaining.toString()} kobo available.`;
          actual = BigInt(0);
        } else if (
          rule.destinationType === SplitRuleDestinationType.WALLET &&
          (!rule.wallet || rule.wallet.deletedAt)
        ) {
          status = 'SKIPPED_ELIGIBILITY';
          reason = 'The wallet destination is not eligible.';
          actual = BigInt(0);
        } else if (
          rule.destinationType === SplitRuleDestinationType.BENEFICIARY &&
          (!rule.beneficiary ||
            rule.beneficiary.deletedAt ||
            rule.beneficiary.verificationStatus !== 'VERIFIED')
        ) {
          status = 'SKIPPED_ELIGIBILITY';
          reason = 'The beneficiary destination is not eligible.';
          actual = BigInt(0);
        } else if (
          rule.destinationType === SplitRuleDestinationType.BENEFICIARY
        ) {
          status = 'SKIPPED_ELIGIBILITY';
          reason = 'Beneficiary transfer execution is not currently supported.';
          actual = BigInt(0);
        }

        if (
          status === 'SUCCESSFUL' &&
          rule.destinationType === SplitRuleDestinationType.WALLET &&
          rule.wallet
        ) {
          const wallet = await tx.wallet.findUnique({
            where: { id: rule.wallet.id },
          });

          if (wallet && wallet.deletedAt === null) {
            await tx.wallet.update({
              where: { id: wallet.id },
              data: { balance: wallet.balance + actual },
            });
            await tx.walletTransaction.create({
              data: {
                walletId: wallet.id,
                type: 'SALARY_ALLOCATION',
                status: 'COMPLETED',
                amount: actual,
                balanceBefore: wallet.balance,
                balanceAfter: wallet.balance + actual,
                reference: `split-${execution.id}-${rule.id}`,
                description: 'Manual split from salary account',
              },
            });
          } else {
            status = 'SKIPPED_ELIGIBILITY';
            reason = 'The wallet destination is not eligible.';
            actual = BigInt(0);
          }
        }

        if (status === 'SUCCESSFUL') {
          hasSuccess = true;
          allocated += actual;
          remaining -= actual;
          if (rule.destinationType === SplitRuleDestinationType.WALLET) {
            walletAmount += actual;
          } else {
            beneficiaryAmount += actual;
          }
        } else {
          hasNonSuccess = true;
        }

        await tx.splitExecutionAllocation.create({
          data: {
            executionId: execution.id,
            ruleId: rule.id,
            ruleName: rule.name,
            destinationType: rule.destinationType,
            destinationId:
              rule.destinationType === SplitRuleDestinationType.WALLET
                ? rule.walletId
                : rule.beneficiaryId,
            destinationName:
              rule.destinationType === SplitRuleDestinationType.WALLET
                ? (rule.wallet?.name ?? 'Wallet')
                : (rule.beneficiary?.name ?? 'Beneficiary'),
            allocationMethod: rule.allocationMethod,
            requestedAmount: requested,
            actualAmount: actual,
            priority: rule.priority,
            status,
            reason,
            transactionReference:
              status === 'SUCCESSFUL'
                ? `split-${execution.id}-${rule.id}`
                : null,
          },
        });
      }

      await tx.salaryAccount.update({
        where: { id: account.id },
        data: { availableBalance: remaining },
      });

      const finalStatus = hasSuccess && hasNonSuccess
        ? 'PARTIALLY_COMPLETED'
        : hasSuccess
          ? 'SUCCESSFUL'
          : 'FAILED';

      const updated = await tx.splitExecution.update({
        where: { id: execution.id },
        data: {
          status: finalStatus,
          allocatedAmount: allocated,
          remainingAmount: remaining,
          walletAmount,
          beneficiaryAmount,
        },
        include: {
          allocations: {
            orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });

      return this.mapExecution(updated);
    });
  }

  async findExecutionsByUserId(
    userId: string,
  ): Promise<ISplitExecutionRecord[]> {
    const executions = await this.prisma.splitExecution.findMany({
      where: { userId },
      include: {
        allocations: {
          orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return executions.map((execution) => this.mapExecution(execution));
  }

  async findExecutionById(
    userId: string,
    executionId: string,
  ): Promise<ISplitExecutionRecord | null> {
    const execution = await this.prisma.splitExecution.findFirst({
      where: { id: executionId, userId },
      include: {
        allocations: {
          orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    return execution ? this.mapExecution(execution) : null;
  }

  async processConfirmedSalaryPayment(
    userId: string,
    providerReference: string,
    amount: bigint,
  ): Promise<ISplitExecutionRecord> {
    return this.prisma.$transaction(async (tx) => {
      const existingPayment = await tx.salaryPayment.findUnique({
        where: { providerReference },
        include: {
          splitExecutions: {
            include: {
              allocations: {
                orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
              },
            },
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (existingPayment?.splitExecutions[0]) {
        return this.mapExecution(existingPayment.splitExecutions[0]);
      }

      const account = await tx.salaryAccount.findUnique({ where: { userId } });
      if (!account || account.status !== 'ACTIVE') {
        throw new Error('A confirmed active salary account is required.');
      }

      const payment = await tx.salaryPayment.create({
        data: {
          salaryAccountId: account.id,
          providerReference,
          amount,
          status: 'CONFIRMED',
          confirmedAt: new Date(),
        },
      });

      const rules = await tx.splitRule.findMany({
        where: { userId, status: SplitRuleStatus.ACTIVE, deletedAt: null },
        include: {
          wallet: { select: { id: true, name: true, deletedAt: true } },
          beneficiary: {
            select: {
              id: true,
              name: true,
              verificationStatus: true,
              deletedAt: true,
            },
          },
        },
        orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
      });

      const execution = await tx.splitExecution.create({
        data: {
          userId,
          salaryAccountId: account.id,
          salaryPaymentId: payment.id,
          type: 'AUTOMATIC',
          status: 'PENDING',
          salaryAmount: amount,
          remainingAmount: amount,
        },
      });

      let remaining = amount;
      let allocated = BigInt(0);
      let walletAmount = BigInt(0);
      let hasSuccess = false;
      let hasNonSuccess = false;

      for (const rule of rules) {
        const requested = this.calculateRequestedAmount(amount, rule);
        let status:
          | 'SUCCESSFUL'
          | 'SKIPPED_INSUFFICIENT_FUNDS'
          | 'SKIPPED_ELIGIBILITY' = 'SUCCESSFUL';
        let reason: string | null = null;
        let actual = requested;

        if (requested > remaining) {
          status = 'SKIPPED_INSUFFICIENT_FUNDS';
          reason = `Insufficient available funds. Requested ${requested.toString()} kobo; ${remaining.toString()} kobo available.`;
          actual = BigInt(0);
        } else if (
          rule.destinationType === SplitRuleDestinationType.WALLET &&
          (!rule.wallet || rule.wallet.deletedAt)
        ) {
          status = 'SKIPPED_ELIGIBILITY';
          reason = 'The wallet destination is not eligible.';
          actual = BigInt(0);
        } else if (
          rule.destinationType === SplitRuleDestinationType.BENEFICIARY
        ) {
          status = 'SKIPPED_ELIGIBILITY';
          reason = 'Beneficiary transfer execution is not currently supported.';
          actual = BigInt(0);
        }

        if (
          status === 'SUCCESSFUL' &&
          rule.destinationType === SplitRuleDestinationType.WALLET &&
          rule.wallet
        ) {
          const wallet = await tx.wallet.findUnique({
            where: { id: rule.wallet.id },
          });
          if (wallet && wallet.deletedAt === null) {
            await tx.wallet.update({
              where: { id: wallet.id },
              data: { balance: wallet.balance + actual },
            });
            await tx.walletTransaction.create({
              data: {
                walletId: wallet.id,
                type: 'SALARY_ALLOCATION',
                status: 'COMPLETED',
                amount: actual,
                balanceBefore: wallet.balance,
                balanceAfter: wallet.balance + actual,
                reference: `split-${execution.id}-${rule.id}`,
                description: 'Automatic split from confirmed salary payment',
              },
            });
          } else {
            status = 'SKIPPED_ELIGIBILITY';
            reason = 'The wallet destination is not eligible.';
            actual = BigInt(0);
          }
        }

        if (status === 'SUCCESSFUL') {
          hasSuccess = true;
          allocated += actual;
          remaining -= actual;
          walletAmount += actual;
        } else {
          hasNonSuccess = true;
        }

        await tx.splitExecutionAllocation.create({
          data: {
            executionId: execution.id,
            ruleId: rule.id,
            ruleName: rule.name,
            destinationType: rule.destinationType,
            destinationId:
              rule.destinationType === SplitRuleDestinationType.WALLET
                ? rule.walletId
                : rule.beneficiaryId,
            destinationName:
              rule.destinationType === SplitRuleDestinationType.WALLET
                ? (rule.wallet?.name ?? 'Wallet')
                : (rule.beneficiary?.name ?? 'Beneficiary'),
            allocationMethod: rule.allocationMethod,
            requestedAmount: requested,
            actualAmount: actual,
            priority: rule.priority,
            status,
            reason,
            transactionReference:
              status === 'SUCCESSFUL'
                ? `split-${execution.id}-${rule.id}`
                : null,
          },
        });
      }

      await tx.salaryAccount.update({
        where: { id: account.id },
        data: { availableBalance: account.availableBalance + amount - allocated },
      });

      const finalStatus = hasSuccess && hasNonSuccess
        ? 'PARTIALLY_COMPLETED'
        : hasSuccess
          ? 'SUCCESSFUL'
          : 'FAILED';

      const updated = await tx.splitExecution.update({
        where: { id: execution.id },
        data: {
          status: finalStatus,
          allocatedAmount: allocated,
          remainingAmount: remaining,
          walletAmount,
          beneficiaryAmount: BigInt(0),
        },
        include: {
          allocations: {
            orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });

      return this.mapExecution(updated);
    });
  }
}

export default SplitExecutionRepository;
