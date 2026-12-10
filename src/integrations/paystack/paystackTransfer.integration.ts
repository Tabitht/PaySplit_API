import { z } from 'zod';

import { env } from '../../config/env.js';
import { AppError } from '../../utils/appError.util.js';

export interface CreatePaystackTransferRecipientInput {
  name: string;
  accountNumber: string;
  bankCode: string;
}

export interface PaystackTransferResult {
  reference: string;
  transferCode: string | null;
  status: string;
}

export class PaystackTransferError extends Error {
  constructor(
    message: string,
    public readonly outcomeUnknown: boolean,
  ) {
    super(message);
    this.name = 'PaystackTransferError';
  }
}

const recipientResponseSchema = z.object({
  status: z.literal(true),
  data: z.object({
    recipient_code: z.string().min(1),
  }),
});

const transferResponseSchema = z.object({
  status: z.literal(true),
  data: z.object({
    reference: z.string().min(1),
    transfer_code: z.string().nullable().optional(),
    status: z.string().min(1),
  }),
});

const verifyTransferResponseSchema = z.object({
  status: z.literal(true),
  data: z.object({
    reference: z.string().min(1),
    transfer_code: z.string().nullable().optional(),
    status: z.string().min(1),
  }),
});

class PaystackTransferIntegration {
  private getSecretKey(): string {
    if (!env.PAYSTACK_SECRET_KEY) {
      throw new AppError('Paystack secret key is not configured.', 503);
    }

    return env.PAYSTACK_SECRET_KEY;
  }

  private async request(
    path: string,
    method: 'GET' | 'POST',
    body?: Record<string, unknown>,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(
        `${env.PAYSTACK_BASE_URL.replace(/\/+$/, '')}${path}`,
        {
          method,
          headers: {
            Authorization: `Bearer ${this.getSecretKey()}`,
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch {
      throw new PaystackTransferError(
        'The transfer provider request outcome could not be confirmed.',
        method === 'POST',
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new PaystackTransferError(
        'The transfer provider returned an invalid response.',
        method === 'POST' && response.status >= 500,
      );
    }

    if (!response.ok) {
      if (method === 'POST' && response.status >= 500) {
        throw new PaystackTransferError(
          'The transfer provider request outcome could not be confirmed.',
          true,
        );
      }

      throw new PaystackTransferError(
        'The transfer provider rejected the request.',
        false,
      );
    }

    return payload;
  }

  async createRecipient(
    input: CreatePaystackTransferRecipientInput,
  ): Promise<string> {
    const payload = await this.request('/transferrecipient', 'POST', {
      type: 'nuban',
      name: input.name,
      account_number: input.accountNumber,
      bank_code: input.bankCode,
      currency: 'NGN',
    });

    const parsed = recipientResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new PaystackTransferError(
        'The transfer provider returned an invalid recipient response.',
        true,
      );
    }

    return parsed.data.data.recipient_code;
  }

  async initiateTransfer(input: {
    recipientCode: string;
    amount: bigint;
    reference: string;
    reason: string;
  }): Promise<PaystackTransferResult> {
    if (input.amount > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new AppError(
        'Transfer amount exceeds Paystack’s supported limit.',
        422,
      );
    }

    const payload = await this.request('/transfer', 'POST', {
      source: 'balance',
      amount: Number(input.amount),
      recipient: input.recipientCode,
      reference: input.reference,
      reason: input.reason,
    });

    const parsed = transferResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new PaystackTransferError(
        'The transfer provider returned an invalid transfer response.',
        true,
      );
    }

    return {
      reference: parsed.data.data.reference,
      transferCode: parsed.data.data.transfer_code ?? null,
      status: parsed.data.data.status,
    };
  }

  async verifyTransfer(reference: string): Promise<PaystackTransferResult> {
    const payload = await this.request(
      `/transfer/verify/${encodeURIComponent(reference)}`,
      'GET',
    );

    const parsed = verifyTransferResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new AppError(
        'The transfer provider returned incomplete verification details.',
        502,
      );
    }

    return {
      reference: parsed.data.data.reference,
      transferCode: parsed.data.data.transfer_code ?? null,
      status: parsed.data.data.status,
    };
  }

  async finalizeTransfer(input: {
    transferCode: string;
    otp: string;
  }): Promise<PaystackTransferResult> {
    const payload = await this.request('/transfer/finalize', 'POST', {
      transfer_code: input.transferCode,
      otp: input.otp,
    });

    const parsed = transferResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new PaystackTransferError(
        'The transfer provider returned an invalid finalization response.',
        true,
      );
    }

    return {
      reference: parsed.data.data.reference,
      transferCode: parsed.data.data.transfer_code ?? null,
      status: parsed.data.data.status,
    };
  }
}

export default PaystackTransferIntegration;
