import {
  BeneficiaryVerificationStatus,
  SplitRuleAllocationMethod,
  SplitRuleDestinationType,
  SplitRuleStatus,
} from '../generated/prisma/client.js';

import { AppError } from '../utils/appError.util.js';

import type {
  ISplitRuleRecord,
  ISplitRuleRepository,
  ISplitRuleService,
  ISplitRuleWithDestination,
} from '../interfaces/splitRule.interface.js';

import type {
  CreateSplitRuleDto,
  UpdateSplitRuleDto,
  SplitRuleDto,
  SplitRuleDetailsDto,
} from '../dtos/splitRule.dto.js';

class SplitRuleService implements ISplitRuleService {
  constructor(private readonly repository: ISplitRuleRepository) {}

  private mapRule(
    rule: ISplitRuleRecord & {
      wallet?: { id: string; name: string } | null;
      beneficiary?: { id: string; name: string } | null;
    },
  ): SplitRuleDto {
    const destinationName =
      rule.destinationType === SplitRuleDestinationType.WALLET
        ? (rule.wallet?.name ?? 'Wallet')
        : (rule.beneficiary?.name ?? 'Beneficiary');

    return {
      id: rule.id,
      name: rule.name,
      destinationType: rule.destinationType,
      walletId: rule.walletId,
      beneficiaryId: rule.beneficiaryId,
      destinationName,
      allocationMethod: rule.allocationMethod,
      fixedAmount: rule.fixedAmount?.toString() ?? null,
      percentageBps: rule.percentageBps,
      priority: rule.priority,
      status: rule.status,
      createdAt: rule.createdAt,
      updatedAt: rule.updatedAt,
    };
  }

  private mapDetails(rule: ISplitRuleWithDestination): SplitRuleDetailsDto {
    const dto = this.mapRule(rule);

    const destination =
      rule.destinationType === SplitRuleDestinationType.WALLET
        ? rule.wallet
        : rule.beneficiary;

    return {
      ...dto,
      destination: {
        id: destination?.id ?? '',
        name: destination?.name ?? 'Unknown destination',
        type: rule.destinationType,
      },
    };
  }

  private async findRule(
    userId: string,
    ruleId: string,
  ): Promise<ISplitRuleWithDestination> {
    const rule = await this.repository.findById(ruleId, userId);

    if (!rule) {
      throw new AppError('Split rule not found.', 404);
    }

    return rule;
  }

  private async validateDestination(
    userId: string,
    data: CreateSplitRuleDto,
  ): Promise<void> {
    let destinationId: string;
    let destinationName: string;

    if (data.destinationType === SplitRuleDestinationType.WALLET) {
      if (!data.walletId) {
        throw new AppError('A wallet destination is required.', 400);
      }

      const wallet = await this.repository.getWalletDestination(
        data.walletId,
        userId,
      );

      if (!wallet) {
        throw new AppError('Wallet not found.', 404);
      }

      destinationId = wallet.id;
      destinationName = wallet.name;
    } else {
      if (!data.beneficiaryId) {
        throw new AppError('A beneficiary destination is required.', 400);
      }

      const beneficiary = await this.repository.getBeneficiaryDestination(
        data.beneficiaryId,
        userId,
      );

      if (!beneficiary) {
        throw new AppError('Beneficiary not found.', 404);
      }

      if (
        beneficiary.verificationStatus !==
        BeneficiaryVerificationStatus.VERIFIED
      ) {
        throw new AppError(
          'The beneficiary bank account must be verified before it can be used in a split rule.',
          422,
        );
      }

      destinationId = beneficiary.id;
      destinationName = beneficiary.name;
    }

    const existing = await this.repository.findByDestination(
      userId,
      data.destinationType,
      destinationId,
    );

    if (existing) {
      throw new AppError(
        `${destinationName} already has a split rule. Update its existing rule instead.`,
        409,
      );
    }
  }

  private async validatePercentageAllocation(
    userId: string,
    percentageBps: number,
    excludeRuleId?: string,
  ): Promise<void> {
    const activeRules = await this.repository.findAllActiveByUserId(
      userId,
      excludeRuleId,
    );

    const activePercentageTotal = activeRules.reduce(
      (total, rule) =>
        total +
        (rule.allocationMethod === SplitRuleAllocationMethod.PERCENTAGE
          ? (rule.percentageBps ?? 0)
          : 0),
      0,
    );

    if (activePercentageTotal + percentageBps > 10000) {
      throw new AppError(
        'The combined active percentage allocations cannot exceed 100% of the original salary payment.',
        422,
      );
    }
  }

