import type {
  IWalletRepository,
  IWalletService,
  IWalletRecord,
  IWalletWithTransactions,
} from '../interfaces/wallet.interface.js';

import type {
  CreateWalletDto,
  UpdateWalletDto,
  WalletDto,
  WalletDetailsDto,
  WalletTransactionDto,
} from '../dtos/wallet.dto.js';

import { AppError } from '../utils/appError.util.js';

class WalletService implements IWalletService {
  constructor(private readonly walletRepository: IWalletRepository) {}

  private isPrismaErrorCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }

  private toWalletDto(wallet: IWalletRecord): WalletDto {
    return {
      id: wallet.id,
      name: wallet.name,
      category: wallet.category,
      description: wallet.description,
      targetAmount: wallet.targetAmount?.toString() ?? null,
      balance: wallet.balance.toString(),
      createdAt: wallet.createdAt,
      updatedAt: wallet.updatedAt,
    };
  }

  private toTransactionDto(
    transaction: IWalletWithTransactions['transactions'][number],
  ): WalletTransactionDto {
    return {
      id: transaction.id,
      type: transaction.type,
      status: transaction.status,
      amount: transaction.amount.toString(),
      balanceBefore: transaction.balanceBefore?.toString() ?? null,
      balanceAfter: transaction.balanceAfter?.toString() ?? null,
      reference: transaction.reference,
      description: transaction.description,
      createdAt: transaction.createdAt,
    };
  }

  private toWalletDetailsDto(
    wallet: IWalletWithTransactions,
  ): WalletDetailsDto {
    const completedTransactions = wallet.transactions.filter(
      (transaction) => transaction.status === 'COMPLETED',
    );

    const pendingTransactions = wallet.transactions.filter(
      (transaction) => transaction.status === 'PENDING',
    );

    const totalAllocated = completedTransactions
      .filter((transaction) => transaction.type === 'SALARY_ALLOCATION')
      .reduce((total, transaction) => total + transaction.amount, BigInt(0));

    const totalMovedBack = completedTransactions
      .filter((transaction) => transaction.type === 'WALLET_TO_SALARY')
      .reduce((total, transaction) => total + transaction.amount, BigInt(0));

    const pendingAmount = pendingTransactions.reduce(
      (total, transaction) => total + transaction.amount,
      BigInt(0),
    );

    let targetProgress: number | null = null;

    if (wallet.targetAmount !== null && wallet.targetAmount > BigInt(0)) {
      const progressBasisPoints =
        (wallet.balance * BigInt(10000)) / wallet.targetAmount;

      targetProgress = Math.min(100, Number(progressBasisPoints) / 100);
    }

    return {
      ...this.toWalletDto(wallet),
      totalAllocated: totalAllocated.toString(),
      totalMovedBack: totalMovedBack.toString(),
      pendingAmount: pendingAmount.toString(),
      targetProgress,
      transactions: wallet.transactions.map((transaction) =>
        this.toTransactionDto(transaction),
      ),
    };
  }

  async createWallet(
    userId: string,
    data: CreateWalletDto,
  ): Promise<WalletDto> {
    const existingWallet = await this.walletRepository.findByName(
      data.name,
      userId,
    );

    if (existingWallet) {
      throw new AppError('A wallet with this name already exists.', 409);
    }

    try {
      const wallet = await this.walletRepository.create({
        userId,
        name: data.name,
        category: data.category,
        description: data.description ?? null,
        ...(data.targetAmount !== undefined && {
          targetAmount: BigInt(data.targetAmount),
        }),
      });

      return this.toWalletDto(wallet);
    } catch (error) {
      if (this.isPrismaErrorCode(error, 'P2002')) {
        throw new AppError('A wallet with this name already exists.', 409);
      }

      throw error;
    }
  }

  async getWallets(userId: string): Promise<WalletDto[]> {
    const wallets = await this.walletRepository.findAllByUserId(userId);

    return wallets.map((wallet) => this.toWalletDto(wallet));
  }

  async getWalletById(
    userId: string,
    walletId: string,
  ): Promise<WalletDetailsDto> {
    const wallet = await this.walletRepository.findById(walletId, userId);

    if (!wallet) {
      throw new AppError('Wallet was not found.', 404);
    }

    return this.toWalletDetailsDto(wallet);
  }

  async updateWallet(
    userId: string,
    walletId: string,
    data: UpdateWalletDto,
  ): Promise<WalletDto> {
    const existingWallet = await this.walletRepository.findById(
      walletId,
      userId,
    );

    if (!existingWallet) {
      throw new AppError('Wallet was not found.', 404);
    }

    if (
      data.name !== undefined &&
      data.name.toLowerCase() !== existingWallet.name.toLowerCase()
    ) {
      const walletWithName = await this.walletRepository.findByName(
        data.name,
        userId,
      );

      if (walletWithName) {
        throw new AppError('A wallet with this name already exists.', 409);
      }
    }

    try {
      const wallet = await this.walletRepository.update({
        walletId,
        userId,
        ...(data.name !== undefined && { name: data.name }),
        ...(data.category !== undefined && { category: data.category }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.targetAmount !== undefined && {
          targetAmount:
            data.targetAmount === null ? null : BigInt(data.targetAmount),
        }),
      });

      return this.toWalletDto(wallet);
    } catch (error) {
      if (this.isPrismaErrorCode(error, 'P2002')) {
        throw new AppError('A wallet with this name already exists.', 409);
      }

      if (this.isPrismaErrorCode(error, 'P2025')) {
        throw new AppError('Wallet was not found.', 404);
      }

      throw error;
    }
  }

  async deleteWallet(userId: string, walletId: string): Promise<void> {
    const wallet = await this.walletRepository.findById(walletId, userId);

    if (!wallet) {
      throw new AppError('Wallet was not found.', 404);
    }

    if (wallet.balance !== BigInt(0)) {
      throw new AppError(
        'This wallet cannot be deleted because it has a non-zero balance.',
        409,
      );
    }

    const hasPendingTransactions = wallet.transactions.some(
      (transaction) => transaction.status === 'PENDING',
    );

    if (hasPendingTransactions) {
      throw new AppError(
        'This wallet cannot be deleted while it has pending transactions.',
        409,
      );
    }

    const deleted = await this.walletRepository.delete(walletId, userId);

    if (!deleted) {
      throw new AppError(
        'The wallet could not be deleted. Its balance or transaction status may have changed. Please try again.',
        409,
      );
    }
  }
}

export default WalletService;
