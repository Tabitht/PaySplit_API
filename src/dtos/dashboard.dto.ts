import type { TransactionDto } from './transaction.dto.js';

export interface DashboardSalaryAccountDto {
  id: string;
  provider: 'PAYSTACK' | 'MONNIFY';
  status: 'PENDING' | 'ACTIVE' | 'FAILED' | 'SUSPENDED';
  accountName: string | null;
  accountNumberLast4: string | null;
  bankName: string | null;
  currency: string;
  availableBalance: string;
}

export interface DashboardWalletDto {
  id: string;
  name: string;
  category: string;
  balance: string;
}

export interface DashboardSplitActivityDto {
  id: string;
  type: 'AUTOMATIC' | 'MANUAL';
  status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED';
  salaryAmount: string;
  allocatedAmount: string;
  pendingAmount: string;
  remainingAmount: string;
  createdAt: Date;
}

export interface DashboardSetupPromptDto {
  code:
    | 'SALARY_ACCOUNT_REQUIRED'
    | 'SALARY_ACCOUNT_SETUP'
    | 'EXPECTED_SALARY_DATE_REQUIRED'
    | 'ACTIVE_SPLIT_RULE_REQUIRED';
  message: string;
  action:
    | 'SET_UP_SALARY_ACCOUNT'
    | 'COMPLETE_SALARY_SETUP'
    | 'SET_EXPECTED_SALARY_DATE'
    | 'CREATE_SPLIT_RULE';
}

export interface DashboardDto {
  salaryAccount: DashboardSalaryAccountDto | null;
  salaryReceived: {
    periodLabel: 'Current calendar month';
    from: Date;
    to: Date;
    amount: string;
  };
  totalAllocated: string;
  totalWalletBalance: string;
  salaryRemaining: string;
  nextExpectedSalaryDate: string | null;
  nextExpectedSplitDate: string | null;
  recentSplitActivity: DashboardSplitActivityDto[];
  wallets: DashboardWalletDto[];
  recentTransactions: TransactionDto[];
  setupPrompts: DashboardSetupPromptDto[];
  runNow: {
    eligible: boolean;
    availableAmount: string;
    reason: string | null;
  };
}
