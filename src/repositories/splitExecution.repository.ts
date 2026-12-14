import type { PrismaClient } from '../generated/prisma/client.js';

import {
  SplitRuleDestinationType,
  SplitRuleStatus,
} from '../generated/prisma/client.js';

import type {
  ISplitExecutionRepository,
  ISplitExecutionRecord,
} from '../interfaces/splitExecution.interface.js';
import { AppError } from '../utils/appError.util.js';
import { calculateRequestedSplitAmount } from '../utils/splitAllocation.util.js';
import { makeTransferReference } from '../utils/transferReference.util.js';
import { createFinancialTransactionWithLedger } from '../utils/financialLedger.util.js';

class SplitExecutionRepository implements ISplitExecutionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  private mapExecution(execution: {
    id: string;
    type: 'AUTOMATIC' | 'MANUAL';
    status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED';
    salaryAmount: bigint;
    allocatedAmount: bigint;
    pendingAmount: bigint;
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

  async previewRunNow(userId: string): Promise<ISplitExecutionRecord> {
    const account = await this.prisma.salaryAccount.findUnique({
      where: { userId },
    });

    const available =
      account?.status === 'ACTIVE' ? account.availableBalance : BigInt(0);
    const rules = await this.getActiveRules(userId);
    let remaining = available;
    let allocated = BigInt(0);
    let pendingAmount = BigInt(0);
    let walletAmount = BigInt(0);
    let beneficiaryAmount = BigInt(0);
    let hasSkipped = false;
    let hasPending = false;

    const allocations: ISplitExecutionRecord['allocations'] = [];

    for (const rule of rules) {
      const requested = calculateRequestedSplitAmount(available, rule);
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
        status = 'PENDING';
        reason = 'Transfer will be submitted to Paystack after confirmation.';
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
      } else if (status === 'PENDING') {
        hasPending = true;
        pendingAmount += requested;
        remaining -= requested;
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

    const status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED' =
      hasPending
        ? 'PENDING'
        : allocated === BigInt(0)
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
      pendingAmount,
      remainingAmount: remaining,
      walletAmount,
      beneficiaryAmount,
      createdAt: new Date(),
      allocations,
    };
  }

  async runNow(
    userId: string,
    idempotencyKey: string,
  ): Promise<ISplitExecutionRecord> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const priorExecution = await tx.splitExecution.findUnique({
            where: { idempotencyKey: `${userId}:${idempotencyKey}` },
            include: {
              allocations: {
                orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
              },
            },
          });

          if (priorExecution) {
            return this.mapExecution(priorExecution);
          }

          const account = await tx.salaryAccount.findUnique({
            where: { userId },
          });
          if (!account || account.status !== 'ACTIVE') {
            throw new AppError(
              'A confirmed salary account balance is required for Run Now.',
              422,
            );
          }

          const available = account.availableBalance;
          if (available <= BigInt(0)) {
            throw new AppError(
              'No eligible confirmed salary funds are available for Run Now.',
              422,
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
              idempotencyKey: `${userId}:${idempotencyKey}`,
              salaryAmount: available,
              remainingAmount: available,
            },
          });

          let remaining = available;
          let allocated = BigInt(0);
          let pendingAmount = BigInt(0);
          let walletAmount = BigInt(0);
          let beneficiaryAmount = BigInt(0);
          let hasSuccess = false;
          let hasNonSuccess = false;
          let hasPending = false;

          for (const rule of rules) {
            const sourceBalanceBefore = remaining;
            let walletTransactionId: string | null = null;
            let walletBalanceBefore = BigInt(0);
            let walletBalanceAfter = BigInt(0);
            const requested = calculateRequestedSplitAmount(available, rule);
            let status:
              | 'SUCCESSFUL'
              | 'PENDING'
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
              status = 'PENDING';
              reason = 'Transfer is queued for Paystack processing.';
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
                const walletTransaction = await tx.walletTransaction.create({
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
                walletTransactionId = walletTransaction.id;
                walletBalanceBefore = wallet.balance;
                walletBalanceAfter = wallet.balance + actual;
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
            } else if (status === 'PENDING') {
              hasPending = true;
              hasNonSuccess = true;
              pendingAmount += requested;
              remaining -= requested;
            } else {
              hasNonSuccess = true;
            }

            const transferReference =
              status === 'PENDING' ? makeTransferReference() : null;
            const allocation = await tx.splitExecutionAllocation.create({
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
                  status === 'PENDING'
                    ? transferReference
                    : status === 'SUCCESSFUL'
                      ? `split-${execution.id}-${rule.id}`
                      : null,
              },
            });

            if (
              status === 'SUCCESSFUL' &&
              rule.destinationType === SplitRuleDestinationType.WALLET &&
              walletTransactionId
            ) {
              await createFinancialTransactionWithLedger(tx, {
                userId,
                reference: `split-${execution.id}-${rule.id}`,
                type: 'WALLET_ALLOCATION',
                status: 'SUCCESSFUL',
                amount: actual,
                description: 'Manual split from salary account',
                sourceAccountType: 'SALARY_ACCOUNT',
                sourceAccountId: account.id,
                destinationAccountType: 'WALLET',
                destinationAccountId: rule.walletId ?? undefined,
                relatedWalletTransactionId: walletTransactionId,
                relatedSplitExecutionId: execution.id,
                relatedSplitAllocationId: allocation.id,
                completedAt: new Date(),
                sourceBalanceBefore,
                sourceBalanceAfter: remaining,
                destinationBalanceBefore: walletBalanceBefore,
                destinationBalanceAfter: walletBalanceAfter,
              });
            }

            if (status === 'PENDING') {
              if (!rule.beneficiary || !transferReference) {
                throw new Error(
                  'Eligible beneficiary is required for a pending transfer.',
                );
              }
              const beneficiaryTransfer = await tx.beneficiaryTransfer.create({
                data: {
                  allocationId: allocation.id,
                  beneficiaryId: rule.beneficiary.id,
                  reference: transferReference,
                  amount: requested,
                },
              });

              await createFinancialTransactionWithLedger(tx, {
                userId,
                reference: transferReference,
                type: 'BENEFICIARY_TRANSFER',
                status: 'PENDING',
                amount: requested,
                description: 'Beneficiary transfer queued',
                sourceAccountType: 'SALARY_ACCOUNT',
                sourceAccountId: account.id,
                destinationAccountType: 'BENEFICIARY',
                destinationAccountId: rule.beneficiary.id,
                providerReference: transferReference,
                relatedBeneficiaryTransferId: beneficiaryTransfer.id,
                relatedSplitExecutionId: execution.id,
                relatedSplitAllocationId: allocation.id,
                sourceBalanceBefore,
                sourceBalanceAfter: remaining,
                destinationBalanceBefore: BigInt(0),
                destinationBalanceAfter: requested,
              });
            }
          }

          await tx.salaryAccount.update({
            where: { id: account.id },
            data: { availableBalance: remaining },
          });

          if (allocated > BigInt(0)) {
            await tx.salaryLedgerEntry.create({
              data: {
                salaryAccountId: account.id,
                type: 'SPLIT_DEBIT',
                amount: allocated,
                balanceBefore: available,
                balanceAfter: available - allocated,
                reference: `salary-split-${execution.id}`,
                description: 'Manual salary split allocations',
              },
            });
          }
          if (pendingAmount > BigInt(0)) {
            await tx.salaryLedgerEntry.create({
              data: {
                salaryAccountId: account.id,
                type: 'SPLIT_RESERVATION',
                amount: pendingAmount,
                balanceBefore: available - allocated,
                balanceAfter: remaining,
                reference: `salary-reservation-${execution.id}`,
                description: 'Funds reserved for pending beneficiary transfers',
              },
            });
          }

          const finalStatus = hasPending
            ? 'PENDING'
            : hasSuccess && hasNonSuccess
              ? 'PARTIALLY_COMPLETED'
              : hasSuccess
                ? 'SUCCESSFUL'
                : 'FAILED';

          const updated = await tx.splitExecution.update({
            where: { id: execution.id },
            data: {
              status: finalStatus,
              allocatedAmount: allocated,
              pendingAmount,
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
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error.code === 'P2002' || error.code === 'P2034')
      ) {
        const priorExecution = await this.prisma.splitExecution.findUnique({
          where: { idempotencyKey: `${userId}:${idempotencyKey}` },
          include: {
            allocations: {
              orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
            },
          },
        });

        if (priorExecution) {
          return this.mapExecution(priorExecution);
        }
      }

      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2034'
      ) {
        throw new AppError(
          'A split is already processing your available salary funds. Please retry.',
          409,
        );
      }

      throw error;
    }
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
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const existingPayment = await tx.salaryPayment.findUnique({
            where: { providerReference },
            include: {
              splitExecution: {
                include: {
                  allocations: {
                    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
                  },
                },
              },
            },
          });

          const account = await tx.salaryAccount.findUnique({
            where: { userId },
          });
          if (!account || account.status !== 'ACTIVE') {
            throw new AppError(
              'A confirmed active salary account is required.',
              422,
            );
          }

          if (existingPayment) {
            if (
              existingPayment.salaryAccountId !== account.id ||
              existingPayment.amount !== amount
            ) {
              throw new AppError(
                'The payment reference does not match the confirmed salary account payment.',
                422,
              );
            }

            if (existingPayment.splitExecution) {
              return this.mapExecution(existingPayment.splitExecution);
            }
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

          const balanceAfterCredit = account.availableBalance + amount;
          await tx.salaryLedgerEntry.create({
            data: {
              salaryAccountId: account.id,
              type: 'SALARY_CREDIT',
              amount,
              balanceBefore: account.availableBalance,
              balanceAfter: balanceAfterCredit,
              reference: `salary-credit-${providerReference}`,
              description: 'Confirmed salary payment received',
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

          await createFinancialTransactionWithLedger(tx, {
            userId,
            reference: `salary:${providerReference}`,
            type: 'SALARY_RECEIVED',
            status: 'SUCCESSFUL',
            amount,
            description: 'Confirmed salary payment received',
            sourceAccountType: 'PROVIDER',
            destinationAccountType: 'SALARY_ACCOUNT',
            destinationAccountId: account.id,
            providerReference,
            relatedSalaryPaymentId: payment.id,
            relatedSplitExecutionId: execution.id,
            completedAt: new Date(),
            sourceBalanceBefore: amount,
            sourceBalanceAfter: BigInt(0),
            destinationBalanceBefore: account.availableBalance,
            destinationBalanceAfter: balanceAfterCredit,
          });

          let remaining = amount;
          let allocated = BigInt(0);
          let pendingAmount = BigInt(0);
          let walletAmount = BigInt(0);
          let beneficiaryAmount = BigInt(0);
          let hasSuccess = false;
          let hasNonSuccess = false;
          let hasPending = false;

          for (const rule of rules) {
            const sourceBalanceBefore = remaining;
            let walletTransactionId: string | null = null;
            let walletBalanceBefore = BigInt(0);
            let walletBalanceAfter = BigInt(0);
            const requested = calculateRequestedSplitAmount(amount, rule);
            let status:
              | 'SUCCESSFUL'
              | 'PENDING'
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
              status = 'PENDING';
              reason = 'Transfer is queued for Paystack processing.';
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
                const walletTransaction = await tx.walletTransaction.create({
                  data: {
                    walletId: wallet.id,
                    type: 'SALARY_ALLOCATION',
                    status: 'COMPLETED',
                    amount: actual,
                    balanceBefore: wallet.balance,
                    balanceAfter: wallet.balance + actual,
                    reference: `split-${execution.id}-${rule.id}`,
                    description:
                      'Automatic split from confirmed salary payment',
                  },
                });
                walletTransactionId = walletTransaction.id;
                walletBalanceBefore = wallet.balance;
                walletBalanceAfter = wallet.balance + actual;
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
            } else if (status === 'PENDING') {
              hasPending = true;
              hasNonSuccess = true;
              pendingAmount += requested;
              remaining -= requested;
            } else {
              hasNonSuccess = true;
            }

            const transferReference =
              status === 'PENDING' ? makeTransferReference() : null;
            const allocation = await tx.splitExecutionAllocation.create({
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
                  status === 'PENDING'
                    ? transferReference
                    : status === 'SUCCESSFUL'
                      ? `split-${execution.id}-${rule.id}`
                      : null,
              },
            });

            if (
              status === 'SUCCESSFUL' &&
              rule.destinationType === SplitRuleDestinationType.WALLET &&
              walletTransactionId
            ) {
              await createFinancialTransactionWithLedger(tx, {
                userId,
                reference: `split-${execution.id}-${rule.id}`,
                type: 'WALLET_ALLOCATION',
                status: 'SUCCESSFUL',
                amount: actual,
                description: 'Automatic split from confirmed salary payment',
                sourceAccountType: 'SALARY_ACCOUNT',
                sourceAccountId: account.id,
                destinationAccountType: 'WALLET',
                destinationAccountId: rule.walletId ?? undefined,
                relatedWalletTransactionId: walletTransactionId,
                relatedSplitExecutionId: execution.id,
                relatedSplitAllocationId: allocation.id,
                completedAt: new Date(),
                sourceBalanceBefore,
                sourceBalanceAfter: remaining,
                destinationBalanceBefore: walletBalanceBefore,
                destinationBalanceAfter: walletBalanceAfter,
              });
            }

            if (status === 'PENDING') {
              if (!rule.beneficiary || !transferReference) {
                throw new Error(
                  'Eligible beneficiary is required for a pending transfer.',
                );
              }
              const beneficiaryTransfer = await tx.beneficiaryTransfer.create({
                data: {
                  allocationId: allocation.id,
                  beneficiaryId: rule.beneficiary.id,
                  reference: transferReference,
                  amount: requested,
                },
              });

              await createFinancialTransactionWithLedger(tx, {
                userId,
                reference: transferReference,
                type: 'BENEFICIARY_TRANSFER',
                status: 'PENDING',
                amount: requested,
                description: 'Beneficiary transfer queued',
                sourceAccountType: 'SALARY_ACCOUNT',
                sourceAccountId: account.id,
                destinationAccountType: 'BENEFICIARY',
                destinationAccountId: rule.beneficiary.id,
                providerReference: transferReference,
                relatedBeneficiaryTransferId: beneficiaryTransfer.id,
                relatedSplitExecutionId: execution.id,
                relatedSplitAllocationId: allocation.id,
                sourceBalanceBefore,
                sourceBalanceAfter: remaining,
                destinationBalanceBefore: BigInt(0),
                destinationBalanceAfter: requested,
              });
            }
          }

          await tx.salaryAccount.update({
            where: { id: account.id },
            data: {
              availableBalance: balanceAfterCredit - allocated - pendingAmount,
            },
          });

          if (allocated > BigInt(0)) {
            await tx.salaryLedgerEntry.create({
              data: {
                salaryAccountId: account.id,
                type: 'SPLIT_DEBIT',
                amount: allocated,
                balanceBefore: balanceAfterCredit,
                balanceAfter: balanceAfterCredit - allocated,
                reference: `salary-split-${execution.id}`,
                description: 'Automatic salary split allocations',
              },
            });
          }
          if (pendingAmount > BigInt(0)) {
            await tx.salaryLedgerEntry.create({
              data: {
                salaryAccountId: account.id,
                type: 'SPLIT_RESERVATION',
                amount: pendingAmount,
                balanceBefore: balanceAfterCredit - allocated,
                balanceAfter: balanceAfterCredit - allocated - pendingAmount,
                reference: `salary-reservation-${execution.id}`,
                description: 'Funds reserved for pending beneficiary transfers',
              },
            });
          }

          const finalStatus = hasPending
            ? 'PENDING'
            : hasSuccess && hasNonSuccess
              ? 'PARTIALLY_COMPLETED'
              : hasSuccess
                ? 'SUCCESSFUL'
                : 'FAILED';

          const updated = await tx.splitExecution.update({
            where: { id: execution.id },
            data: {
              status: finalStatus,
              allocatedAmount: allocated,
              pendingAmount,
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
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const duplicate = await this.prisma.salaryPayment.findUnique({
          where: { providerReference },
          include: {
            splitExecution: {
              include: {
                allocations: {
                  orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
                },
              },
            },
          },
        });

        const account = await this.prisma.salaryAccount.findUnique({
          where: { userId },
          select: { id: true },
        });

        if (
          duplicate?.splitExecution &&
          account?.id === duplicate.salaryAccountId
        ) {
          if (duplicate.amount !== amount) {
            throw new AppError(
              'The payment reference was already recorded with a different amount.',
              409,
            );
          }

          return this.mapExecution(duplicate.splitExecution);
        }
      }

      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2034'
      ) {
        throw new AppError(
          'The payment is being reconciled. Paystack may safely retry this notification.',
          503,
        );
      }

      throw error;
    }
  }
}

export default SplitExecutionRepository;
