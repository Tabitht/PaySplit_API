import { z } from 'zod';

import { WalletCategory } from '../generated/prisma/client.js';

const walletNameSchema = z
  .string()
  .trim()
  .min(2, 'Wallet name must contain at least 2 characters.')
  .max(50, 'Wallet name cannot exceed 50 characters.');

const walletDescriptionSchema = z
  .string()
  .trim()
  .max(250, 'Wallet description cannot exceed 250 characters.')
  .nullable()
  .optional();

const walletAmountSchema = z
  .string()
  .regex(/^[1-9]\d*$/, 'Amount must be a positive integer in kobo.')
  .refine((value) => {
    try {
      return BigInt(value) <= BigInt('9223372036854775807');
    } catch {
      return false;
    }
  }, 'Amount exceeds the maximum supported value.');

export const createWalletSchema = z
  .object({
    name: walletNameSchema,
    category: z.enum(WalletCategory),
    description: walletDescriptionSchema,
    targetAmount: walletAmountSchema.optional(),
  })
  .strict();

export const updateWalletSchema = z
  .object({
    name: walletNameSchema.optional(),
    category: z.enum(WalletCategory).optional(),
    description: walletDescriptionSchema,
    targetAmount: walletAmountSchema.nullable().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    'Provide at least one field to update.',
  );

export type CreateWalletInput = z.infer<typeof createWalletSchema>;

export type UpdateWalletInput = z.infer<typeof updateWalletSchema>;
