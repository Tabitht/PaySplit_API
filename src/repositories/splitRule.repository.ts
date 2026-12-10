import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  ICreateSplitRule,
  ISplitRuleRecord,
  ISplitRuleRepository,
  ISplitRuleWithDestination,
  IUpdateSplitRule,
} from '../interfaces/splitRule.interface.js';

import {
  SplitRuleDestinationType,
  SplitRuleStatus,
} from '../generated/prisma/client.js';

class SplitRuleRepository implements ISplitRuleRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: ICreateSplitRule): Promise<ISplitRuleRecord> {
    return this.prisma.splitRule.create({ data });
  }

  async findAllByUserId(userId: string): Promise<ISplitRuleWithDestination[]> {
    return this.prisma.splitRule.findMany({
      where: { userId, deletedAt: null },
      include: {
        wallet: { select: { id: true, name: true } },
        beneficiary: { select: { id: true, name: true } },
      },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findById(
    ruleId: string,
    userId: string,
  ): Promise<ISplitRuleWithDestination | null> {
    return this.prisma.splitRule.findFirst({
      where: { id: ruleId, userId, deletedAt: null },
      include: {
        wallet: { select: { id: true, name: true } },
        beneficiary: { select: { id: true, name: true } },
      },
    });
  }

  async findByDestination(
    userId: string,
    destinationType: SplitRuleDestinationType,
    destinationId: string,
  ): Promise<ISplitRuleRecord | null> {
    return this.prisma.splitRule.findFirst({
      where: {
        userId,
        deletedAt: null,
        ...(destinationType === SplitRuleDestinationType.WALLET
          ? { walletId: destinationId }
          : { beneficiaryId: destinationId }),
      },
    });
  }

  async findAllActiveByUserId(
    userId: string,
    excludeRuleId?: string,
  ): Promise<ISplitRuleRecord[]> {
    return this.prisma.splitRule.findMany({
      where: {
        userId,
        status: SplitRuleStatus.ACTIVE,
        deletedAt: null,
        ...(excludeRuleId ? { id: { not: excludeRuleId } } : {}),
      },
    });
  }

  async update(data: IUpdateSplitRule): Promise<ISplitRuleRecord> {
    const { ruleId, userId, ...updateData } = data;

    await this.prisma.splitRule.updateMany({
      where: { id: ruleId, userId, deletedAt: null },
      data: updateData,
    });

    const updated = await this.prisma.splitRule.findFirst({
      where: { id: ruleId, userId, deletedAt: null },
    });

    if (!updated) {
      throw new Error('Split rule could not be found after update.');
    }

    return updated;
  }

  async updateStatus(
    ruleId: string,
    userId: string,
    status: SplitRuleStatus,
  ): Promise<ISplitRuleRecord> {
    await this.prisma.splitRule.updateMany({
      where: { id: ruleId, userId, deletedAt: null },
      data: { status },
    });

    const updated = await this.prisma.splitRule.findFirst({
      where: { id: ruleId, userId, deletedAt: null },
    });

    if (!updated) {
      throw new Error('Split rule could not be found after status update.');
    }

    return updated;
  }

  async delete(ruleId: string, userId: string): Promise<boolean> {
    const result = await this.prisma.splitRule.updateMany({
      where: { id: ruleId, userId, deletedAt: null },
      data: {
        deletedAt: new Date(),
        status: SplitRuleStatus.PAUSED,
      },
    });

    return result.count > 0;
  }

  async getWalletDestination(
    walletId: string,
    userId: string,
  ): Promise<{ id: string; name: string } | null> {
    return this.prisma.wallet.findFirst({
      where: { id: walletId, userId, deletedAt: null },
      select: { id: true, name: true },
    });
  }

  async getBeneficiaryDestination(
    beneficiaryId: string,
    userId: string,
  ): Promise<{
    id: string;
    name: string;
    verificationStatus: string;
  } | null> {
    return this.prisma.beneficiary.findFirst({
      where: { id: beneficiaryId, userId, deletedAt: null },
      select: {
        id: true,
        name: true,
        verificationStatus: true,
      },
    });
  }
}

export default SplitRuleRepository;
