import type { PrismaClient } from '../generated/prisma/client.js';
import {
  BeneficiaryTransferStatus,
  SplitAllocationStatus,
  SplitExecutionStatus,
} from '../generated/prisma/client.js';

import type {
  IBeneficiaryTransferRecord,
  IBeneficiaryTransferRepository,
} from '../interfaces/beneficiaryTransfer.interface.js';
import { createFinancialTransactionWithLedger } from '../utils/financialLedger.util.js';

class BeneficiaryTransferRepository implements IBeneficiaryTransferRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createTransfer(input: {
    allocationId: string;
    beneficiaryId: string;
    reference: string;
    amount: bigint;
  }): Promise<void> {
    await this.prisma.beneficiaryTransfer.create({
      data: {
        ...input,
        status: BeneficiaryTransferStatus.QUEUED,
      },
    });
  }

  async claimNextTransfer(
    now: Date,
  ): Promise<IBeneficiaryTransferRecord | null> {
    const staleBefore = new Date(now.getTime() - 5 * 60 * 1000);

    await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        status: BeneficiaryTransferStatus.PROCESSING,
        updatedAt: { lt: staleBefore },
      },
      data: {
        status: BeneficiaryTransferStatus.UNKNOWN,
        nextAttemptAt: now,
      },
    });

    const candidate = await this.prisma.beneficiaryTransfer.findFirst({
      where: {
        OR: [
          { status: BeneficiaryTransferStatus.QUEUED },
          {
            status: {
              in: [
                BeneficiaryTransferStatus.UNKNOWN,
                BeneficiaryTransferStatus.PENDING,
              ],
            },
            nextAttemptAt: { lte: now },
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, status: true },
    });

    if (!candidate) {
      return null;
    }

    const claim = await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        id: candidate.id,
        OR: [
          { status: BeneficiaryTransferStatus.QUEUED },
          {
            status: {
              in: [
                BeneficiaryTransferStatus.UNKNOWN,
                BeneficiaryTransferStatus.PENDING,
              ],
            },
            nextAttemptAt: { lte: now },
          },
        ],
      },
      data: {
        status: BeneficiaryTransferStatus.PROCESSING,
        attempts: { increment: 1 },
        nextAttemptAt: null,
      },
    });

    if (claim.count !== 1) {
      return null;
    }

    const claimed = await this.prisma.beneficiaryTransfer.findUnique({
      where: { id: candidate.id },
      select: {
        id: true,
        allocationId: true,
        beneficiaryId: true,
        reference: true,
        status: true,
        amount: true,
        recipientCode: true,
        transferCode: true,
        attempts: true,
        submittedAt: true,
        allocation: {
          select: {
            execution: {
              select: { userId: true },
            },
          },
        },
        beneficiary: {
          select: {
            name: true,
            accountName: true,
            accountNumberEncrypted: true,
            bankCode: true,
            narration: true,
          },
        },
      },
    });
    if (!claimed) {
      return null;
    }

    const { allocation, ...record } = claimed;

    return {
      ...record,
      userId: allocation.execution.userId,
      status: candidate.status,
    };
  }

  async claimTransferForOtp(
    reference: string,
    userId: string,
  ): Promise<IBeneficiaryTransferRecord | null> {
    const candidate = await this.prisma.beneficiaryTransfer.findFirst({
      where: {
        reference,
        status: BeneficiaryTransferStatus.PENDING,
        transferCode: { not: null },
        allocation: { execution: { userId } },
      },
      select: {
        id: true,
        allocationId: true,
        beneficiaryId: true,
        reference: true,
        status: true,
        amount: true,
        recipientCode: true,
        transferCode: true,
        attempts: true,
        submittedAt: true,
        allocation: {
          select: {
            execution: {
              select: { userId: true },
            },
          },
        },
        beneficiary: {
          select: {
            name: true,
            accountName: true,
            accountNumberEncrypted: true,
            bankCode: true,
            narration: true,
          },
        },
      },
    });
    if (!candidate) {
      return null;
    }

    const claimed = await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        id: candidate.id,
        status: BeneficiaryTransferStatus.PENDING,
      },
      data: {
        status: BeneficiaryTransferStatus.PROCESSING,
        attempts: { increment: 1 },
        nextAttemptAt: null,
      },
    });

    if (claimed.count !== 1) {
      return null;
    }

    const { allocation, ...record } = candidate;

    return {
      ...record,
      userId: allocation.execution.userId,
      status: BeneficiaryTransferStatus.PENDING,
    };
  }

  async findTransferByReference(
    reference: string,
  ): Promise<IBeneficiaryTransferRecord | null> {
    const transfer = await this.prisma.beneficiaryTransfer.findUnique({
      where: { reference },
      select: {
        id: true,
        allocationId: true,
        beneficiaryId: true,
        reference: true,
        status: true,
        amount: true,
        recipientCode: true,
        transferCode: true,
        attempts: true,
        submittedAt: true,
        allocation: {
          select: {
            execution: {
              select: { userId: true },
            },
          },
        },
        beneficiary: {
          select: {
            name: true,
            accountName: true,
            accountNumberEncrypted: true,
            bankCode: true,
            narration: true,
          },
        },
      },
    });

    if (!transfer) {
      return null;
    }

    const { allocation, ...record } = transfer;

    return {
      ...record,
      userId: allocation.execution.userId,
    };
  }

  async restoreOtpPending(transferId: string): Promise<void> {
    await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        id: transferId,
        status: BeneficiaryTransferStatus.PROCESSING,
      },
      data: {
        status: BeneficiaryTransferStatus.PENDING,
        nextAttemptAt: null,
      },
    });
  }

  async setRecipientCode(
    transferId: string,
    recipientCode: string,
  ): Promise<void> {
    await this.prisma.beneficiaryTransfer.update({
      where: { id: transferId },
      data: { recipientCode },
    });
  }

  async markTransferSubmitted(transferId: string): Promise<void> {
    await this.prisma.beneficiaryTransfer.update({
      where: { id: transferId },
      data: { submittedAt: new Date() },
    });
  }

  async setTransferPending(input: {
    transferId: string;
    transferCode: string | null;
    message: string | null;
    nextAttemptAt: Date | null;
  }): Promise<void> {
    await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        id: input.transferId,
        status: {
          notIn: [
            BeneficiaryTransferStatus.SUCCESSFUL,
            BeneficiaryTransferStatus.FAILED,
          ],
        },
      },
      data: {
        status: BeneficiaryTransferStatus.PENDING,
        transferCode: input.transferCode,
        failureCode: null,
        failureMessage: input.message,
        nextAttemptAt: input.nextAttemptAt,
      },
    });

    await this.prisma.splitExecutionAllocation.updateMany({
      where: {
        beneficiaryTransfer: { id: input.transferId },
        status: SplitAllocationStatus.PENDING,
      },
      data: {
        reason: input.message,
      },
    });
  }

  async setTransferUnknown(
    transferId: string,
    nextAttemptAt: Date,
  ): Promise<void> {
    await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        id: transferId,
        status: {
          notIn: [
            BeneficiaryTransferStatus.SUCCESSFUL,
            BeneficiaryTransferStatus.FAILED,
          ],
        },
      },
      data: {
        status: BeneficiaryTransferStatus.UNKNOWN,
        failureCode: 'PROVIDER_OUTCOME_UNKNOWN',
        failureMessage:
          'Paystack has not confirmed the transfer outcome. Funds remain reserved while the transfer is reconciled.',
        nextAttemptAt,
      },
    });
    await this.prisma.splitExecutionAllocation.updateMany({
      where: {
        beneficiaryTransfer: { id: transferId },
        status: SplitAllocationStatus.PENDING,
      },
      data: {
        reason:
          'Paystack has not confirmed the transfer outcome. Funds remain reserved during reconciliation.',
      },
    });
  }

  async retryTransferCheck(
    transferId: string,
    nextAttemptAt: Date,
  ): Promise<void> {
    await this.prisma.beneficiaryTransfer.updateMany({
      where: {
        id: transferId,
        status: BeneficiaryTransferStatus.PROCESSING,
      },
      data: {
        status: BeneficiaryTransferStatus.UNKNOWN,
        failureCode: 'PROVIDER_OUTCOME_UNKNOWN',
        failureMessage:
          'Paystack has not confirmed the transfer outcome. Funds remain reserved while the transfer is reconciled.',
        nextAttemptAt,
      },
    });
    await this.prisma.splitExecutionAllocation.updateMany({
      where: {
        beneficiaryTransfer: { id: transferId },
        status: SplitAllocationStatus.PENDING,
      },
      data: {
        reason:
          'Paystack has not confirmed the transfer outcome. Funds remain reserved during reconciliation.',
      },
    });
  }

  async completeTransfer(input: {
    transferId?: string;
    reference?: string;
    successful: boolean;
    transferCode?: string | null;
    reason?: string | null;
  }): Promise<void> {
    if (!input.transferId && !input.reference) {
      throw new Error(
        'A transfer id or provider reference is required to complete a transfer.',
      );
    }

    await this.prisma.$transaction(
      async (tx) => {
        const transfer = await tx.beneficiaryTransfer.findFirst({
          where: {
            ...(input.transferId ? { id: input.transferId } : {}),
            ...(input.reference ? { reference: input.reference } : {}),
            status: {
              notIn: [
                BeneficiaryTransferStatus.SUCCESSFUL,
                BeneficiaryTransferStatus.FAILED,
              ],
            },
          },
          include: {
            allocation: {
              include: {
                execution: { include: { salaryAccount: true } },
              },
            },
          },
        });

        if (!transfer) {
          return;
        }

        const terminalStatus = input.successful
          ? BeneficiaryTransferStatus.SUCCESSFUL
          : BeneficiaryTransferStatus.FAILED;
        const claimed = await tx.beneficiaryTransfer.updateMany({
          where: {
            id: transfer.id,
            status: {
              notIn: [
                BeneficiaryTransferStatus.SUCCESSFUL,
                BeneficiaryTransferStatus.FAILED,
              ],
            },
          },
          data: {
            status: terminalStatus,
            transferCode: input.transferCode ?? transfer.transferCode,
            failureCode: input.successful ? null : 'TRANSFER_FAILED',
            failureMessage: input.successful ? null : (input.reason ?? null),
            completedAt: new Date(),
            nextAttemptAt: null,
          },
        });

        if (claimed.count !== 1) {
          return;
        }

        const execution = transfer.allocation.execution;
        const salaryAccount = execution.salaryAccount;

        await tx.splitExecutionAllocation.update({
          where: { id: transfer.allocation.id },
          data: {
            status: input.successful
              ? SplitAllocationStatus.SUCCESSFUL
              : SplitAllocationStatus.FAILED,
            actualAmount: input.successful ? transfer.amount : BigInt(0),
            reason: input.successful
              ? null
              : (input.reason ?? 'Transfer failed.'),
            transactionReference: transfer.reference,
          },
        });

        let remainingAmount = execution.remainingAmount;
        const financialTransaction = await tx.financialTransaction.findFirst({
          where: { relatedBeneficiaryTransferId: transfer.id },
        });

        if (financialTransaction) {
          await tx.financialTransaction.update({
            where: { id: financialTransaction.id },
            data: {
              status: input.successful ? 'SUCCESSFUL' : 'FAILED',
              completedAt: new Date(),
            },
          });
        } else {
          await createFinancialTransactionWithLedger(tx, {
            userId: execution.userId,
            reference: transfer.reference,
            type: 'BENEFICIARY_TRANSFER',
            status: input.successful ? 'SUCCESSFUL' : 'FAILED',
            amount: transfer.amount,
            description: input.successful
              ? 'Beneficiary transfer completed'
              : 'Beneficiary transfer failed',
            sourceAccountType: 'SALARY_ACCOUNT',
            sourceAccountId: salaryAccount?.id,
            destinationAccountType: 'BENEFICIARY',
            destinationAccountId: transfer.beneficiaryId,
            providerReference: transfer.reference,
            relatedBeneficiaryTransferId: transfer.id,
            relatedSplitExecutionId: execution.id,
            relatedSplitAllocationId: transfer.allocation.id,
            completedAt: new Date(),
            sourceBalanceBefore: salaryAccount?.availableBalance ?? BigInt(0),
            sourceBalanceAfter: salaryAccount?.availableBalance ?? BigInt(0),
            destinationBalanceBefore: BigInt(0),
            destinationBalanceAfter: transfer.amount,
          });
        }

        if (!input.successful) {
          if (!salaryAccount) {
            throw new Error(
              'Salary account is missing for a failed beneficiary transfer.',
            );
          }

          const accountAfterRefund = await tx.salaryAccount.update({
            where: { id: salaryAccount.id },
            data: { availableBalance: { increment: transfer.amount } },
          });
          const balanceAfterRefund = accountAfterRefund.availableBalance;
          await tx.salaryLedgerEntry.create({
            data: {
              salaryAccountId: salaryAccount.id,
              type: 'SPLIT_REFUND',
              amount: transfer.amount,
              balanceBefore: balanceAfterRefund - transfer.amount,
              balanceAfter: balanceAfterRefund,
              reference: `transfer-refund-${transfer.id}`,
              description:
                'Failed beneficiary transfer returned to salary funds',
            },
          });

          await createFinancialTransactionWithLedger(tx, {
            userId: execution.userId,
            reference: `refund:${transfer.reference}`,
            type: 'REFUND',
            status: 'SUCCESSFUL',
            amount: transfer.amount,
            description: 'Failed beneficiary transfer returned to salary funds',
            sourceAccountType: 'BENEFICIARY',
            sourceAccountId: transfer.beneficiaryId,
            destinationAccountType: 'SALARY_ACCOUNT',
            destinationAccountId: salaryAccount.id,
            providerReference: transfer.reference,
            relatedBeneficiaryTransferId: transfer.id,
            relatedSplitExecutionId: execution.id,
            relatedSplitAllocationId: transfer.allocation.id,
            completedAt: new Date(),
            sourceBalanceBefore: transfer.amount,
            sourceBalanceAfter: BigInt(0),
            destinationBalanceBefore: salaryAccount.availableBalance,
            destinationBalanceAfter: balanceAfterRefund,
          });
          remainingAmount += transfer.amount;
        } else if (salaryAccount) {
          await tx.salaryLedgerEntry.create({
            data: {
              salaryAccountId: salaryAccount.id,
              type: 'SPLIT_SETTLEMENT',
              amount: transfer.amount,
              balanceBefore: salaryAccount.availableBalance,
              balanceAfter: salaryAccount.availableBalance,
              reference: `transfer-settlement-${transfer.id}`,
              description: 'Beneficiary transfer confirmed by Paystack',
            },
          });
        }

        const allocations = await tx.splitExecutionAllocation.findMany({
          where: { executionId: execution.id },
          select: { status: true },
        });
        const successfulCount = allocations.filter(
          (allocation) =>
            allocation.status === SplitAllocationStatus.SUCCESSFUL,
        ).length;
        const pendingCount = allocations.filter(
          (allocation) => allocation.status === SplitAllocationStatus.PENDING,
        ).length;
        const hasSkippedOrFailed = allocations.some(
          (allocation) =>
            allocation.status === SplitAllocationStatus.FAILED ||
            allocation.status ===
              SplitAllocationStatus.SKIPPED_INSUFFICIENT_FUNDS ||
            allocation.status === SplitAllocationStatus.SKIPPED_ELIGIBILITY,
        );

        const executionStatus =
          pendingCount > 0
            ? SplitExecutionStatus.PENDING
            : successfulCount === 0
              ? SplitExecutionStatus.FAILED
              : hasSkippedOrFailed
                ? SplitExecutionStatus.PARTIALLY_COMPLETED
                : SplitExecutionStatus.SUCCESSFUL;

        await tx.splitExecution.update({
          where: { id: execution.id },
          data: {
            status: executionStatus,
            pendingAmount: { decrement: transfer.amount },
            ...(input.successful
              ? {
                  allocatedAmount: { increment: transfer.amount },
                  beneficiaryAmount: { increment: transfer.amount },
                }
              : { remainingAmount }),
          },
        });
      },
      { isolationLevel: 'Serializable' },
    );
  }
}

export default BeneficiaryTransferRepository;
