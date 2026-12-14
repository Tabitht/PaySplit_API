import { prisma } from '../../src/config/database.js';

export const cleanTestDatabase = async (): Promise<void> => {
  await prisma.financialTransaction.deleteMany();
  await prisma.financialLedgerEntry.deleteMany();
  await prisma.notificationPreference.deleteMany();
  await prisma.salaryLedgerEntry.deleteMany();
  await prisma.salaryAccount.deleteMany();
  await prisma.outboxEmail.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.resetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.user.deleteMany();
};

export const connectTestDatabase = async (): Promise<void> => {
  await prisma.$connect();
};

export const disconnectTestDatabase = async (): Promise<void> => {
  await prisma.$disconnect();
};

export { prisma as testPrisma };
