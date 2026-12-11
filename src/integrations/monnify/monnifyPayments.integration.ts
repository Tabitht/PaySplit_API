import { z } from 'zod';

import type MonnifyApiIntegration from './monnifyApi.integration.js';

const transactionSchema = z.object({
  transactionReference: z.string().min(1),
  paymentReference: z.string().min(1),
  paymentStatus: z.string().min(1),
  amountPaid: z.union([z.number(), z.string()]),
  paymentMethod: z.string().min(1),
  currencyCode: z.string().min(1),
});

const transactionResponseSchema = z.object({
  requestSuccessful: z.literal(true),
  responseBody: transactionSchema,
});

export type MonnifyVerifiedTransaction = z.infer<typeof transactionSchema>;

class MonnifyPaymentsIntegration {
  constructor(private readonly api: MonnifyApiIntegration) {}

  async verifyTransaction(
    paymentReference: string,
  ): Promise<MonnifyVerifiedTransaction> {
    const response = await this.api.request(
      'verifyTransaction',
      `/api/v2/merchant/transactions/query?paymentReference=${encodeURIComponent(paymentReference)}`,
      'GET',
      transactionResponseSchema,
    );

    return response.responseBody;
  }
}

export default MonnifyPaymentsIntegration;