  async createRule(
    userId: string,
    data: CreateSplitRuleDto,
  ): Promise<SplitRuleDto> {
    await this.validateDestination(userId, data);

    const rule = await this.repository.create({
      userId,
      name: data.name,
      destinationType: data.destinationType,
      walletId: data.walletId ?? null,
      beneficiaryId: data.beneficiaryId ?? null,
      allocationMethod: data.allocationMethod,
      fixedAmount:
        data.allocationMethod === SplitRuleAllocationMethod.FIXED
          ? BigInt(data.fixedAmount!)
          : null,
      percentageBps:
        data.allocationMethod === SplitRuleAllocationMethod.PERCENTAGE
          ? data.percentageBps!
          : null,
      priority: data.priority,
      status: SplitRuleStatus.DRAFT,
    });

    return this.mapRule(rule);
  }

  async getRules(userId: string): Promise<SplitRuleDto[]> {
    const rules = await this.repository.findAllByUserId(userId);
    return rules.map((rule) => this.mapRule(rule));
  }

  async getRuleById(
    userId: string,
    ruleId: string,
  ): Promise<SplitRuleDetailsDto> {
    const rule = await this.findRule(userId, ruleId);
    return this.mapDetails(rule);
  }

  async updateRule(
    userId: string,
    ruleId: string,
    data: UpdateSplitRuleDto,
  ): Promise<SplitRuleDto> {
    const existing = await this.findRule(userId, ruleId);

    if (existing.status === SplitRuleStatus.ACTIVE) {
      throw new AppError('Pause the split rule before updating it.', 409);
    }

    const allocationMethod = data.allocationMethod ?? existing.allocationMethod;

    const fixedAmount =
      data.fixedAmount !== undefined
        ? data.fixedAmount === null
          ? null
          : BigInt(data.fixedAmount)
        : allocationMethod === SplitRuleAllocationMethod.FIXED
          ? existing.fixedAmount
          : null;

    const percentageBps =
      data.percentageBps !== undefined
        ? data.percentageBps
        : allocationMethod === SplitRuleAllocationMethod.PERCENTAGE
          ? existing.percentageBps
          : null;

    if (
      allocationMethod === SplitRuleAllocationMethod.FIXED &&
      (fixedAmount === null || percentageBps !== null)
    ) {
      throw new AppError(
        'A fixed allocation requires a fixed amount and cannot include a percentage.',
        400,
      );
    }

    if (
      allocationMethod === SplitRuleAllocationMethod.PERCENTAGE &&
      (percentageBps === null || fixedAmount !== null)
    ) {
      throw new AppError(
        'A percentage allocation requires a percentage and cannot include a fixed amount.',
        400,
      );
    }

    const updateData = {
      ruleId,
      userId,
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.priority !== undefined ? { priority: data.priority } : {}),
      allocationMethod,
      fixedAmount,
      percentageBps,
    };

    const updated = await this.repository.update(updateData);

    return this.mapRule(updated);
  }

  async activateRule(userId: string, ruleId: string): Promise<SplitRuleDto> {
    const rule = await this.findRule(userId, ruleId);

    if (rule.status === SplitRuleStatus.ACTIVE) {
      throw new AppError('Split rule is already active.', 409);
    }

    if (rule.allocationMethod === SplitRuleAllocationMethod.PERCENTAGE) {
      await this.validatePercentageAllocation(
        userId,
        rule.percentageBps ?? 0,
        ruleId,
      );
    }

    const updated = await this.repository.updateStatus(
      ruleId,
      userId,
      SplitRuleStatus.ACTIVE,
    );

    return this.mapRule(updated);
  }

  async pauseRule(userId: string, ruleId: string): Promise<SplitRuleDto> {
    const rule = await this.findRule(userId, ruleId);

    if (rule.status !== SplitRuleStatus.ACTIVE) {
      throw new AppError('Only active split rules can be paused.', 409);
    }

    const updated = await this.repository.updateStatus(
      ruleId,
      userId,
      SplitRuleStatus.PAUSED,
    );

    return this.mapRule(updated);
  }

  async resumeRule(userId: string, ruleId: string): Promise<SplitRuleDto> {
    const rule = await this.findRule(userId, ruleId);

    if (rule.status !== SplitRuleStatus.PAUSED) {
      throw new AppError('Only paused split rules can be resumed.', 409);
    }

    if (rule.allocationMethod === SplitRuleAllocationMethod.PERCENTAGE) {
      await this.validatePercentageAllocation(
        userId,
        rule.percentageBps ?? 0,
        ruleId,
      );
    }

    const updated = await this.repository.updateStatus(
      ruleId,
      userId,
      SplitRuleStatus.ACTIVE,
    );

    return this.mapRule(updated);
  }

  async deleteRule(userId: string, ruleId: string): Promise<void> {
    await this.findRule(userId, ruleId);

    const deleted = await this.repository.delete(ruleId, userId);

    if (!deleted) {
      throw new AppError('Split rule could not be deleted.', 409);
    }
  }
}

export default SplitRuleService;
