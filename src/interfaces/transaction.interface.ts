import type {
  FinancialTransactionStatus,
  FinancialTransactionType,
} from '../generated/prisma/client.js';
import type {
  StatementDto,
  TransactionDetailsDto,
  TransactionPageDto,
  TransactionReceiptDto,
} from '../dtos/transaction.dto.js';

export interface ITransactionQuery {
  userId: string;
  type?: FinancialTransactionType;
  status?: FinancialTransactionStatus;
  walletId?: string;
  beneficiaryId?: string;
  from?: Date;
  to?: Date;
  search?: string;
  page: number;
  limit: number;
}

export interface IStatementQuery {
  userId: string;
  from: Date;
  to: Date;
}

export interface IFinancialTransactionRecord {
  id: string;
  reference: string;
  type: FinancialTransactionType;
  status: FinancialTransactionStatus;
  amount: bigint;
  feeAmount: bigint;
  description: string | null;
  sourceAccountType:
    'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM';
  sourceAccountId: string | null;
  destinationAccountType:
    'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM';
  destinationAccountId: string | null;
  providerReference: string | null;
  createdAt: Date;
  completedAt: Date | null;
  ledgerEntries: Array<{
    id: string;
    accountType:
      'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM';
    accountId: string | null;
    side: 'DEBIT' | 'CREDIT';
    amount: bigint;
    balanceBefore: bigint;
    balanceAfter: bigint;
    createdAt: Date;
  }>;
}

export interface ITransactionRepository {
  findPage(
    query: ITransactionQuery,
  ): Promise<{ items: IFinancialTransactionRecord[]; total: number }>;
  findById(
    userId: string,
    transactionId: string,
  ): Promise<IFinancialTransactionRecord | null>;
  findStatement(query: IStatementQuery): Promise<IFinancialTransactionRecord[]>;
}

export interface ITransactionService {
  getTransactions(
    userId: string,
    query: Omit<ITransactionQuery, 'userId'>,
  ): Promise<TransactionPageDto>;
  getTransaction(
    userId: string,
    transactionId: string,
  ): Promise<TransactionDetailsDto>;
  getReceipt(
    userId: string,
    transactionId: string,
  ): Promise<TransactionReceiptDto>;
  getStatement(
    userId: string,
    query: Omit<IStatementQuery, 'userId'>,
  ): Promise<StatementDto>;
  createStatementCsv(statement: StatementDto): string;
  createStatementPdf(statement: StatementDto): Promise<Buffer>;
  createReceiptPdf(receipt: TransactionReceiptDto): Promise<Buffer>;
}
