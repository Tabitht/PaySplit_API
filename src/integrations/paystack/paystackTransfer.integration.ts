import { z } from 'zod';

import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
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
    public readonly statusCode: number | null = null,
    public readonly retryable = false,
    public readonly providerCode?: string,
  ) {
    super(message);
    this.name = 'PaystackTransferError';
  }
}

interface PaystackProviderError {
  message?: string;
  code?: string;
  type?: string;
}

const getProviderError = (payload: unknown): PaystackProviderError => {
  if (typeof payload !== 'object' || payload === null) {
    return {};
  }

  const body = payload as Record<string, unknown>;

  return {
    ...(typeof body['message'] === 'string'
      ? { message: body['message'] }
      : {}),
    ...(typeof body['code'] === 'string' ? { code: body['code'] } : {}),
    ...(typeof body['type'] === 'string' ? { type: body['type'] } : {}),
  };
};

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
      logger.error(
        {
          integration: 'paystack',
          reason: 'missing_secret_key',
        },
        'Paystack transfer integration is not configured.',
      );

      throw new AppError('Paystack secret key is not configured.', 503);
    }

    return env.PAYSTACK_SECRET_KEY;
  }

  private logFailure(
    operation: string,
    details: {
      statusCode: number | null;
      retryable: boolean;
      outcomeUnknown: boolean;
      providerMessage?: string;
      providerCode?: string;
      providerType?: string;
      errorName?: string;
      errorMessage?: string;
      responseContentType?: string;
      validationIssues?: string[];
    },
  ): void {
    logger.error(
      {
        integration: 'paystack',
        operation,
        ...details,
      },
      'Paystack transfer API request failed.',
    );
  }

  private async request(
    operation: string,
    path: string,
    method: 'GET' | 'POST',
    body?: Record<string, unknown>,
  ): Promise<unknown> {
    const secretKey = this.getSecretKey();

    let response: Response;

    try {
      response = await fetch(
        `${env.PAYSTACK_BASE_URL.replace(/\/+$/, '')}${path}`,
        {
          method,
          headers: {
            Authorization: `Bearer ${secretKey}`,
            Accept: 'application/json',
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch (error: unknown) {
      const outcomeUnknown = method === 'POST';

      const errorName = error instanceof Error ? error.name : 'UnknownError';

      const errorMessage =
        error instanceof Error ? error.message : 'Unknown network error.';

      this.logFailure(operation, {
        statusCode: null,
        retryable: true,
        outcomeUnknown,
        errorName,
        errorMessage,
      });

      throw new PaystackTransferError(
        'The transfer provider request outcome could not be confirmed.',
        outcomeUnknown,
        null,
        true,
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch (error: unknown) {
      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      const outcomeUnknown =
        method === 'POST' &&
        (response.ok || response.status === 408 || response.status >= 500);

      const responseContentType = response.headers.get('content-type');

      this.logFailure(operation, {
        statusCode: response.status,
        retryable,
        outcomeUnknown,
        errorName: error instanceof Error ? error.name : 'InvalidResponse',
        ...(responseContentType
          ? { responseContentType }
          : {}),
      });

      throw new PaystackTransferError(
        'The transfer provider returned an invalid response.',
        outcomeUnknown,
        response.status,
        retryable,
      );
    }

    if (!response.ok) {
      const providerError = getProviderError(payload);

      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      const outcomeUnknown =
        method === 'POST' &&
        (response.status === 408 || response.status >= 500);

      this.logFailure(operation, {
        statusCode: response.status,
        retryable,
        outcomeUnknown,
        providerMessage:
          providerError.message ?? 'Paystack rejected the request.',
        ...(providerError.code ? { providerCode: providerError.code } : {}),
        ...(providerError.type ? { providerType: providerError.type } : {}),
      });

      throw new PaystackTransferError(
        outcomeUnknown
          ? 'The transfer provider request outcome could not be confirmed.'
          : 'The transfer provider rejected the request.',
        outcomeUnknown,
        response.status,
        retryable,
        providerError.code,
      );
    }

    return payload;
  }

  private logInvalidResponse(
    operation: string,
    issues: z.ZodIssue[],
    reference?: string,
  ): void {
    this.logFailure(operation, {
      statusCode: 200,
      retryable: false,
      outcomeUnknown: true,
      ...(reference ? { reference } : {}),
      validationIssues: issues.map((issue) => issue.path.join('.')),
    });
  }

  async createRecipient(
    input: CreatePaystackTransferRecipientInput,
  ): Promise<string> {
    const payload = await this.request(
      'createRecipient',
      '/transferrecipient',
      'POST',
      {
        type: 'nuban',
        name: input.name,
        account_number: input.accountNumber,
        bank_code: input.bankCode,
        currency: 'NGN',
      },
    );

    const parsed = recipientResponseSchema.safeParse(payload);

    if (!parsed.success) {
      this.logInvalidResponse('createRecipient', parsed.error.issues);

      throw new PaystackTransferError(
        'The transfer provider returned an invalid recipient response.',
        true,
        200,
        false,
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

    const payload = await this.request(
      'initiateTransfer',
      '/transfer',
      'POST',
      {
        source: 'balance',
        amount: Number(input.amount),
        recipient: input.recipientCode,
        reference: input.reference,
        reason: input.reason,
      },
    );

    const parsed = transferResponseSchema.safeParse(payload);

    if (!parsed.success) {
      this.logInvalidResponse(
        'initiateTransfer',
        parsed.error.issues,
        input.reference,
      );

      throw new PaystackTransferError(
        'The transfer provider returned an invalid transfer response.',
        true,
        200,
        false,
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
      'verifyTransfer',
      `/transfer/verify/${encodeURIComponent(reference)}`,
      'GET',
    );

    const parsed = verifyTransferResponseSchema.safeParse(payload);

    if (!parsed.success) {
      this.logInvalidResponse('verifyTransfer', parsed.error.issues, reference);

      throw new PaystackTransferError(
        'The transfer provider returned incomplete verification details.',
        false,
        200,
        false,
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
    const payload = await this.request(
      'finalizeTransfer',
      '/transfer/finalize',
      'POST',
      {
        transfer_code: input.transferCode,
        otp: input.otp,
      },
    );

    const parsed = transferResponseSchema.safeParse(payload);

    if (!parsed.success) {
      this.logInvalidResponse('finalizeTransfer', parsed.error.issues);

      throw new PaystackTransferError(
        'The transfer provider returned an invalid finalization response.',
        true,
        200,
        false,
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
