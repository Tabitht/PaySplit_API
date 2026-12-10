import type {
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
} from '../generated/prisma/client.js';

import type { SplitExecutionDto } from '../dtos/splitExecution.dto.js';

export interface ISplitExecutionAllocationRecord {
  id: string;
  ruleId: string | null;
  ruleName: string;
  destinationType: SplitRuleDestinationType;
  destinationId: string | null;
  destinationName: string;
  allocationMethod: SplitRuleAllocationMethod;
  requestedAmount: bigint;
  actualAmount: bigint;
  priority: number;
  status: string;
  reason: string | null;
  transactionReference: string | null;
  createdAt: Date;
}

export interface ISplitExecutionRecord {
  id: string;
  type: 'AUTOMATIC' | 'MANUAL';
  status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED';
  salaryAmount: bigint;
  allocatedAmount: bigint;
  pendingAmount: bigint;
  remainingAmount: bigint;
  walletAmount: bigint;
  beneficiaryAmount: bigint;
  createdAt: Date;
  allocations: ISplitExecutionAllocationRecord[];
}

export interface ISplitExecutionRepository {
  previewRunNow(userId: string): Promise<ISplitExecutionRecord>;
  runNow(
    userId: string,
    idempotencyKey: string,
  ): Promise<ISplitExecutionRecord>;
  findExecutionsByUserId(userId: string): Promise<ISplitExecutionRecord[]>;
  findExecutionById(
    userId: string,
    executionId: string,
  ): Promise<ISplitExecutionRecord | null>;
  processConfirmedSalaryPayment(
    userId: string,
    providerReference: string,
    amount: bigint,
  ): Promise<ISplitExecutionRecord>;
}

export interface ISplitExecutionService {
  previewRunNow(userId: string): Promise<SplitExecutionDto>;
  runNow(
    userId: string,
    idempotencyKey: string,
  ): Promise<SplitExecutionDto>;
  getExecutions(userId: string): Promise<SplitExecutionDto[]>;
  getExecutionById(
    userId: string,
    executionId: string,
  ): Promise<SplitExecutionDto>;
  processConfirmedSalaryPayment(
    userId: string,
    providerReference: string,
    amount: bigint,
  ): Promise<SplitExecutionDto>;
}
