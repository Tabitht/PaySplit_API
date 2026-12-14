import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

import type {
  IFinancialTransactionRecord,
  IStatementQuery,
  ITransactionQuery,
  ITransactionRepository,
} from '../interfaces/transaction.interface.js';

class TransactionRepository implements ITransactionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findPage(
    query: ITransactionQuery,
  ): Promise<{ items: IFinancialTransactionRecord[]; total: number }> {
    const filters: Prisma.FinancialTransactionWhereInput[] = [];

    if (query.walletId || query.beneficiaryId) {
      const accountFilters: Prisma.FinancialTransactionWhereInput[] = [];

      if (query.walletId) {
        accountFilters.push(
          {
            sourceAccountType: 'WALLET',
            sourceAccountId: query.walletId,
          },
          {
            destinationAccountType: 'WALLET',
            destinationAccountId: query.walletId,
          },
        );
      }

      if (query.beneficiaryId) {
        accountFilters.push(
          {
            sourceAccountType: 'BENEFICIARY',
            sourceAccountId: query.beneficiaryId,
          },
          {
            destinationAccountType: 'BENEFICIARY',
            destinationAccountId: query.beneficiaryId,
          },
        );
      }

      filters.push({ OR: accountFilters });
    }

    if (query.search) {
      filters.push({
        OR: [
          {
            reference: {
              contains: query.search,
              mode: 'insensitive',
            },
          },
          {
            providerReference: {
              contains: query.search,
              mode: 'insensitive',
            },
          },
          {
            description: {
              contains: query.search,
              mode: 'insensitive',
            },
          },
        ],
      });
    }

    const where: Prisma.FinancialTransactionWhereInput = {
      userId: query.userId,
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {}),
      ...(filters.length > 0 ? { AND: filters } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.financialTransaction.findMany({
        where,
        include: { ledgerEntries: true },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.financialTransaction.count({ where }),
    ]);

    return { items, total };
  }

  async findById(
    userId: string,
    transactionId: string,
  ): Promise<IFinancialTransactionRecord | null> {
    return this.prisma.financialTransaction.findFirst({
      where: { id: transactionId, userId },
      include: { ledgerEntries: true },
    });
  }

  async findStatement(
    query: IStatementQuery,
  ): Promise<IFinancialTransactionRecord[]> {
    return this.prisma.financialTransaction.findMany({
      where: {
        userId: query.userId,
        createdAt: {
          gte: query.from,
          lte: query.to,
        },
      },
      include: { ledgerEntries: true },
      orderBy: { createdAt: 'asc' },
    });
  }
}

export default TransactionRepository;
