import {
  SalaryAccountProvider,
  SalaryAccountStatus,
  SalaryProvisioningAttemptStatus,
  UserStatus,
} from '../generated/prisma/client.js';

import type { PrismaClient } from '../generated/prisma/client.js';

import { randomUUID } from 'node:crypto';

import type {
  ISalaryAccountRecord,
  ISalaryAccountProvisioningAttemptRecord,
  ISalaryAccountRepository,
  ISalaryProvisioningContext,
  ISalarySettingsRecord,
} from '../interfaces/salaryAccount.interface.js';

class SalaryAccountRepository implements ISalaryAccountRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async startProvisioning(
    userId: string,
    provider: SalaryAccountProvider = SalaryAccountProvider.PAYSTACK,
  ): Promise<ISalaryProvisioningContext | null> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phoneNumber: true,
          countryCode: true,
          emailVerifiedAt: true,
          deletedAt: true,
          status: true,
        },
      });

      if (
        !user ||
        user.deletedAt ||
        user.status !== UserStatus.ACTIVE ||
        !user.emailVerifiedAt ||
        user.countryCode?.toUpperCase() !== 'NG' ||
        !user.phoneNumber
      ) {
        return null;
      }

      const account = await tx.salaryAccount.upsert({
        where: { userId },
        create: {
          userId,
          provider,
          status: SalaryAccountStatus.PENDING,
        },
        update: {},
      });

      if (
        account.provider !== provider &&
        account.status !== SalaryAccountStatus.ACTIVE
      ) {
        await tx.salaryAccount.update({
          where: { id: account.id },
          data: { provider },
        });

        account.provider = provider;
      }

      const latestAttempt = await tx.salaryAccountProvisioningAttempt.findFirst(
        {
          where: { salaryAccountId: account.id },
          orderBy: { attemptNumber: 'desc' },
        },
      );

      if (account.status === SalaryAccountStatus.ACTIVE) {
        return {
          user,
          account,
          attempt: latestAttempt,
          isNewAttempt: false,
        };
      }

      if (
        latestAttempt &&
        (
          [
            SalaryProvisioningAttemptStatus.STARTED,
            SalaryProvisioningAttemptStatus.SUBMITTED,
            SalaryProvisioningAttemptStatus.UNKNOWN,
          ] as SalaryProvisioningAttemptStatus[]
        ).includes(latestAttempt.status)
      ) {
        return {
          user,
          account,
          attempt: latestAttempt,
          isNewAttempt: false,
        };
      }

      const attempt = await tx.salaryAccountProvisioningAttempt.create({
        data: {
          salaryAccountId: account.id,
          attemptNumber: (latestAttempt?.attemptNumber ?? 0) + 1,
          idempotencyKey: randomUUID(),
          status: SalaryProvisioningAttemptStatus.STARTED,
        },
      });

      if (account.status === SalaryAccountStatus.FAILED) {
        await tx.salaryAccount.update({
          where: { id: account.id },
          data: {
            status: SalaryAccountStatus.PENDING,
            failureCode: null,
            failureMessage: null,
          },
        });
      }

      return {
        user,
        account: {
          ...account,
          status: SalaryAccountStatus.PENDING,
          failureCode: null,
          failureMessage: null,
        },
        attempt,
        isNewAttempt: true,
      };
    });
  }

  async findAccountByUserId(
    userId: string,
  ): Promise<ISalaryAccountRecord | null> {
    return this.prisma.salaryAccount.findUnique({
      where: { userId },
    });
  }

  async findAccountByCustomerCode(
    customerCode: string,
  ): Promise<ISalaryAccountRecord | null> {
    return this.prisma.salaryAccount.findFirst({
      where: { providerCustomerCode: customerCode },
    });
  }

  async findLatestAttempt(
    salaryAccountId: string,
  ): Promise<ISalaryAccountProvisioningAttemptRecord | null> {
    return this.prisma.salaryAccountProvisioningAttempt.findFirst({
      where: { salaryAccountId },
      orderBy: { attemptNumber: 'desc' },
    });
  }

  async updateCustomerDetails(input: {
    salaryAccountId: string;
    attemptId: string;
    providerCustomerId: string;
    providerCustomerCode: string;
  }): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.salaryAccount.update({
        where: { id: input.salaryAccountId },
        data: {
          providerCustomerId: input.providerCustomerId,
          providerCustomerCode: input.providerCustomerCode,
        },
      }),
      this.prisma.salaryAccountProvisioningAttempt.update({
        where: { id: input.attemptId },
        data: {
          providerCustomerCode: input.providerCustomerCode,
        },
      }),
    ]);
  }

  async updateAttempt(input: {
    attemptId: string;
    status: SalaryProvisioningAttemptStatus;
    failureCode?: string | null;
    failureMessage?: string | null;
    submittedAt?: Date | null;
    completedAt?: Date | null;
  }): Promise<void> {
    await this.prisma.salaryAccountProvisioningAttempt.update({
      where: { id: input.attemptId },
      data: {
        status: input.status,
        ...(input.failureCode !== undefined
          ? { failureCode: input.failureCode }
          : {}),
        ...(input.failureMessage !== undefined
          ? { failureMessage: input.failureMessage }
          : {}),
        ...(input.submittedAt !== undefined
          ? { submittedAt: input.submittedAt }
          : {}),
        ...(input.completedAt !== undefined
          ? { completedAt: input.completedAt }
          : {}),
      },
    });
  }

  async updateAccountFailure(input: {
    salaryAccountId: string;
    failureCode: string;
    failureMessage: string;
  }): Promise<void> {
    await this.prisma.salaryAccount.update({
      where: { id: input.salaryAccountId },
      data: {
        status: SalaryAccountStatus.FAILED,
        failureCode: input.failureCode,
        failureMessage: input.failureMessage,
      },
    });
  }

  async updateAccountAssignment(input: {
    salaryAccountId: string;
    providerAccountId: string;
    accountName: string;
    accountNumberEncrypted: string;
    accountNumberLast4: string;
    accountNumberFingerprint: string;
    bankName: string;
    bankSlug: string;
    currency: string;
    assignedAt: Date;
  }): Promise<void> {
    await this.prisma.salaryAccount.update({
      where: { id: input.salaryAccountId },
      data: {
        status: SalaryAccountStatus.ACTIVE,
        providerAccountId: input.providerAccountId,
        accountName: input.accountName,
        accountNumberEncrypted: input.accountNumberEncrypted,
        accountNumberLast4: input.accountNumberLast4,
        accountNumberFingerprint: input.accountNumberFingerprint,
        bankName: input.bankName,
        bankSlug: input.bankSlug,
        currency: input.currency,
        assignedAt: input.assignedAt,
        failureCode: null,
        failureMessage: null,
      },
    });
  }

  async getOrCreateSettings(userId: string): Promise<ISalarySettingsRecord> {
    return this.prisma.salarySettings.upsert({
      where: { userId },
      create: {
        userId,
        timezone: 'Africa/Lagos',
      },
      update: {},
    });
  }

  async updateSettings(input: {
    userId: string;
    expectedSalaryDay: number | null;
    timezone: string;
  }): Promise<ISalarySettingsRecord> {
    return this.prisma.salarySettings.upsert({
      where: { userId: input.userId },
      create: {
        userId: input.userId,
        expectedSalaryDay: input.expectedSalaryDay,
        timezone: input.timezone,
      },
      update: {
        expectedSalaryDay: input.expectedSalaryDay,
        timezone: input.timezone,
      },
    });
  }
}

export default SalaryAccountRepository;
