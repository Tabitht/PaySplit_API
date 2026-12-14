import { z } from 'zod';

const countryCodeSchema = z
  .string()
  .trim()
  .length(2, 'Country code must contain exactly two characters.')
  .regex(/^[A-Za-z]{2}$/, 'Provide a valid ISO 3166-1 alpha-2 country code.')
  .transform((value) => value.toUpperCase());

const phoneNumberSchema = z
  .string()
  .trim()
  .regex(
    /^\+[1-9]\d{7,14}$/,
    'Phone number must be in valid international E.164 format.',
  );

export const updateUserProfileSchema = z.object({
  countryCode: countryCodeSchema,
  phoneNumber: phoneNumberSchema,
});

export const closeAccountSchema = z
  .object({
    password: z.string().min(1, 'Password is required.'),
    confirmation: z.literal('CLOSE_ACCOUNT'),
  })
  .strict();

export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;
