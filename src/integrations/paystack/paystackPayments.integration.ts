import { z } from 'zod';

import { env } from '../../config/env.js';
import { AppError } from '../../utils/appError.util.js';

const transactionSchema = z.object({
  reference: z.string().min(1),
  amount: z.number().int().positive(),
  currency: z.string().min(1),
  status: z.string().min(1),
  channel: z.string().min(1),
  customer: z.object({
    customer_code: z.string().min(1),
  }),
});

export type PaystackVerifiedTransaction = z.infer<
  typeof transactionSchema
>;

class PaystackPaymentsIntegration {
  async verifyTransaction(
    reference: string,
  ): Promise<PaystackVerifiedTransaction> {
    const secretKey = env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      throw new AppError('Paystack secret key is not configured.', 503);
    }

    let response: Response;
    try {
      response = await fetch(
        `${env.PAYSTACK_BASE_URL.replace(/\/+$/, '')}/transaction/verify/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch {
      throw new AppError(
        'Unable to verify the payment with Paystack. The payment was not credited.',
        503,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new AppError(
        'Paystack returned an invalid payment verification response.',
        502,
      );
    }

    if (!response.ok) {
      throw new AppError(
        'Paystack could not verify the payment. The payment was not credited.',
        503,
      );
    }

    const parsed = z
      .object({
        status: z.literal(true),
        data: transactionSchema,
      })
      .safeParse(payload);

    if (!parsed.success) {
      throw new AppError(
        'Paystack returned incomplete payment verification details.',
        502,
      );
    }

    return parsed.data.data;
  }
}

export default PaystackPaymentsIntegration;
