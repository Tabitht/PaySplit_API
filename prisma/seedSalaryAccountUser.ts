import 'dotenv/config';
import argon2 from 'argon2';

import {
  KycLivenessStatus,
  KycStatus,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';

import { prisma } from '../src/config/database.js';

const OLD_TEST_EMAIL = 'salary.test@paysplit.local';

const TEST_USER = {
  firstName: 'Tabitha',
  lastName: 'Imafidon',
  email: 'tabithaimafidon@gmail.com',
  password: 'PaySplitLocalTest@123',
  countryCode: 'NG',
  phoneNumber: '+2348000000001',
} as const;

const seedSalaryAccountUser = async (): Promise<void> => {
  if (process.env['NODE_ENV'] !== 'development') {
    throw new Error('This seed is only permitted in development.');
  }

  if (process.env['ALLOW_DEV_KYC_FIXTURE'] !== 'true') {
    throw new Error('Set ALLOW_DEV_KYC_FIXTURE=true before running this seed.');
  }

  const passwordHash = await argon2.hash(TEST_USER.password);
  const now = new Date();

  await prisma.$transaction(async (tx) => {
    const existingUser = await tx.user.findUnique({
      where: {
        email: OLD_TEST_EMAIL,
      },
      select: {
        id: true,
      },
    });

    const existingNewEmail = await tx.user.findUnique({
      where: {
        email: TEST_USER.email,
      },
      select: {
        id: true,
      },
    });

    if (
      existingUser &&
      existingNewEmail &&
      existingUser.id !== existingNewEmail.id
    ) {
      throw new Error(
        'The new email already belongs to another user. Resolve the duplicate before reseeding.',
      );
    }

    const user = existingUser
      ? await tx.user.update({
          where: {
            id: existingUser.id,
          },
          data: {
            firstName: TEST_USER.firstName,
            lastName: TEST_USER.lastName,
            email: TEST_USER.email,
            passwordHash,
            role: UserRole.USER,
            status: UserStatus.ACTIVE,
            countryCode: TEST_USER.countryCode,
            phoneNumber: TEST_USER.phoneNumber,
            emailVerifiedAt: now,
            deletedAt: null,
          },
          select: {
            id: true,
          },
        })
      : await tx.user.upsert({
          where: {
            email: TEST_USER.email,
          },
          create: {
            firstName: TEST_USER.firstName,
            lastName: TEST_USER.lastName,
            email: TEST_USER.email,
            passwordHash,
            role: UserRole.USER,
            status: UserStatus.ACTIVE,
            countryCode: TEST_USER.countryCode,
            phoneNumber: TEST_USER.phoneNumber,
            emailVerifiedAt: now,
          },
          update: {
            firstName: TEST_USER.firstName,
            lastName: TEST_USER.lastName,
            passwordHash,
            role: UserRole.USER,
            status: UserStatus.ACTIVE,
            countryCode: TEST_USER.countryCode,
            phoneNumber: TEST_USER.phoneNumber,
            emailVerifiedAt: now,
            deletedAt: null,
          },
          select: {
            id: true,
          },
        });

    await tx.kycProfile.upsert({
      where: {
        userId: user.id,
      },
      create: {
        userId: user.id,
        status: KycStatus.APPROVED,
        livenessStatus: KycLivenessStatus.PASSED,
        submittedAt: now,
        reviewedAt: now,
        approvedAt: now,
      },
      update: {
        status: KycStatus.APPROVED,
        livenessStatus: KycLivenessStatus.PASSED,
        submittedAt: now,
        reviewedAt: now,
        approvedAt: now,
        rejectionReason: null,
      },
    });
  });

  console.info('Salary-account development test user is ready.');
  console.info(`Email: ${TEST_USER.email}`);
  console.info(`Password: ${TEST_USER.password}`);
  console.info('Email verification: verified');
  console.info('KYC status: APPROVED');
  console.info('Liveness status: PASSED');
};

try {
  await seedSalaryAccountUser();
} catch (error: unknown) {
  console.error('Could not create salary-account test user:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
