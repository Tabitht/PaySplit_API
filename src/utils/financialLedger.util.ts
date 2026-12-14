import type { Prisma } from '../generated/prisma/client.js';

export interface ICreateFinancialTransactionInput {
  userId: string;
  reference: string;
  type:
    | 'SALARY_RECEIVED'
    | 'WALLET_ALLOCATION'
    | 'BENEFICIARY_TRANSFER'
    | 'WALLET_TO_SALARY'
    | 'FEE'
    | 'REFUND'
    | 'REVERSAL';
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED' | 'RETRYING';
  amount: bigint;
  feeAmount?: bigint;
  description?: string;
  sourceAccountType:
    'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM';
  sourceAccountId?: string | undefined;
  destinationAccountType:
    'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM';
  destinationAccountId?: string | undefined;
  providerReference?: string;
  relatedSalaryPaymentId?: string;
  relatedWalletTransactionId?: string;
  relatedBeneficiaryTransferId?: string;
  relatedSplitExecutionId?: string;
  relatedSplitAllocationId?: string;
  completedAt?: Date;
  sourceBalanceBefore: bigint;
  sourceBalanceAfter: bigint;
  destinationBalanceBefore: bigint;
  destinationBalanceAfter: bigint;
}

export const createFinancialTransactionWithLedger = async (
  transaction: Prisma.TransactionClient,
  input: ICreateFinancialTransactionInput,
) => {
  const financialTransaction = await transaction.financialTransaction.create({
    data: {
      userId: input.userId,
      reference: input.reference,
      type: input.type,
      status: input.status,
      amount: input.amount,
      feeAmount: input.feeAmount ?? BigInt(0),
      description: input.description ?? null,
      sourceAccountType: input.sourceAccountType,
      sourceAccountId: input.sourceAccountId ?? null,
      destinationAccountType: input.destinationAccountType,
      destinationAccountId: input.destinationAccountId ?? null,
      providerReference: input.providerReference ?? null,
      relatedSalaryPaymentId: input.relatedSalaryPaymentId ?? null,
      relatedWalletTransactionId: input.relatedWalletTransactionId ?? null,
      relatedBeneficiaryTransferId: input.relatedBeneficiaryTransferId ?? null,
      relatedSplitExecutionId: input.relatedSplitExecutionId ?? null,
      relatedSplitAllocationId: input.relatedSplitAllocationId ?? null,
      completedAt: input.completedAt ?? null,
    },
  });

  await transaction.financialLedgerEntry.createMany({
    data: [
      {
        transactionId: financialTransaction.id,
        accountType: input.sourceAccountType,
        accountId: input.sourceAccountId ?? null,
        side: 'DEBIT',
        amount: input.amount,
        balanceBefore: input.sourceBalanceBefore,
        balanceAfter: input.sourceBalanceAfter,
      },
      {
        transactionId: financialTransaction.id,
        accountType: input.destinationAccountType,
        accountId: input.destinationAccountId ?? null,
        side: 'CREDIT',
        amount: input.amount,
        balanceBefore: input.destinationBalanceBefore,
        balanceAfter: input.destinationBalanceAfter,
      },
    ],
  });

  return financialTransaction;
};
