import { z } from 'zod';

import {
  FinancialTransactionStatus,
  FinancialTransactionType,
} from '../generated/prisma/client.js';

const dateSchema = z.coerce.date();

export const transactionQuerySchema = z
  .object({
    type: z.enum(FinancialTransactionType).optional(),
    status: z.enum(FinancialTransactionStatus).optional(),
    walletId: z.string().cuid().optional(),
    beneficiaryId: z.string().cuid().optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    search: z.string().trim().min(1).max(100).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20),
  })
  .strict()
  .refine(
    (data) => !data.from || !data.to || data.from <= data.to,
    'The from date must be before or equal to the to date.',
  );

export const statementQuerySchema = z
  .object({
    from: dateSchema,
    to: dateSchema,
  })
  .strict()
  .refine(
    (data) => data.from <= data.to,
    'The from date must be before or equal to the to date.',
  );
