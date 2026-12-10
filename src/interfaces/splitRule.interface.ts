import type {
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
  SplitRuleStatus,
} from '../generated/prisma/client.js';

import type {
  CreateSplitRuleDto,
  UpdateSplitRuleDto,
  SplitRuleDto,
  SplitRuleDetailsDto,
} from '../dtos/splitRule.dto.js';

export interface ISplitRuleRecord {
  id: string;
  userId: string;
  name: string;
  destinationType: SplitRuleDestinationType;
  walletId: string | null;
  beneficiaryId: string | null;
  allocationMethod: SplitRuleAllocationMethod;
  fixedAmount: bigint | null;
  percentageBps: number | null;
  priority: number;
  status: SplitRuleStatus;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface ISplitRuleDestination {
  id: string;
  name: string;
  type: SplitRuleDestinationType;
}

export interface ISplitRuleWithDestination extends ISplitRuleRecord {
  wallet: { id: string; name: string } | null;
  beneficiary: { id: string; name: string } | null;
}

export interface ICreateSplitRule {
  userId: string;
  name: string;
  destinationType: SplitRuleDestinationType;
  walletId: string | null;
  beneficiaryId: string | null;
  allocationMethod: SplitRuleAllocationMethod;
  fixedAmount: bigint | null;
  percentageBps: number | null;
  priority: number;
  status: SplitRuleStatus;
}

export interface IUpdateSplitRule {
  ruleId: string;
  userId: string;
  name?: string;
  allocationMethod?: SplitRuleAllocationMethod;
  fixedAmount?: bigint | null;
  percentageBps?: number | null;
  priority?: number;
}

export interface ISplitRuleRepository {
  create(data: ICreateSplitRule): Promise<ISplitRuleRecord>;

  findAllByUserId(userId: string): Promise<ISplitRuleWithDestination[]>;

  findById(
    ruleId: string,
    userId: string,
  ): Promise<ISplitRuleWithDestination | null>;

  findByDestination(
    userId: string,
    destinationType: SplitRuleDestinationType,
    destinationId: string,
  ): Promise<ISplitRuleRecord | null>;

  findAllActiveByUserId(
    userId: string,
    excludeRuleId?: string,
  ): Promise<ISplitRuleRecord[]>;

  update(data: IUpdateSplitRule): Promise<ISplitRuleRecord>;

  updateStatus(
    ruleId: string,
    userId: string,
    status: SplitRuleStatus,
  ): Promise<ISplitRuleRecord>;

  delete(ruleId: string, userId: string): Promise<boolean>;

  getWalletDestination(
    walletId: string,
    userId: string,
  ): Promise<{ id: string; name: string } | null>;

  getBeneficiaryDestination(
    beneficiaryId: string,
    userId: string,
  ): Promise<{ id: string; name: string; verificationStatus: string } | null>;
}

export interface ISplitRuleService {
  createRule(userId: string, data: CreateSplitRuleDto): Promise<SplitRuleDto>;

  getRules(userId: string): Promise<SplitRuleDto[]>;

  getRuleById(userId: string, ruleId: string): Promise<SplitRuleDetailsDto>;

  updateRule(
    userId: string,
    ruleId: string,
    data: UpdateSplitRuleDto,
  ): Promise<SplitRuleDto>;

  activateRule(userId: string, ruleId: string): Promise<SplitRuleDto>;

  pauseRule(userId: string, ruleId: string): Promise<SplitRuleDto>;

  resumeRule(userId: string, ruleId: string): Promise<SplitRuleDto>;

  deleteRule(userId: string, ruleId: string): Promise<void>;
}
