import type {
  FinancialAccountType,
  FinancialLedgerSide,
  FinancialTransactionStatus,
  FinancialTransactionType,
} from '../generated/prisma/client.js';

export interface TransactionAccountDto {
  type: FinancialAccountType;
  id: string | null;
  label: string;
}

export interface TransactionLedgerEntryDto {
  id: string;
  accountType: FinancialAccountType;
  accountId: string | null;
  side: FinancialLedgerSide;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  createdAt: Date;
}

export interface TransactionDto {
  id: string;
  reference: string;
  type: FinancialTransactionType;
  status: FinancialTransactionStatus;
  amount: string;
  feeAmount: string;
  description: string | null;
  source: TransactionAccountDto;
  destination: TransactionAccountDto;
  providerReference: string | null;
  createdAt: Date;
  completedAt: Date | null;
}

export interface TransactionDetailsDto extends TransactionDto {
  ledgerEntries: TransactionLedgerEntryDto[];
}

export interface TransactionReceiptDto {
  reference: string;
  amount: string;
  feeAmount: string;
  date: Date;
  source: TransactionAccountDto;
  destination: TransactionAccountDto;
  status: FinancialTransactionStatus;
}

export interface TransactionPageDto {
  items: TransactionDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface StatementTransactionDto {
  reference: string;
  type: FinancialTransactionType;
  status: FinancialTransactionStatus;
  description: string | null;
  source: string;
  destination: string;
  amount: string;
  feeAmount: string;
  date: Date;
}

export interface StatementDto {
  from: Date;
  to: Date;
  currency: 'NGN';
  transactionCount: number;
  successfulAmount: string;
  pendingAmount: string;
  failedAmount: string;
  totalAmount: string;
  transactions: StatementTransactionDto[];
}
