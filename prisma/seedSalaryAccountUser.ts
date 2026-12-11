import 'dotenv/config';
import argon2 from 'argon2';

import { UserRole, UserStatus } from '../src/generated/prisma/client.js';

import { prisma } from '../src/config/database.js';

const TEST_USER = {
  firstName: 'Joy',
  lastName: 'Okoro',
  email: 'testmail@gmail.com',
  password: 'Password@123',
  countryCode: 'NG',
  phoneNumber: '+2348000045603',
} as const;

const seedEmailVerifiedUser = async (): Promise<void> => {
  if (process.env['NODE_ENV'] !== 'development') {
    throw new Error('This seed is only permitted in development.');
  }

  if (process.env['ALLOW_DEV_KYC_FIXTURE'] !== 'true') {
    throw new Error('Set ALLOW_DEV_KYC_FIXTURE=true before running this seed.');
  }

  const passwordHash = await argon2.hash(TEST_USER.password);
  const now = new Date();

  const user = await prisma.user.create({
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
    },
    select: {
      id: true,
      email: true,
    },
  });

  console.info('Email-verified development test user created successfully.');
  console.info(`User ID: ${user.id}`);
  console.info(`Email: ${TEST_USER.email}`);
  console.info(`Password: ${TEST_USER.password}`);
  console.info('Email verification: verified');
  console.info('KYC profile: not created');
};

try {
  await seedEmailVerifiedUser();
} catch (error: unknown) {
  console.error('Could not create email-verified test user:', error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
