import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  ICreateWallet,
  IUpdateWallet,
  IWalletRecord,
  IWalletRepository,
  IWalletWithTransactions,
} from '../interfaces/wallet.interface.js';

class WalletRepository implements IWalletRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: ICreateWallet): Promise<IWalletRecord> {
    return this.prisma.wallet.create({
      data: {
        userId: data.userId,
        name: data.name,
        category: data.category,
        description: data.description ?? null,
        ...(data.targetAmount !== undefined && {
          targetAmount: data.targetAmount,
        }),
      },
    });
  }

  async findAllByUserId(userId: string): Promise<IWalletRecord[]> {
    return this.prisma.wallet.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findById(
    walletId: string,
    userId: string,
  ): Promise<IWalletWithTransactions | null> {
    return this.prisma.wallet.findFirst({
      where: {
        id: walletId,
        userId,
        deletedAt: null,
      },
      include: {
        transactions: {
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });
  }

  async findByName(
    name: string,
    userId: string,
  ): Promise<IWalletRecord | null> {
    return this.prisma.wallet.findFirst({
      where: {
        userId,
        name: {
          equals: name,
          mode: 'insensitive',
        },
        deletedAt: null,
      },
    });
  }

  async update(data: IUpdateWallet): Promise<IWalletRecord> {
    return this.prisma.wallet.update({
      where: {
        id: data.walletId,
        userId: data.userId,
        deletedAt: null,
      },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.targetAmount !== undefined && {
          targetAmount: data.targetAmount,
        }),
      },
    });
  }

  async delete(walletId: string, userId: string): Promise<boolean> {
    const result = await this.prisma.wallet.updateMany({
      where: {
        id: walletId,
        userId,
        deletedAt: null,
        balance: BigInt(0),
        transactions: {
          none: {
            status: 'PENDING',
          },
        },
      },
      data: {
        deletedAt: new Date(),
      },
    });

    return result.count > 0;
  }
}

export default WalletRepository;
