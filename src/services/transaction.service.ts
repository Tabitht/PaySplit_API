import PDFDocument from 'pdfkit';

import type {
  StatementDto,
  TransactionAccountDto,
  TransactionDetailsDto,
  TransactionDto,
  TransactionPageDto,
  TransactionReceiptDto,
} from '../dtos/transaction.dto.js';
import type {
  IFinancialTransactionRecord,
  IStatementQuery,
  ITransactionQuery,
  ITransactionRepository,
  ITransactionService,
} from '../interfaces/transaction.interface.js';
import { AppError } from '../utils/appError.util.js';

const getAccountLabel = (
  type: 'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM',
  accountId: string | null,
): string => {
  switch (type) {
    case 'PROVIDER':
      return 'Payment provider';
    case 'SALARY_ACCOUNT':
      return accountId ? `Salary account ${accountId}` : 'Salary account';
    case 'WALLET':
      return accountId ? `Wallet ${accountId}` : 'Wallet';
    case 'BENEFICIARY':
      return accountId ? `Beneficiary ${accountId}` : 'Beneficiary';
    case 'PLATFORM':
      return 'PaySplit';
  }
};

class TransactionService implements ITransactionService {
  constructor(private readonly repository: ITransactionRepository) {}

  private toAccount(
    type: 'PROVIDER' | 'SALARY_ACCOUNT' | 'WALLET' | 'BENEFICIARY' | 'PLATFORM',
    accountId: string | null,
  ): TransactionAccountDto {
    return {
      type,
      id: accountId,
      label: getAccountLabel(type, accountId),
    };
  }

  private toDto(record: IFinancialTransactionRecord): TransactionDto {
    return {
      id: record.id,
      reference: record.reference,
      type: record.type,
      status: record.status,
      amount: record.amount.toString(),
      feeAmount: record.feeAmount.toString(),
      description: record.description,
      source: this.toAccount(record.sourceAccountType, record.sourceAccountId),
      destination: this.toAccount(
        record.destinationAccountType,
        record.destinationAccountId,
      ),
      providerReference: record.providerReference,
      createdAt: record.createdAt,
      completedAt: record.completedAt,
    };
  }

