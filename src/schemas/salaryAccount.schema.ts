import { z } from 'zod';

const nigerianBvnSchema = z
  .string()
  .trim()
  .regex(/^\d{11}$/, 'BVN must contain exactly 11 digits.');

const nigerianAccountNumberSchema = z
  .string()
  .trim()
  .regex(/^\d{10}$/, 'Bank account number must contain exactly 10 digits.');

const bankCodeSchema = z
  .string()
  .trim()
  .min(1, 'Bank code is required.')
  .max(10, 'Invalid bank code.');

const timezoneSchema = z
  .string()
  .trim()
  .min(1, 'Timezone is required.')
  .max(100, 'Timezone is too long.')
  .refine((timezone) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone });
      return true;
    } catch {
      return false;
    }
  }, 'Please provide a valid timezone.');

export const submitPaystackIdentificationSchema = z
  .object({
    bvn: nigerianBvnSchema,
    accountNumber: nigerianAccountNumberSchema,
    bankCode: bankCodeSchema,
    consent: z.literal(true, {
      error: 'You must consent to Paystack identity validation.',
    }),
  })
  .strict();

export const submitMonnifyIdentificationSchema = z
  .object({
    bvn: nigerianBvnSchema,
    consent: z.literal(true, {
      error: 'You must consent to Monnify identity validation.',
    }),
  })
  .strict();

export const updateSalarySettingsSchema = z
  .object({
    expectedSalaryDay: z
      .number()
      .int('Expected salary day must be a whole number.')
      .min(1, 'Expected salary day must be between 1 and 31.')
      .max(31, 'Expected salary day must be between 1 and 31.')
      .nullable(),
    timezone: timezoneSchema.optional(),
  })
  .strict();

export type SubmitPaystackIdentificationInput = z.infer<
  typeof submitPaystackIdentificationSchema
>;

export type SubmitMonnifyIdentificationInput = z.infer<
  typeof submitMonnifyIdentificationSchema
>;

export type UpdateSalarySettingsInput = z.infer<
  typeof updateSalarySettingsSchema
>;
