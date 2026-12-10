import { z } from 'zod';

import { BeneficiaryCategory } from '../generated/prisma/client.js';

const bankCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{2,10}$/, 'A valid bank code is required.');

const accountNumberSchema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, 'Account number must contain exactly 10 digits.');

export const lookupBeneficiaryAccountSchema = z.object({
  bankCode: bankCodeSchema,
  accountNumber: accountNumberSchema,
});

export const createBeneficiarySchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.enum(BeneficiaryCategory),
  bankCode: bankCodeSchema,
  accountNumber: accountNumberSchema,
  confirmedAccountName: z.string().trim().min(2).max(100),
  narration: z.string().trim().max(100).nullable().optional(),
});

export const updateBeneficiarySchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    category: z.enum(BeneficiaryCategory).optional(),
    bankCode: bankCodeSchema.optional(),
    accountNumber: accountNumberSchema.optional(),
    confirmedAccountName: z.string().trim().min(2).max(100).optional(),
    narration: z.string().trim().max(100).nullable().optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field must be provided.',
  )
  .refine(
    (data) => {
      const hasBankCode = data.bankCode !== undefined;
      const hasAccountNumber = data.accountNumber !== undefined;
      const hasConfirmedName = data.confirmedAccountName !== undefined;

      return (
        (!hasBankCode && !hasAccountNumber && !hasConfirmedName) ||
        (hasBankCode && hasAccountNumber && hasConfirmedName)
      );
    },
    {
      message:
        'Bank code, account number and confirmed account name must be provided together when changing bank details.',
      path: ['accountNumber'],
    },
  );

export type LookupBeneficiaryAccountInput = z.infer<
  typeof lookupBeneficiaryAccountSchema
>;

export type CreateBeneficiaryInput = z.infer<typeof createBeneficiarySchema>;

export type UpdateBeneficiaryInput = z.infer<typeof updateBeneficiarySchema>;
