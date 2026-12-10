import { z } from 'zod';

import { env } from '../../config/env.js';

interface PaystackApiResponse {
  status: boolean;
  message: string;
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
    if (!env.PAYSTACK_SECRET_KEY) {
      this.secretKey = undefined;
    } else {
      this.secretKey = env.PAYSTACK_SECRET_KEY;
    }

    this.baseUrl = env.PAYSTACK_BASE_URL;
    this.preferredBank = env.PAYSTACK_DVA_BANK_SLUG;
  }

  private getSecretKey(): string {
    if (!this.secretKey) {
      throw new Error('Paystack secret key is not configured.');
    }

    return this.secretKey;
  }

  private async request<T extends PaystackApiResponse>(
    path: string,
    method: 'GET' | 'POST',
    schema: z.ZodType<T>,
    body?: Record<string, unknown>,
  ): Promise<T> {
    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.getSecretKey()}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new PaystackIntegrationError(
        'Unable to determine the outcome of the Paystack request.',
        null,
        true,
        method === 'POST',
      );
    }

    let responseBody: unknown;

    try {
      responseBody = await response.json();
    } catch {
      throw new PaystackIntegrationError(
        'Paystack returned an invalid response.',
        response.status,
        response.status >= 500,
        method === 'POST' && response.status >= 500,
      );
    }

    if (!response.ok) {
      const message =
        typeof responseBody === 'object' &&
        responseBody !== null &&
        'message' in responseBody &&
        typeof responseBody.message === 'string'
          ? responseBody.message
          : 'Paystack request failed.';

      throw new PaystackIntegrationError(
        message,
        response.status,
        response.status === 408 ||
          response.status === 429 ||
          response.status >= 500,
        method === 'POST' && response.status >= 500,
      );
    }

    const parsed = schema.safeParse(responseBody);

    if (!parsed.success || !parsed.data.status) {
      throw new PaystackIntegrationError(
        'Paystack returned an unexpected response.',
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
