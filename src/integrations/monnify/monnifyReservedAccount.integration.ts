import { z } from 'zod';

import { env } from '../../config/env.js';
import MonnifyApiIntegration, {
  MonnifyIntegrationError,
} from './monnifyApi.integration.js';

const reservedAccountSchema = z.object({
  contractCode: z.string().min(1),
  accountReference: z.string().min(1),
  accountName: z.string().min(1),
  currencyCode: z.string().min(1),
  customerEmail: z.string().email(),
  customerName: z.string().min(1),
  accounts: z
    .array(
      z.object({
        bankCode: z.string().min(1),
        bankName: z.string().min(1),
        accountNumber: z.string().min(1),
        accountName: z.string().min(1),
      }),
    )
    .min(1),
  reservationReference: z.string().min(1),
  status: z.string().min(1),
  createdOn: z.string().min(1),
});

const reserveAccountResponseSchema = z.object({
  requestSuccessful: z.literal(true),
  responseBody: reservedAccountSchema,
});

export type MonnifyReservedAccount = z.infer<typeof reservedAccountSchema>;

export interface CreateMonnifyReservedAccountInput {
  accountReference: string;
  accountName: string;
  customerEmail: string;
  customerName: string;
  bvn: string;
}

class MonnifyReservedAccountIntegration {
  constructor(private readonly api: MonnifyApiIntegration) {}

  async createReservedAccount(
    input: CreateMonnifyReservedAccountInput,
  ): Promise<MonnifyReservedAccount> {
    if (!env.MONNIFY_CONTRACT_CODE) {
      throw new MonnifyIntegrationError(
        'Monnify contract code is not configured.',
        503,
        false,
        false,
      );
    }

    const response = await this.api.request(
      'createReservedAccount',
      '/api/v2/bank-transfer/reserved-accounts',
      'POST',
      reserveAccountResponseSchema,
      {
        accountReference: input.accountReference,
        accountName: input.accountName,
        currencyCode: 'NGN',
        contractCode: env.MONNIFY_CONTRACT_CODE,
        customerEmail: input.customerEmail,
        bvn: input.bvn,
        customerName: input.customerName,
        getAllAvailableBanks: true,
      },
    );

    return response.responseBody;
  }
}

export default MonnifyReservedAccountIntegration;
