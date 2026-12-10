import { z } from 'zod';

import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

interface PaystackApiResponse {
  status: boolean;
  message: string;
}

interface PaystackProviderError {
  message?: string;
  code?: string;
  type?: string;
}

const paystackBankSchema = z.object({
  name: z.string(),
  slug: z.string(),
});

const paystackCustomerSchema = z.object({
  id: z.number(),
  customer_code: z.string().min(1),
  email: z.string().email(),
  first_name: z.string().nullable().optional(),
  last_name: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  dedicated_account: z
    .object({
      id: z.number(),
      account_name: z.string(),
      account_number: z.string(),
      currency: z.string(),
      active: z.boolean(),
      assigned: z.boolean(),
      bank: paystackBankSchema,
      assignment: z
        .object({
          assigned_at: z.string().nullable().optional(),
          expired: z.boolean().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

const paystackCreateCustomerResponseSchema = z.object({
  status: z.boolean(),
  message: z.string(),
  data: paystackCustomerSchema,
});

const paystackFetchCustomerResponseSchema = z.object({
  status: z.boolean(),
  message: z.string(),
  data: paystackCustomerSchema,
});

const paystackIdentificationResponseSchema = z.object({
  status: z.boolean(),
  message: z.string(),
});

const paystackCreateDvaResponseSchema = z.object({
  status: z.boolean(),
  message: z.string(),
  data: z
    .object({
      id: z.number().optional(),
      account_name: z.string().optional(),
      account_number: z.string().optional(),
      assigned: z.boolean().optional(),
      active: z.boolean().optional(),
      currency: z.string().optional(),
      bank: paystackBankSchema.optional(),
      customer: z
        .object({
          customer_code: z.string(),
        })
        .optional(),
    })
    .optional(),
});

export type PaystackCustomer = z.infer<typeof paystackCustomerSchema>;

export type PaystackDedicatedAccount = NonNullable<
  PaystackCustomer['dedicated_account']
>;

export interface CreatePaystackCustomerInput {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
}

export interface ValidatePaystackCustomerInput {
  accountNumber: string;
  bvn: string;
  bankCode: string;
  firstName: string;
  lastName: string;
}

export class PaystackIntegrationError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number | null,
    public readonly retryable: boolean,
    public readonly outcomeUnknown: boolean,
    public readonly providerCode?: string,
  ) {
    super(message);
    this.name = 'PaystackIntegrationError';
  }
}

class PaystackDvaIntegration {
  private readonly baseUrl: string;
  private readonly secretKey: string | undefined;
  private readonly preferredBank: string;

  constructor() {
    this.secretKey = env.PAYSTACK_SECRET_KEY;
    this.baseUrl = env.PAYSTACK_BASE_URL;
    this.preferredBank = env.PAYSTACK_DVA_BANK_SLUG;
  }

  private getSecretKey(): string {
    if (!this.secretKey) {
      throw new Error('Paystack secret key is not configured.');
    }

    return this.secretKey;
  }

  private getProviderError(responseBody: unknown): PaystackProviderError {
    if (typeof responseBody !== 'object' || responseBody === null) {
      return {};
    }

    const body = responseBody as Record<string, unknown>;

    return {
      ...(typeof body['message'] === 'string'
        ? { message: body['message'] }
        : {}),
      ...(typeof body['code'] === 'string' ? { code: body['code'] } : {}),
      ...(typeof body['type'] === 'string' ? { type: body['type'] } : {}),
    };
  }

  private logProviderFailure(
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
      'Paystack API request failed.',
    );
  }

  private async request<T extends PaystackApiResponse>(
    operation: string,
    path: string,
    method: 'GET' | 'POST',
    schema: z.ZodType<T>,
    body?: Record<string, unknown>,
  ): Promise<T> {
    // Resolve configuration outside the fetch try/catch.
    // A missing secret key is a configuration error, not a network error.
    const secretKey = this.getSecretKey();

    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : 'UnknownError';

      const errorMessage =
        error instanceof Error
          ? error.message
          : 'An unknown network error occurred.';

      const outcomeUnknown = method === 'POST';

      this.logProviderFailure(operation, {
        statusCode: null,
        retryable: true,
        outcomeUnknown,
        errorName,
        errorMessage,
      });

      throw new PaystackIntegrationError(
        'Unable to determine the outcome of the Paystack request.',
        null,
        true,
        outcomeUnknown,
      );
    }

    let responseBody: unknown;

    try {
      responseBody = await response.json();
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : 'InvalidResponse';

      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      const outcomeUnknown =
        method === 'POST' && (response.ok || response.status >= 500);

      const responseContentType = response.headers.get('content-type');

      this.logProviderFailure(operation, {
        statusCode: response.status,
        retryable,
        outcomeUnknown,
        errorName,
        ...(responseContentType ? { responseContentType } : {}),
      });

      throw new PaystackIntegrationError(
        'Paystack returned an invalid response.',
        response.status,
        retryable,
        outcomeUnknown,
      );
    }

    if (!response.ok) {
      const providerError = this.getProviderError(responseBody);

      const message = providerError.message ?? 'Paystack request failed.';

      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;

      const outcomeUnknown =
        method === 'POST' &&
        (response.status === 408 || response.status >= 500);

      this.logProviderFailure(operation, {
        statusCode: response.status,
        retryable,
        outcomeUnknown,
        providerMessage: message,
        ...(providerError.code ? { providerCode: providerError.code } : {}),
        ...(providerError.type ? { providerType: providerError.type } : {}),
      });

      throw new PaystackIntegrationError(
        message,
        response.status,
        retryable,
        outcomeUnknown,
        providerError.code,
      );
    }

    const parsed = schema.safeParse(responseBody);

    if (!parsed.success) {
      const validationIssues = parsed.error.issues.map((issue) =>
        issue.path.join('.'),
      );

      this.logProviderFailure(operation, {
        statusCode: response.status,
        retryable: false,
        outcomeUnknown: method === 'POST',
        validationIssues,
      });

      throw new PaystackIntegrationError(
        'Paystack returned an unexpected response.',
        response.status,
        false,
        method === 'POST',
      );
    }

    if (!parsed.data.status) {
      this.logProviderFailure(operation, {
        statusCode: response.status,
        retryable: false,
        outcomeUnknown: method === 'POST',
        providerMessage: parsed.data.message,
      });

      throw new PaystackIntegrationError(
        parsed.data.message,
        response.status,
        false,
        method === 'POST',
      );
    }

    return parsed.data;
  }

  async createCustomer(
    input: CreatePaystackCustomerInput,
  ): Promise<PaystackCustomer> {
    const response = await this.request(
      'createCustomer',
      '/customer',
      'POST',
      paystackCreateCustomerResponseSchema,
      {
        email: input.email,
        first_name: input.firstName,
        last_name: input.lastName,
        phone: input.phone,
      },
    );

    return response.data;
  }

  async getCustomer(customerCode: string): Promise<PaystackCustomer> {
    const response = await this.request(
      'getCustomer',
      `/customer/${encodeURIComponent(customerCode)}`,
      'GET',
      paystackFetchCustomerResponseSchema,
    );

    return response.data;
  }

  async validateCustomer(
    customerCode: string,
    input: ValidatePaystackCustomerInput,
  ): Promise<void> {
    await this.request(
      'validateCustomer',
      `/customer/${encodeURIComponent(customerCode)}/identification`,
      'POST',
      paystackIdentificationResponseSchema,
      {
        country: 'NG',
        type: 'bank_account',
        account_number: input.accountNumber,
        bvn: input.bvn,
        bank_code: input.bankCode,
        first_name: input.firstName,
        last_name: input.lastName,
      },
    );
  }

  async createDedicatedAccount(customerCode: string): Promise<void> {
    await this.request(
      'createDedicatedAccount',
      '/dedicated_account',
      'POST',
      paystackCreateDvaResponseSchema,
      {
        customer: customerCode,
        preferred_bank: this.preferredBank,
      },
    );
  }
}

export default PaystackDvaIntegration;
