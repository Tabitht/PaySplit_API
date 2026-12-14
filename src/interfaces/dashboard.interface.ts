import type { DashboardDto } from '../dtos/dashboard.dto.js';

export interface IDashboardAccountRecord {
  id: string;
  provider: 'PAYSTACK' | 'MONNIFY';
  status: 'PENDING' | 'ACTIVE' | 'FAILED' | 'SUSPENDED';
  accountName: string | null;
  accountNumberLast4: string | null;
  bankName: string | null;
  currency: string;
  availableBalance: bigint;
}

export interface IDashboardSettingsRecord {
  expectedSalaryDay: number | null;
  timezone: string;
}

export interface IDashboardWalletRecord {
  id: string;
  name: string;
  category: string;
  balance: bigint;
}

export interface IDashboardSplitRecord {
  id: string;
  type: 'AUTOMATIC' | 'MANUAL';
  status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED';
  salaryAmount: bigint;
  allocatedAmount: bigint;
  pendingAmount: bigint;
  remainingAmount: bigint;
  createdAt: Date;
}

export interface IDashboardOverviewRecord {
  account: IDashboardAccountRecord | null;
  settings: IDashboardSettingsRecord | null;
  wallets: IDashboardWalletRecord[];
  salaryReceived: bigint;
  totalAllocated: bigint;
  recentSplitActivity: IDashboardSplitRecord[];
  activeRuleCount: number;
}

export interface IDashboardRepository {
  getOverview(
    userId: string,
    periodFrom: Date,
    periodTo: Date,
  ): Promise<IDashboardOverviewRecord>;
}

export interface IDashboardService {
  getDashboard(userId: string): Promise<DashboardDto>;
}
