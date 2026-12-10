import type {
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
} from '../generated/prisma/client.js';

export interface CreateSplitRuleDto {
  name: string;
  destinationType: SplitRuleDestinationType;
  walletId?: string;
  beneficiaryId?: string;
  allocationMethod: SplitRuleAllocationMethod;
  fixedAmount?: string;
  percentageBps?: number;
  priority: number;
}

export interface UpdateSplitRuleDto {
  name?: string;
  allocationMethod?: SplitRuleAllocationMethod;
  fixedAmount?: string | null;
  percentageBps?: number | null;
  priority?: number;
}

export interface SplitRuleDto {
  id: string;
  name: string;
  destinationType: SplitRuleDestinationType;
  walletId: string | null;
  beneficiaryId: string | null;
  destinationName: string;
  allocationMethod: SplitRuleAllocationMethod;
  fixedAmount: string | null;
  percentageBps: number | null;
  priority: number;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SplitRuleDetailsDto extends SplitRuleDto {
  destination: {
    id: string;
    name: string;
    type: SplitRuleDestinationType;
  };
}
