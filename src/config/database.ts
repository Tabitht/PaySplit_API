import 'dotenv/config';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../generated/prisma/client.js';

const databaseUrl =
  process.env.PAYSPLIT_POSTGRES_URL?.trim() || process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  throw new Error(
    'Database configuration error: configure PAYSPLIT_POSTGRES_URL or DATABASE_URL.',
  );
}

const databaseHost = new URL(databaseUrl).hostname;

const adapter = new PrismaPg({
  connectionString: databaseUrl,
});

export const prisma = new PrismaClient({
  adapter,
});

export const connectDatabase = async (): Promise<void> => {
  await prisma.$connect();

  console.info(`Database connection established. Host: ${databaseHost}`);
};

export const disconnectDatabase = async (): Promise<void> => {
  await prisma.$disconnect();
};
