import { z } from 'zod';

import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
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

export type PaystackVerifiedTransaction = z.infer<typeof transactionSchema>;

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

class PaystackPaymentsIntegration {
  async verifyTransaction(
    reference: string,
  ): Promise<PaystackVerifiedTransaction> {
    const secretKey = env.PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      logger.error(
        {
          integration: 'paystack',
          operation: 'verifyTransaction',
          reason: 'missing_secret_key',
        },
        'Paystack transaction verification is not configured.',
      );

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
    } catch (error: unknown) {
      logger.error(
        {
          integration: 'paystack',
          operation: 'verifyTransaction',
          reference,
          retryable: true,
          outcomeUnknown: false,
          errorName: error instanceof Error ? error.name : 'UnknownError',
          errorMessage:
            error instanceof Error ? error.message : 'Unknown network error.',
        },
        'Paystack transaction verification request failed.',
      );

      throw new AppError(
        'Unable to verify the payment with Paystack. The payment was not credited.',
        503,
      );
    }

    let payload: unknown;

    try {
      payload = await response.json();
    } catch (error: unknown) {
      logger.error(
        {
          integration: 'paystack',
          operation: 'verifyTransaction',
          reference,
          statusCode: response.status,
          retryable:
            response.status === 408 ||
            response.status === 429 ||
            response.status >= 500,
          outcomeUnknown: false,
          errorName: error instanceof Error ? error.name : 'InvalidResponse',
          responseContentType:
            response.headers.get('content-type') ?? undefined,
        },
        'Paystack returned an invalid transaction verification response.',
      );

      throw new AppError(
        'Paystack returned an invalid payment verification response.',
        502,
      );
    }

    if (!response.ok) {
      const providerError = getProviderError(payload);

      logger.error(
        {
          integration: 'paystack',
          operation: 'verifyTransaction',
          reference,
          statusCode: response.status,
          retryable:
            response.status === 408 ||
            response.status === 429 ||
            response.status >= 500,
          outcomeUnknown: false,
          providerMessage: providerError.message ?? 'Paystack request failed.',
          ...(providerError.code ? { providerCode: providerError.code } : {}),
          ...(providerError.type ? { providerType: providerError.type } : {}),
        },
        'Paystack rejected the transaction verification request.',
      );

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
      logger.error(
        {
          integration: 'paystack',
          operation: 'verifyTransaction',
          reference,
          statusCode: response.status,
          retryable: false,
          outcomeUnknown: false,
          validationIssues: parsed.error.issues.map((issue) => ({
            path: issue.path.join('.'),
            code: issue.code,
          })),
        },
        'Paystack returned incomplete transaction verification details.',
      );

      throw new AppError(
        'Paystack returned incomplete payment verification details.',
        502,
      );
    }

    return parsed.data.data;
  }
}

export default PaystackPaymentsIntegration;
