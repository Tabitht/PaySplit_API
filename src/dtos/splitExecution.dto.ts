import type {
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
} from '../generated/prisma/client.js';

export interface SplitExecutionAllocationDto {
  id: string;
  ruleId: string | null;
  ruleName: string;
  destinationType: SplitRuleDestinationType;
  destinationId: string | null;
  destinationName: string;
  allocationMethod: SplitRuleAllocationMethod;
  requestedAmount: string;
  actualAmount: string;
  priority: number;
  status: string;
  reason: string | null;
  transactionReference: string | null;
  createdAt: Date;
}

export interface SplitExecutionDto {
  id: string;
  type: 'AUTOMATIC' | 'MANUAL';
  status: 'PENDING' | 'SUCCESSFUL' | 'PARTIALLY_COMPLETED' | 'FAILED';
  salaryAmount: string;
  allocatedAmount: string;
  pendingAmount: string;
  remainingAmount: string;
  walletAmount: string;
  beneficiaryAmount: string;
  createdAt: Date;
  allocations: SplitExecutionAllocationDto[];
}
