import 'dotenv/config';

import { z } from 'zod';

const swaggerEnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  API_PREFIX: z.string().default('/api/v1'),
  SWAGGER_URL: z.string().url().optional(),
});

const parsedEnv = swaggerEnvSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    'Invalid Swagger environment configuration:',
    z.treeifyError(parsedEnv.error),
  );
  process.exit(1);
}

export const swaggerEnv = parsedEnv.data;
