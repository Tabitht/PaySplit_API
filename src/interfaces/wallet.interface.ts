import type {
  CreateWalletDto,
  UpdateWalletDto,
  WalletDto,
  WalletDetailsDto,
} from '../dtos/wallet.dto.js';

import type {
  WalletCategory,
  WalletTransactionStatus,
  WalletTransactionType,
} from '../generated/prisma/client.js';

export interface IWalletRecord {
  id: string;
  userId: string;
  name: string;
  category: WalletCategory;
  description: string | null;
  targetAmount: bigint | null;
  balance: bigint;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWalletTransactionRecord {
  id: string;
  walletId: string;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amount: bigint;
  balanceBefore: bigint | null;
  balanceAfter: bigint | null;
  reference: string | null;
  description: string | null;
  metadata: unknown;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWalletWithTransactions extends IWalletRecord {
  transactions: IWalletTransactionRecord[];
}

export interface ICreateWallet {
  userId: string;
  name: string;
  category: WalletCategory;
  description?: string | null;
  targetAmount?: bigint;
}

export interface IUpdateWallet {
  walletId: string;
  userId: string;
  name?: string;
  category?: WalletCategory;
  description?: string | null;
  targetAmount?: bigint | null;
}

export interface IWalletRepository {
  create(data: ICreateWallet): Promise<IWalletRecord>;

  findAllByUserId(userId: string): Promise<IWalletRecord[]>;

  findById(
    walletId: string,
    userId: string,
  ): Promise<IWalletWithTransactions | null>;

  findByName(name: string, userId: string): Promise<IWalletRecord | null>;

  update(data: IUpdateWallet): Promise<IWalletRecord>;

  delete(walletId: string, userId: string): Promise<boolean>;
}

export interface IWalletService {
  createWallet(userId: string, data: CreateWalletDto): Promise<WalletDto>;

  getWallets(userId: string): Promise<WalletDto[]>;

  getWalletById(userId: string, walletId: string): Promise<WalletDetailsDto>;

  updateWallet(
    userId: string,
    walletId: string,
    data: UpdateWalletDto,
  ): Promise<WalletDto>;

  deleteWallet(userId: string, walletId: string): Promise<void>;
}
