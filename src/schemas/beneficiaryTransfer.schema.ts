import { z } from 'zod';

export const submitBeneficiaryTransferOtpSchema = z
  .object({
    reference: z.string().trim().min(1).max(100),
    otp: z
      .string()
      .trim()
      .regex(/^\d{4,8}$/),
  })
  .strict();

export type SubmitBeneficiaryTransferOtpInput = z.infer<
  typeof submitBeneficiaryTransferOtpSchema
>;
