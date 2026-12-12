import 'dotenv/config';

import { defineConfig } from 'prisma/config';

import { env } from './src/config/env.js';

const databaseUrl = env.PAYSPLIT_POSTGRES_URL ?? env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    'Database configuration error: configure PAYSPLIT_POSTGRES_URL or DATABASE_URL.',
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
