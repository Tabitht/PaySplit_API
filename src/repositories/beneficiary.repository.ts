import type { PrismaClient } from '../generated/prisma/client.js';

import type {
  IBeneficiaryRecord,
  IBeneficiaryRepository,
  IBeneficiaryWithRule,
  ICreateBeneficiary,
  IUpdateBeneficiary,
} from '../interfaces/beneficiary.interface.js';

class BeneficiaryRepository implements IBeneficiaryRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: ICreateBeneficiary): Promise<IBeneficiaryRecord> {
    return this.prisma.beneficiary.create({
      data: {
        userId: data.userId,
        name: data.name,
        category: data.category,
        bankName: data.bankName,
        bankCode: data.bankCode,
        accountNumberEncrypted: data.accountNumberEncrypted,
        accountNumberLast4: data.accountNumberLast4,
        accountName: data.accountName,
        narration: data.narration,
        provider: data.provider,
        verificationStatus: data.verificationStatus,
        providerReference: data.providerReference,
      },
    });
  }

  async findAllByUserId(userId: string): Promise<IBeneficiaryRecord[]> {
    return this.prisma.beneficiary.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findById(
    beneficiaryId: string,
    userId: string,
  ): Promise<IBeneficiaryWithRule | null> {
    return this.prisma.beneficiary.findFirst({
      where: {
        id: beneficiaryId,
        userId,
        deletedAt: null,
      },
      include: {
        splitRule: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            createdAt: 'asc',
          },
          take: 1,
        },
      },
    });
  }

  async update(data: IUpdateBeneficiary): Promise<IBeneficiaryRecord> {
    const { beneficiaryId, userId, ...updateData } = data;

    return this.prisma.beneficiary.update({
      where: {
        id: beneficiaryId,
        userId,
        deletedAt: null,
      },
      data: updateData,
    });
  }

  async delete(beneficiaryId: string, userId: string): Promise<boolean> {
    const result = await this.prisma.beneficiary.updateMany({
      where: {
        id: beneficiaryId,
        userId,
        deletedAt: null,
        splitRules: {
          none: {
            deletedAt: null,
          },
        },
      },
      data: {
        deletedAt: new Date(),
      },
    });

    return result.count > 0;
  }
}

export default BeneficiaryRepository;
