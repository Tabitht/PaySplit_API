import { z } from 'zod';

import { KycIdentityType } from '../generated/prisma/client.js';

const bvnSchema = z
  .string()
  .trim()
  .regex(/^\d{11}$/, 'BVN must contain exactly 11 digits.');

const ninSchema = z
  .string()
  .trim()
  .regex(/^\d{11}$/, 'NIN must contain exactly 11 digits.');

export const submitKycIdentitySchema = z
  .object({
    identityType: z.enum(KycIdentityType, {
      error: 'Identity type must be BVN or NIN.',
    }),
    identityNumber: z.string().trim().min(1, 'Identity number is required.'),
  })
  .superRefine((data, context) => {
    const isValid =
      data.identityType === KycIdentityType.BVN
        ? bvnSchema.safeParse(data.identityNumber).success
        : ninSchema.safeParse(data.identityNumber).success;

    if (!isValid) {
      context.addIssue({
        code: 'custom',
        path: ['identityNumber'],
        message:
          data.identityType === KycIdentityType.BVN
            ? 'BVN must contain exactly 11 digits.'
            : 'NIN must contain exactly 11 digits.',
      });
    }
  });

export type SubmitKycIdentityInput = z.infer<typeof submitKycIdentitySchema>;
