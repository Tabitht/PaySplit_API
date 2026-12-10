import type {
  WalletCategory,
  WalletTransactionStatus,
  WalletTransactionType,
} from '../generated/prisma/client.js';

export interface CreateWalletDto {
  name: string;
  category: WalletCategory;
  description?: string | null;
  targetAmount?: string;
}

export interface UpdateWalletDto {
  name?: string;
  category?: WalletCategory;
  description?: string | null;
  targetAmount?: string | null;
}

export interface WalletDto {
  id: string;
  name: string;
  category: WalletCategory;
  description: string | null;
  targetAmount: string | null;
  balance: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WalletTransactionDto {
  id: string;
  type: WalletTransactionType;
  status: WalletTransactionStatus;
  amount: string;
  balanceBefore: string | null;
  balanceAfter: string | null;
  reference: string | null;
  description: string | null;
  createdAt: Date;
}

export interface WalletDetailsDto extends WalletDto {
  totalAllocated: string;
  totalMovedBack: string;
  pendingAmount: string;
  targetProgress: number | null;
  transactions: WalletTransactionDto[];
}
