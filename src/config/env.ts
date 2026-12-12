import 'dotenv/config';

import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),

    PORT: z.coerce.number().int().positive().default(5000),

    API_PREFIX: z.string().default('/api/v1'),

    APP_URL: z.string().url().default('http://localhost:5000'),

    CLIENT_URL: z.string().url().default('http://localhost:3000'),

    // Primary and fallback PostgreSQL connection URLs.
    // At least one must be configured.
    DATABASE_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),

    PAYSPLIT_POSTGRES_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),

    REDIS_URL: z.string().url().default('redis://127.0.0.1:6379'),

    JWT_ACCESS_SECRET: z
      .string()
      .min(32, 'JWT_ACCESS_SECRET must contain at least 32 characters'),

    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),

    REFRESH_TOKEN_EXPIRES_IN_DAYS: z.coerce
      .number()
      .int()
      .positive()
      .default(30),

    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    SWAGGER_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),

    RESEND_API_KEY: z.string().optional(),

    EMAIL_FROM: z.string().optional(),

    SMTP_HOST: z.string().optional(),

    SMTP_PORT: z.coerce.number().int().positive().default(465),

    SMTP_USER: z.string().optional(),

    SMTP_PASSWORD: z.string().optional(),

    DOJAH_APP_ID: z.string().optional(),

    DOJAH_SECRET_KEY: z.string().optional(),

    DOJAH_BASE_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),

    LUXAND_API_TOKEN: z.string().optional(),

    LUXAND_BASE_URL: z.string().url().default('https://api.luxand.cloud'),

    MONNIFY_API_KEY: z.string().optional(),

    MONNIFY_SECRET_KEY: z.string().optional(),

    MONNIFY_CONTRACT_CODE: z.string().optional(),

    MONNIFY_BASE_URL: z.string().url().default('https://sandbox.monnify.com'),

    PAYSTACK_SECRET_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .startsWith(
          'sk_test_',
          'Only Paystack test-mode secret keys are allowed.',
        )
        .optional(),
    ),

    SALARY_ACCOUNT_ENCRYPTION_KEY: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z
        .string()
        .regex(
          /^[A-Za-z0-9+/]{43}=$/,
          'SALARY_ACCOUNT_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key.',
        )
        .optional(),
    ),

    PAYSTACK_BASE_URL: z.string().url().default('https://api.paystack.co'),

    PAYSTACK_DVA_BANK_SLUG: z.string().min(1).default('test-bank'),

    OUTBOX_ENCRYPTION_KEY: z
      .string()
      .regex(
        /^[A-Za-z0-9+/]{43}=$/,
        'OUTBOX_ENCRYPTION_KEY must be a valid base64-encoded 32-byte key.',
      ),

    CSRF_SECRET: z
      .string()
      .min(32, 'CSRF_SECRET must contain at least 32 characters.'),
  })
  .superRefine((values, context) => {
    // Require at least one PostgreSQL connection URL.
    if (!values.PAYSPLIT_POSTGRES_URL && !values.DATABASE_URL) {
      context.addIssue({
        code: 'custom',
        path: ['PAYSPLIT_POSTGRES_URL'],
        message:
          'Either PAYSPLIT_POSTGRES_URL or DATABASE_URL must be configured.',
      });
    }

    if (values.NODE_ENV !== 'production') {
      return;
    }

    const requiredProductionValues = [
      'MONNIFY_API_KEY',
      'MONNIFY_SECRET_KEY',
      'MONNIFY_CONTRACT_CODE',
      'LUXAND_API_TOKEN',
      'PAYSTACK_SECRET_KEY',
      'SALARY_ACCOUNT_ENCRYPTION_KEY',
      'SMTP_HOST',
      'SMTP_USER',
      'SMTP_PASSWORD',
      'EMAIL_FROM',
    ] as const;

    for (const key of requiredProductionValues) {
      if (!values[key]) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required in production.`,
        });
      }
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    'Invalid environment configuration:',
    z.treeifyError(parsedEnv.error),
  );

  process.exit(1);
}

export const env = parsedEnv.data;