  async getTransactions(
    userId: string,
    query: Omit<ITransactionQuery, 'userId'>,
  ): Promise<TransactionPageDto> {
    const result = await this.repository.findPage({ userId, ...query });

    return {
      items: result.items.map((item) => this.toDto(item)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / query.limit),
      },
    };
  }

  async getTransaction(
    userId: string,
    transactionId: string,
  ): Promise<TransactionDetailsDto> {
    const transaction = await this.repository.findById(userId, transactionId);

    if (!transaction) {
      throw new AppError('Transaction not found.', 404);
    }

    return {
      ...this.toDto(transaction),
      ledgerEntries: transaction.ledgerEntries.map((entry) => ({
        id: entry.id,
        accountType: entry.accountType,
        accountId: entry.accountId,
        side: entry.side,
        amount: entry.amount.toString(),
        balanceBefore: entry.balanceBefore.toString(),
        balanceAfter: entry.balanceAfter.toString(),
        createdAt: entry.createdAt,
      })),
    };
  }

  async getReceipt(
    userId: string,
    transactionId: string,
  ): Promise<TransactionReceiptDto> {
    const transaction = await this.repository.findById(userId, transactionId);

    if (!transaction) {
      throw new AppError('Transaction not found.', 404);
    }

    if (transaction.status !== 'SUCCESSFUL') {
      throw new AppError(
        'A receipt is only available for successful transactions.',
        409,
      );
    }

    return {
      reference: transaction.reference,
      amount: transaction.amount.toString(),
      feeAmount: transaction.feeAmount.toString(),
      date: transaction.completedAt ?? transaction.createdAt,
      source: this.toAccount(
        transaction.sourceAccountType,
        transaction.sourceAccountId,
      ),
      destination: this.toAccount(
        transaction.destinationAccountType,
        transaction.destinationAccountId,
      ),
      status: transaction.status,
    };
  }

  async getStatement(
    userId: string,
    query: Omit<IStatementQuery, 'userId'>,
  ): Promise<StatementDto> {
    const transactions = await this.repository.findStatement({
      userId,
      ...query,
    });

    let successfulAmount = BigInt(0);
    let pendingAmount = BigInt(0);
    let failedAmount = BigInt(0);

    for (const transaction of transactions) {
      if (transaction.status === 'SUCCESSFUL') {
        successfulAmount += transaction.amount;
      } else if (
        transaction.status === 'PENDING' ||
        transaction.status === 'RETRYING'
      ) {
        pendingAmount += transaction.amount;
      } else if (transaction.status === 'FAILED') {
        failedAmount += transaction.amount;
      }
    }

    return {
      from: query.from,
      to: query.to,
      currency: 'NGN',
      transactionCount: transactions.length,
      successfulAmount: successfulAmount.toString(),
      pendingAmount: pendingAmount.toString(),
      failedAmount: failedAmount.toString(),
      totalAmount: successfulAmount.toString(),
      transactions: transactions.map((transaction) => ({
        reference: transaction.reference,
        type: transaction.type,
        status: transaction.status,
        description: transaction.description,
        source: getAccountLabel(
          transaction.sourceAccountType,
          transaction.sourceAccountId,
        ),
        destination: getAccountLabel(
          transaction.destinationAccountType,
          transaction.destinationAccountId,
        ),
        amount: transaction.amount.toString(),
        feeAmount: transaction.feeAmount.toString(),
        date: transaction.createdAt,
      })),
    };
  }

  createStatementCsv(statement: StatementDto): string {
    const escapeCsv = (value: string): string =>
      `"${value.replace(/"/g, '""')}"`;

    const rows = [
      [
        'Reference',
        'Type',
        'Status',
        'Description',
        'Source',
        'Destination',
        'Amount (kobo)',
        'Fee (kobo)',
        'Date',
      ],
      ...statement.transactions.map((transaction) => [
        transaction.reference,
        transaction.type,
        transaction.status,
        transaction.description ?? '',
        transaction.source,
        transaction.destination,
        transaction.amount,
        transaction.feeAmount,
        transaction.date.toISOString(),
      ]),
    ];

    return rows.map((row) => row.map(escapeCsv).join(',')).join('\n');
  }

  async createStatementPdf(statement: StatementDto): Promise<Buffer> {
    const document = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];

    const completed = new Promise<Buffer>((resolve, reject) => {
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
    });

    document.fontSize(18).text('PaySplit Account Statement');
    document
      .fontSize(10)
      .text(
        `Period: ${statement.from.toISOString()} to ${statement.to.toISOString()}`,
      );
    document.text(`Currency: ${statement.currency}`);
    document.text(`Successful amount: ${statement.successfulAmount} kobo`);
    document.text(`Pending amount: ${statement.pendingAmount} kobo`);
    document.text(`Failed amount: ${statement.failedAmount} kobo`);
    document.moveDown();

    for (const transaction of statement.transactions) {
      document
        .fontSize(10)
        .text(
          `${transaction.date.toISOString()} | ${transaction.reference} | ${transaction.type} | ${transaction.status} | ${transaction.amount} kobo`,
        );
    }

    document.end();
    return completed;
  }

  async createReceiptPdf(receipt: TransactionReceiptDto): Promise<Buffer> {
    const document = new PDFDocument({ margin: 50, size: 'A4' });
    const chunks: Buffer[] = [];

    const completed = new Promise<Buffer>((resolve, reject) => {
      document.on('data', (chunk: Buffer) => chunks.push(chunk));
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
    });

    document.fontSize(18).text('PaySplit Transaction Receipt');
    document.fontSize(10).text(`Reference: ${receipt.reference}`);
    document.text(`Status: ${receipt.status}`);
    document.text(`Date: ${receipt.date.toISOString()}`);
    document.text(`Amount: ${receipt.amount} kobo`);
    document.text(`Fee: ${receipt.feeAmount} kobo`);
    document.text(`Source: ${receipt.source.label}`);
    document.text(`Destination: ${receipt.destination.label}`);
    document.end();

    return completed;
  }
}

export default TransactionService;
