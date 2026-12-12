import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { env } from './src/config/env.js';

export default defineConfig({
  schema: 'prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: (env?.PAYSPLIT_POSTGRES_URL || env?.DATABASE_URL) as string | undefined,
  },
});
