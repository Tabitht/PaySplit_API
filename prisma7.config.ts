import 'dotenv/config';

import { defineConfig } from 'prisma/config';

const databaseUrl =
  process.env.PAYSPLIT_POSTGRES_URL?.trim() || process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  throw new Error(
    'Prisma configuration error: PAYSPLIT_POSTGRES_URL or DATABASE_URL must be configured.',
  );
}

export default defineConfig({
  schema: 'prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: databaseUrl,
  },
});
